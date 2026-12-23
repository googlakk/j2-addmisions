import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { redis } from "@/lib/redis";
import { getSmsProvider } from "@/lib/sms";
import { isProd } from "@/lib/env";

const CODE_TTL_SEC = 300;
const RESEND_COOLDOWN_SEC = 60;
const MAX_SENDS_PER_HOUR = 5;
const MAX_IP_SENDS_PER_HOUR = 30;
const MAX_VERIFY_ATTEMPTS = 5;

const hash = (phone: string, code: string) =>
  createHash("sha256").update(`${phone}:${code}`).digest();

export type SendOtpResult =
  | { ok: true; devCode?: string }
  | { ok: false; reason: "cooldown" | "rate_limited"; retryAfterSec: number };

export async function sendOtp(phone: string, ip: string, lang: "ky" | "ru"): Promise<SendOtpResult> {
  const cooldownKey = `otp:cd:${phone}`;
  const ttl = await redis.ttl(cooldownKey);
  if (ttl > 0) return { ok: false, reason: "cooldown", retryAfterSec: ttl };

  const hourPhone = `otp:h:${phone}`;
  const hourIp = `otp:hip:${ip}`;
  const [phoneCount, ipCount] = await redis
    .multi()
    .incr(hourPhone)
    .expire(hourPhone, 3600, "NX")
    .incr(hourIp)
    .expire(hourIp, 3600, "NX")
    .exec()
    .then((r) => [Number(r?.[0]?.[1] ?? 0), Number(r?.[2]?.[1] ?? 0)]);
  if (phoneCount > MAX_SENDS_PER_HOUR || ipCount > MAX_IP_SENDS_PER_HOUR) {
    return { ok: false, reason: "rate_limited", retryAfterSec: await redis.ttl(hourPhone) };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await redis
    .multi()
    .hset(`otp:${phone}`, { h: hash(phone, code).toString("hex"), a: 0 })
    .expire(`otp:${phone}`, CODE_TTL_SEC)
    .set(cooldownKey, "1", "EX", RESEND_COOLDOWN_SEC)
    .exec();

  const text =
    lang === "ky" ? `J2: кирүү коду ${code}. Эч кимге айтпаңыз.` : `J2: код для входа ${code}. Никому не сообщайте.`;
  await getSmsProvider().send(phone, text);
  return isProd ? { ok: true } : { ok: true, devCode: code };
}

export type VerifyOtpResult = { ok: true } | { ok: false; reason: "expired" | "invalid" | "too_many" };

export async function verifyOtp(phone: string, code: string): Promise<VerifyOtpResult> {
  const key = `otp:${phone}`;
  const data = await redis.hgetall(key);
  if (!data.h) return { ok: false, reason: "expired" };
  const attempts = await redis.hincrby(key, "a", 1);
  if (attempts > MAX_VERIFY_ATTEMPTS) {
    await redis.del(key);
    return { ok: false, reason: "too_many" };
  }
  const expected = Buffer.from(data.h, "hex");
  const actual = hash(phone, code.trim());
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return { ok: false, reason: "invalid" };
  }
  await redis.del(key);
  return { ok: true };
}
