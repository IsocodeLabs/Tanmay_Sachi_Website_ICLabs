/*
 * WhatsApp and SMS over HTTP (WP25, WP26), and the one POST every sender uses.
 * This file is the same in apps/web/lib and apps/worker/src, because neither app
 * may import the other; a worker test fails if the two differ.
 * A channel without its variables is skipped. Nothing here logs a number.
 */

export type PhoneChannel = "whatsapp" | "sms";

/** An approved row of message_templates (0028). */
export type Template = { provider_ref: string; language: string; body: string };

/** `retry` is true only when the provider certainly did not take the message. */
export type Delivery = { skipped: true } | { sent: true; id: string } | { sent: false; retry: boolean; error: string };

const VARS: Record<PhoneChannel, string[]> = {
  whatsapp: ["WHATSAPP_PROVIDER_PHONE_NUMBER_ID", "WHATSAPP_PROVIDER_TOKEN"],
  sms: ["SMS_PROVIDER_URL", "SMS_PROVIDER_TOKEN", "SMS_PROVIDER_SENDER_ID", "SMS_PROVIDER_ENTITY_ID"],
};

export const phoneConfigured = (channel: PhoneChannel) => VARS[channel].every((name) => Boolean(process.env[name]));

/** Where each provider puts the id of an accepted message. */
type Answer = { MessageID?: string; message_id?: string; id?: string; messages?: Array<{ id?: string }> };

/** POST JSON once. No answer, or a gateway's answer, leaves the outcome unknown, so it is not worth a retry. */
export async function post(url: string, headers: Record<string, string>, body: unknown, idOf: (answer: Answer) => string | undefined): Promise<Delivery> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    const code = (e as { cause?: { code?: string } }).cause?.code;
    return { sent: false, retry: ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(code ?? ""), error: code ?? (e instanceof Error ? e.name : "error") };
  }
  if (!res.ok) return { sent: false, retry: res.status !== 502 && res.status !== 504, error: `HTTP ${res.status}` };
  const answer = (await res.json().catch(() => null)) as Answer | null;
  return { sent: true, id: String(idOf(answer ?? {}) ?? "unknown") };
}

/** The wording with its {{variables}} filled, and the values in the order they appear (WhatsApp numbers them {{1}}, {{2}}…). */
export function fill(body: string, values: Record<string, string>) {
  const params: string[] = [];
  const text = body.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    params.push(values[name] ?? "");
    return values[name] ?? "";
  });
  return { text, params };
}

/** Sends an approved template to a number in +91… form. */
export async function sendPhone(channel: PhoneChannel, to: string, template: Template, values: Record<string, string>): Promise<Delivery> {
  if (!phoneConfigured(channel)) return { skipped: true };
  const env = (name: string) => process.env[name] ?? "";
  const { text, params } = fill(template.body, values);
  if (channel === "whatsapp") {
    // Meta WhatsApp Cloud API. shortcut: no delivery webhook and no "STOP" reply handling yet; both need the Foundation's account.
    return post(
      `https://graph.facebook.com/v24.0/${env("WHATSAPP_PROVIDER_PHONE_NUMBER_ID")}/messages`,
      { Authorization: `Bearer ${env("WHATSAPP_PROVIDER_TOKEN")}` },
      {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: template.provider_ref,
          language: { code: template.language },
          components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: p })) }],
        },
      },
      (a) => a.messages?.[0]?.id,
    );
  }
  // shortcut: no SMS provider is chosen, so this request shape is ours; rename the fields to the provider's when one is.
  return post(
    env("SMS_PROVIDER_URL"),
    { Authorization: `Bearer ${env("SMS_PROVIDER_TOKEN")}` },
    { to, sender_id: env("SMS_PROVIDER_SENDER_ID"), dlt_entity_id: env("SMS_PROVIDER_ENTITY_ID"), dlt_template_id: template.provider_ref, message: text },
    (a) => a.message_id ?? a.id,
  );
}
