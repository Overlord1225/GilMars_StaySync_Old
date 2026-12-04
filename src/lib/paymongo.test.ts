import { describe, expect, it } from "vitest";
import {
  parsePaidEvent,
  verifySignature,
} from "../../supabase/functions/_shared/paymongo";

const secret = "whsk_test";
const body = '{"data":1}';
const now = 1_800_000_000;

async function sign(t: number) {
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
    new TextEncoder().encode(`${t}.${body}`),
  );
  return Array.from(new Uint8Array(mac), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

describe("verifySignature", () => {
  it("accepts a valid test-mode signature", async () => {
    const header = `t=${now},te=${await sign(now)},li=`;
    expect(await verifySignature(header, body, secret, now)).toBe(true);
  });

  it("rejects a changed body, wrong secret, old event or live-only signature", async () => {
    const good = `t=${now},te=${await sign(now)},li=`;
    expect(await verifySignature(good, "{}", secret, now)).toBe(false);
    expect(await verifySignature(good, body, "other", now)).toBe(false);
    const old = now - 2 * 86400;
    const stale = `t=${old},te=${await sign(old)}`;
    expect(await verifySignature(stale, body, secret, now)).toBe(false);
    const live = `t=${now},li=${await sign(now)}`;
    expect(await verifySignature(live, body, secret, now)).toBe(false);
    expect(await verifySignature("", body, secret, now)).toBe(false);
  });
});

function event(type: string, livemode: boolean, status: string) {
  const payment = {
    id: "pay_1",
    attributes: {
      status,
      amount: 100000,
      currency: "PHP",
      paid_at: now,
      source: { type: "gcash" },
    },
  };
  return {
    data: {
      attributes: {
        type,
        livemode,
        data: { id: "cs_1", attributes: { payments: [payment] } },
      },
    },
  };
}

describe("parsePaidEvent", () => {
  const type = "checkout_session.payment.paid";

  it("reads a paid test-mode event", () => {
    expect(parsePaidEvent(event(type, false, "paid"))).toEqual({
      sessionId: "cs_1",
      paymentId: "pay_1",
      amount: 100000,
      method: "GCash",
      paidAt: new Date(now * 1000).toISOString(),
    });
  });

  it("ignores live mode, other types, unpaid entries and junk", () => {
    expect(parsePaidEvent(event(type, true, "paid"))).toBeNull();
    expect(parsePaidEvent(event("payment.failed", false, "paid"))).toBeNull();
    expect(parsePaidEvent(event(type, false, "failed"))).toBeNull();
    expect(parsePaidEvent(null)).toBeNull();
  });
});
