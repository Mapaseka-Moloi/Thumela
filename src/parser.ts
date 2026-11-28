export interface PaymentRequest {
  amount: number;
  recipient: string;
}

const AMOUNT_FIRST = /^(?:send|pay|transfer)\s+R?\s*(\d+(?:\.\d+)?)\s+to\s+(.+)$/i;
const RECIPIENT_FIRST = /^(?:send|pay)\s+(.+?)\s+R?\s*(\d+(?:\.\d+)?)$/i;

/** Max transfer allowed by the bot, in rand. */
export const MAX_AMOUNT = 1_000_000;

/**
 * Parses natural payment requests such as "send R500 to Mama",
 * "transfer 500 to Mama", or "pay Mama R500".
 * Returns null when the text is not a payment request at all.
 */
export function parsePaymentRequest(text: string): PaymentRequest | null {
  const trimmed = text.trim();
  const amountFirst = AMOUNT_FIRST.exec(trimmed);
  if (amountFirst) {
    const amount = Number(amountFirst[1]);
    const recipient = amountFirst[2].trim();
    if (!Number.isFinite(amount) || recipient.length === 0) return null;
    return { amount, recipient };
  }

  const recipientFirst = RECIPIENT_FIRST.exec(trimmed);
  if (recipientFirst) {
    const recipient = recipientFirst[1].trim();
    const amount = Number(recipientFirst[2]);
    if (!Number.isFinite(amount) || recipient.length === 0) return null;
    return { amount, recipient };
  }

  return null;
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
