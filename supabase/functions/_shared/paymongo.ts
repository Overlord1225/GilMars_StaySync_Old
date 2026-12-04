// Pure PayMongo helpers (Web Crypto only), unit tested from src/lib.

// PayMongo retries reuse old events; the database function is idempotent.
const MAX_AGE_SECONDS = 86400;

export async function verifySignature(
  header: string,
  rawBody: string,
  secret: string,
  nowSeconds: number,
): Promise<boolean> {
  const parts = new Map(
    header.split(",").map((part) => {
      const [key = "", value = ""] = part.trim().split("=");
      return [key, value];
    }),
  );
  const time = parts.get("t") ?? "";
  // "te" is the test-mode signature. Live events are not accepted.
  const given = parts.get("te") ?? "";
  if (!secret || !given || !/^\d+$/.test(time)) return false;
  if (Math.abs(nowSeconds - Number(time)) > MAX_AGE_SECONDS) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${time}.${rawBody}`),
  );
  const expected = Array.from(new Uint8Array(mac), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (expected.length !== given.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i += 1)
    difference |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return difference === 0;
}

export type PaidEvent = {
  sessionId: string;
  paymentId: string;
  amount: number;
  method: "GCash" | "Card";
  paidAt: string;
};

type Json = Record<string, unknown>;
const record = (value: unknown): Json =>
  typeof value === "object" && value !== null ? (value as Json) : {};

export function parsePaidEvent(body: unknown): PaidEvent | null {
  const event = record(record(record(body).data).attributes);
  if (
    event.type !== "checkout_session.payment.paid" ||
    event.livemode !== false
  )
    return null;
  const session = record(event.data);
  const payments = record(session.attributes).payments;
  if (typeof session.id !== "string" || !Array.isArray(payments)) return null;
  for (const entry of payments) {
    const payment = record(entry);
    const attributes = record(payment.attributes);
    const source = record(attributes.source).type;
    const method =
      source === "gcash" ? "GCash" : source === "card" ? "Card" : null;
    if (
      attributes.status !== "paid" ||
      attributes.currency !== "PHP" ||
      typeof attributes.amount !== "number" ||
      typeof payment.id !== "string" ||
      !method
    )
      continue;
    const paid = attributes.paid_at;
    return {
      sessionId: session.id,
      paymentId: payment.id,
      amount: attributes.amount,
      method,
      paidAt: new Date(
        typeof paid === "number" ? paid * 1000 : Date.now(),
      ).toISOString(),
    };
  }
  return null;
}
