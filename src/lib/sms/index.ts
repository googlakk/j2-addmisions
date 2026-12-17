import "server-only";
import { env } from "@/lib/env";

export interface SmsProvider {
  id: string;
  send(to: string, text: string): Promise<void>;
}

/** Development provider: prints messages to the server log. */
const consoleProvider: SmsProvider = {
  id: "console",
  async send(to, text) {
    console.info(`[sms:console] to=${to} text=${JSON.stringify(text)}`);
  },
};

const providers: Record<string, SmsProvider> = { console: consoleProvider };

export function getSmsProvider(): SmsProvider {
  const p = providers[env.SMS_PROVIDER];
  if (!p) throw new Error(`Unknown SMS_PROVIDER "${env.SMS_PROVIDER}"`);
  return p;
}
