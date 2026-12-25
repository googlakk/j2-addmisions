import { createSign, createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFinikProvider, FINIK_WEBHOOK_PATH, finikCanonical } from "@/lib/payments/providers/finik";
import { InvalidSignatureError } from "@/lib/payments/types";

const pair = () =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
const ours = pair();
const finik = pair();
const provider = createFinikProvider(() => ({
  host: "beta.api.acquiring.averspay.kg",
  apiKey: "key",
  accountId: "acc-1",
  privateKey: ours.privateKey,
  publicKey: finik.publicKey,
  merchantName: "GPI",
  siteHost: "gpi.edu.kg",
}));

const paid = {
  id: "op-1_CREDIT",
  transactionId: "tx-1",
  status: "SUCCEEDED",
  amount: 3500,
  fields: { paymentId: "11111111-1111-4111-8111-111111111111", amount: 3500 },
  data: { accountId: "acc-1", description: "Поступление" },
};

function notify(body: object, { host = "gpi.edu.kg", tamper = (s: string) => s } = {}) {
  const ts = "1781763261255";
  const signature = createSign("SHA256")
    .update(finikCanonical("POST", FINIK_WEBHOOK_PATH, host, { "x-api-timestamp": ts }, body as Record<string, unknown>))
    .sign(finik.privateKey, "base64");
  return provider.parseWebhook(tamper(JSON.stringify(body)), new Headers({ "x-api-timestamp": ts, signature }));
}

afterEach(() => vi.unstubAllGlobals());

describe("finik", () => {
  it("builds the string Finik signs", () => {
    expect(finikCanonical("POST", "/v1/payment", "h.kg", { "x-api-timestamp": "1", "X-Api-Key": "k", other: "no" }, { b: 1, a: { d: "ё", c: 2 } })).toBe(
      'post\n/v1/payment\nhost:h.kg&x-api-key:k&x-api-timestamp:1\n{"a":{"d":"ё","c":2},"b":1}',
    );
  });

  it("creates a signed checkout and returns the page from the redirect", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 302, headers: { location: "https://pay.example/1" } }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await provider.createCheckout({
      paymentId: paid.fields.paymentId, amount: 3500, description: "Поступление", phone: "+996700000000", locale: "ky",
      returnUrl: "https://gpi.edu.kg/ky/cabinet", webhookUrl: `https://gpi.edu.kg${FINIK_WEBHOOK_PATH}`, expiresAt: new Date(5000),
    });
    expect(res).toEqual({ providerPaymentId: paid.fields.paymentId, payUrl: "https://pay.example/1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://beta.api.acquiring.averspay.kg/v1/payment");
    const h = init.headers as Record<string, string>;
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ Amount: 3500, CardType: "FINIK_QR", Lang: "ky", Data: { accountId: "acc-1", endDate: 5000 } });
    const data = finikCanonical("POST", "/v1/payment", "beta.api.acquiring.averspay.kg", h, body);
    expect(createVerify("SHA256").update(data).verify(ours.publicKey, h.signature, "base64")).toBe(true);
  });

  it("reports a refusal as an error", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ StatusCode: 401, ErrorMessage: "An invalid signature is provided." }, { status: 401 }));
    await expect(
      provider.createCheckout({ paymentId: "x", amount: 1, description: "", phone: "", locale: "ru", returnUrl: "", webhookUrl: "", expiresAt: new Date() }),
    ).rejects.toThrow("Finik HTTP 401");
  });

  it("accepts a genuine notification and ignores a non-final one", async () => {
    expect(await notify(paid)).toMatchObject({ eventId: "tx-1:paid", providerPaymentId: paid.fields.paymentId, outcome: "paid", amount: 3500 });
    expect(await notify({ ...paid, status: "processing" })).toBeNull();
  });

  it("rejects a changed amount, another site, another merchant and no signature", async () => {
    await expect(notify(paid, { tamper: (s) => s.replace("3500", "1") })).rejects.toThrow(InvalidSignatureError);
    await expect(notify(paid, { host: "other.kg" })).rejects.toThrow(InvalidSignatureError);
    await expect(notify({ ...paid, data: { accountId: "someone-else" } })).rejects.toThrow(InvalidSignatureError);
    await expect(provider.parseWebhook(JSON.stringify(paid), new Headers())).rejects.toThrow(InvalidSignatureError);
  });
});
