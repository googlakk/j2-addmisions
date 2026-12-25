import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().default("postgres://j2:j2@localhost:5432/j2"),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  APP_URL: z.string().default("http://localhost:3000"),
  /** Which payment provider module is active: mock | freedompay | finik | mbank */
  PAYMENT_PROVIDER: z.string().default("mock"),
  MOCK_PAYMENT_SECRET: z.string().default("dev-mock-secret-change-me"),
  /** Which SMS provider module is active: console | ... */
  SMS_PROVIDER: z.string().default("console"),
  /**
   * Finik (finik.kg). beta = their test environment, no real money; production = real payments.
   * Each environment has its own API key. The private key is a PEM, "\n" allowed for one-line .env values.
   */
  FINIK_ENV: z.enum(["beta", "production"]).default("beta"),
  FINIK_API_KEY: z.string().optional(),
  FINIK_ACCOUNT_ID: z.string().optional(),
  FINIK_PRIVATE_KEY: z.string().optional(),
  /** Merchant name on the Finik payment page. */
  FINIK_MERCHANT_NAME: z.string().default("Global Pathway Institute"),
  /** College test price in som until an admin sets another one in Settings. */
  PARTICIPATION_PRICE: z.coerce.number().int().default(1000),
  /** Optional: new site requests are posted to this Telegram chat by this bot. */
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_CHAT_ID: z.string().optional(),
  /**
   * "false" closes the participant platform (cabinet, profile, test, second round, J2 landing,
   * mock checkout) until real SMS and payments are connected. Login and admin stay open for staff.
   */
  PLATFORM_PUBLIC: z.string().default("true"),
  NODE_ENV: z.string().default("development"),
});

export const env = schema.parse(process.env);
export const isProd = env.NODE_ENV === "production";
export const platformPublic = env.PLATFORM_PUBLIC !== "false";
