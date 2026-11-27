export interface PaymentRequest {
  amount: number;
  recipient: string;
}

const REQUEST = /^send\s+R?\s*(\d+(?:\.\d+)?)\s+to\s+(.+)$/i;

/** Max transfer allowed by the bot, in rand. */
export const MAX_AMOUNT = 1_000_000;

/**
 * Parses "send R500 to Mama" (also accepts "send 500 to Mama").
 * Returns null when the text is not a payment request at all.
 */
export function parsePaymentRequest(text: string): PaymentRequest | null {
  const m = REQUEST.exec(text.trim());
  if (!m) return null;

  const amount = Number(m[1]);
  const recipient = m[2].trim();
  if (!Number.isFinite(amount) || recipient.length === 0) return null;

  return { amount, recipient };
}

/**
 * Business rules for an amount that already parsed.
 * Returns an error message, or null when the amount is acceptable.
 */
export function validateAmount(amount: number): string | null {
  if (!Number.isFinite(amount)) return "That amount is not a valid number.";
  if (amount <= 0) return "The amount must be more than R0.";
  if (amount > MAX_AMOUNT) {
    return `That's over the R${MAX_AMOUNT.toLocaleString("en-ZA")} per-transfer limit.`;
  }
  // Rejects 50.999 without floating point false positives (0.07 * 100).
  if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
    return "Use at most 2 decimal places, e.g. R50.50";
  }
  return null;
}
