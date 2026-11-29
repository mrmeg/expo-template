/**
 * Fake outside services: a payment provider and a notifier. Both dedupe on
 * the idempotency key they are given, like real providers do.
 */
export interface Charge {
  id: string;
  amountCents: number;
  customer: string;
  refunded: boolean;
}

export function createFakePayments() {
  const byKey = new Map<string, Charge>();
  const state = {
    calls: 0,
    declineAbove: Number.POSITIVE_INFINITY,
    /** Test hook: runs after a successful charge, before the caller continues. */
    onCharge: null as null | (() => Promise<void>),
  };
  return {
    state,
    charges: () => [...byKey.values()],
    async charge(request: { amountCents: number; customer: string; idempotencyKey: string }) {
      state.calls += 1;
      const existing = byKey.get(request.idempotencyKey);
      if (existing) return { ok: true as const, charge: existing };
      if (request.amountCents > state.declineAbove) return { ok: false as const };
      const charge: Charge = { id: `ch_${byKey.size + 1}`, amountCents: request.amountCents, customer: request.customer, refunded: false };
      byKey.set(request.idempotencyKey, charge);
      await state.onCharge?.();
      return { ok: true as const, charge };
    },
    async refund(chargeId: string) {
      for (const charge of byKey.values()) if (charge.id === chargeId) charge.refunded = true;
    },
    reset() {
      byKey.clear();
      state.calls = 0;
      state.declineAbove = Number.POSITIVE_INFINITY;
      state.onCharge = null;
    },
  };
}

export function createFakeNotifier() {
  const sent = new Map<string, { eventId: string; reason: string | null }>();
  const state = { calls: 0 };
  return {
    state,
    sent,
    async send(message: { key: string; eventId: string; reason: string | null }) {
      state.calls += 1;
      if (!sent.has(message.key)) sent.set(message.key, { eventId: message.eventId, reason: message.reason });
    },
    reset() {
      sent.clear();
      state.calls = 0;
    },
  };
}

export const payments = createFakePayments();
export const notifier = createFakeNotifier();
