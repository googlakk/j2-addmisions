import "server-only";
import { createSign, createVerify } from "node:crypto";
import { env } from "@/lib/env";
import { InvalidSignatureError, type PaymentProvider } from "../types";

/**
 * Finik (finik.kg, AversPay acquiring): the customer pays by QR on Finik's page.
 * Docs: https://www.finik.kg/documentation/web-sdk/
 *
 * Finik documents neither a refund API nor a registry API, so both are left out here:
 * refunds are made in Finik's cabinet and then recorded in our admin.
 */
const HOSTS = { beta: "beta.api.acquiring.averspay.kg", production: "api.acquiring.averspay.kg" } as const;

/** Finik's public keys for checking webhooks, from the "Reference" page of the docs. */
const PUBLIC_KEYS = {
  beta: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwlrlKz/8gLWd1ARWGA/8
o3a3Qy8G+hPifyqiPosiTY6nCHovANMIJXk6DH4qAqqZeLu8pLGxudkPbv8dSyG7
F9PZEAryMPzjoB/9P/F6g0W46K/FHDtwTM3YIVvstbEbL19m8yddv/xCT9JPPJTb
LsSTVZq5zCqvKzpupwlGS3Q3oPyLAYe+ZUn4Bx2J1WQrBu3b08fNaR3E8pAkCK27
JqFnP0eFfa817VCtyVKcFHb5ij/D0eUP519Qr/pgn+gsoG63W4pPHN/pKwQUUiAy
uLSHqL5S2yu1dffyMcMVi9E/Q2HCTcez5OvOllgOtkNYHSv9pnrMRuws3u87+hNT
ZwIDAQAB
-----END PUBLIC KEY-----`,
  production: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuF/PUmhMPPidcMxhZBPb
BSGJoSphmCI+h6ru8fG8guAlcPMVlhs+ThTjw2LHABvciwtpj51ebJ4EqhlySPyT
hqSfXI6Jp5dPGJNDguxfocohaz98wvT+WAF86DEglZ8dEsfoumojFUy5sTOBdHEu
g94B4BbrJvjmBa1YIx9Azse4HFlWhzZoYPgyQpArhokeHOHIN2QFzJqeriANO+wV
aUMta2AhRVZHbfyJ36XPhGO6A5FYQWgjzkI65cxZs5LaNFmRx6pjnhjIeVKKgF99
4OoYCzhuR9QmWkPl7tL4Kd68qa/xHLz0Psnuhm0CStWOYUu3J7ZpzRK8GoEXRcr8
tQIDAQAB
-----END PUBLIC KEY-----`,
} as const;

export const FINIK_WEBHOOK_PATH = "/api/payments/webhook/finik";

type Json = Record<string, unknown>;

/** Top-level keys sorted: the form in which Finik signs a body. */
const sortBody = (body: Json): Json =>
  Object.fromEntries(Object.entries(body).sort((a, b) => a[0].localeCompare(b[0])));

/**
 * The string Finik signs (same algorithm as its package @mancho.devs/authorizer):
 * method, path, "host:…" with the x-api-* headers, sorted JSON body, one per line.
 */
export function finikCanonical(method: string, path: string, host: string, apiHeaders: Record<string, string>, body: Json) {
  const headers = Object.entries(apiHeaders)
    .map(([k, v]) => [k.toLowerCase(), v] as const)
    .filter(([k]) => k.startsWith("x-api-"))
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}:${v}`);
  return [method.toLowerCase(), path, [`host:${host}`, ...headers].join("&"), JSON.stringify(sortBody(body))].join("\n");
}

function verified(data: string, signature: string, publicKey: string) {
  try {
    return createVerify("SHA256").update(data).verify(publicKey, signature, "base64");
  } catch {
    return false;
  }
}

export type FinikConfig = {
  host: string;
  apiKey: string;
  accountId: string;
  privateKey: string;
  publicKey: string;
  merchantName: string;
  /** Host of our site: Finik signs its notifications for the address it calls. */
  siteHost: string;
};

function configFromEnv(): FinikConfig {
  const { FINIK_API_KEY, FINIK_ACCOUNT_ID, FINIK_PRIVATE_KEY } = env;
  if (!FINIK_API_KEY || !FINIK_ACCOUNT_ID || !FINIK_PRIVATE_KEY)
    throw new Error("Finik is not configured: set FINIK_API_KEY, FINIK_ACCOUNT_ID and FINIK_PRIVATE_KEY");
  return {
    host: HOSTS[env.FINIK_ENV],
    apiKey: FINIK_API_KEY,
    accountId: FINIK_ACCOUNT_ID,
    privateKey: FINIK_PRIVATE_KEY.replace(/\\n/g, "\n"),
    publicKey: PUBLIC_KEYS[env.FINIK_ENV],
    merchantName: env.FINIK_MERCHANT_NAME,
    siteHost: new URL(env.APP_URL).host,
  };
}

const PAID = ["succeeded", "success"];
const FAILED = ["failed", "failure", "declined", "canceled", "cancelled"];

export function createFinikProvider(getConfig: () => FinikConfig = configFromEnv): PaymentProvider {
  return {
    id: "finik",

    async createCheckout(req) {
      const cfg = getConfig();
      const path = "/v1/payment";
      const body = sortBody({
        Amount: req.amount,
        CardType: "FINIK_QR",
        PaymentId: req.paymentId,
        RedirectUrl: req.returnUrl,
        Lang: req.locale,
        Data: {
          accountId: cfg.accountId,
          name_en: cfg.merchantName,
          description: req.description,
          webhookUrl: req.webhookUrl,
          endDate: req.expiresAt.getTime(),
        },
      });
      const apiHeaders = { "x-api-key": cfg.apiKey, "x-api-timestamp": String(Date.now()) };
      const signature = createSign("SHA256")
        .update(finikCanonical("POST", path, cfg.host, apiHeaders, body))
        .sign(cfg.privateKey, "base64");
      const res = await fetch(`https://${cfg.host}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...apiHeaders, signature },
        body: JSON.stringify(body),
        // The answer is a 302 whose Location is the payment page.
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
      const payUrl = res.headers.get("location");
      if (res.status < 300 || res.status > 399 || !payUrl?.startsWith("https://"))
        throw new Error(`Finik HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return { providerPaymentId: req.paymentId, payUrl };
    },

    async parseWebhook(rawBody, headers) {
      const cfg = getConfig();
      let body: Json;
      try {
        body = JSON.parse(rawBody);
      } catch {
        throw new InvalidSignatureError();
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new InvalidSignatureError();
      const data = finikCanonical("POST", FINIK_WEBHOOK_PATH, cfg.siteHost, Object.fromEntries(headers), body);
      if (!verified(data, headers.get("signature") ?? "", cfg.publicKey)) throw new InvalidSignatureError();

      // One Finik key signs for every merchant: a valid signature means "from Finik", not "paid to us".
      if ((body.data as Json | undefined)?.accountId !== cfg.accountId) throw new InvalidSignatureError();

      const status = String(body.status ?? "").toLowerCase();
      const outcome = PAID.includes(status) ? "paid" : FAILED.includes(status) ? "failed" : null;
      const paymentId = (body.fields as Json | undefined)?.paymentId;
      if (!outcome || typeof paymentId !== "string" || !body.transactionId) return null;
      return {
        eventId: `${body.transactionId}:${outcome}`,
        providerPaymentId: paymentId,
        paymentId,
        outcome,
        amount: Number(body.amount),
        raw: body,
      };
    },
  };
}

export const finikProvider = createFinikProvider();
