import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import { connection } from "./config";

/** Minimum sponsor balance we insist on before paying a fee (0.01 SOL). */
const MIN_SPONSOR_LAMPORTS = 10_000_000;

/**
 * The sponsor pays all fees, so the sender never needs SOL.
 * Checks balances first so the caller gets a readable error instead of a
 * raw "insufficient funds" from the RPC layer.
 */
export async function sendUsdc(
  sponsor: Keypair, sender: Keypair, recipient: PublicKey, mint: PublicKey, amount: number
): Promise<string> {
  if (!(amount > 0) || !Number.isFinite(amount)) {
    throw new Error("Amount must be greater than zero.");
  }

  const decimals = (await getMint(connection, mint)).decimals;
  const units = Math.round(amount * 10 ** decimals);
  if (units <= 0) throw new Error(`R${amount} is too small to transfer at ${decimals} decimals.`);

  const from = getAssociatedTokenAddressSync(mint, sender.publicKey);
  const to = getAssociatedTokenAddressSync(mint, recipient);

  // --- pre-flight ---------------------------------------------------
  const senderBalance = await connection.getTokenAccountBalance(from).catch(() => null);
  if (!senderBalance) {
    throw new Error("The sender has no USDC account. Run: npm run setup");
  }
  const available = Number(senderBalance.value.amount);
  if (available < units) {
    const show = (u: number) => (u / 10 ** decimals).toLocaleString("en-ZA", { maximumFractionDigits: decimals });
    throw new Error(`Sender only has ${show(available)} USDC, but R${amount} was requested.`);
  }

  const sponsorLamports = await connection.getBalance(sponsor.publicKey);
  if (sponsorLamports < MIN_SPONSOR_LAMPORTS) {
    throw new Error(
      `Sponsor wallet needs SOL for fees (has ${(sponsorLamports / 1e9).toFixed(4)} SOL). ` +
        "Fund it at https://faucet.solana.com"
    );
  }

  // --- send ---------------------------------------------------------
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();

  const tx = new Transaction({ feePayer: sponsor.publicKey, blockhash, lastValidBlockHeight });
  tx.add(
    // Creates the recipient's token account if needed, paid by the sponsor
    createAssociatedTokenAccountIdempotentInstruction(sponsor.publicKey, to, recipient, mint),
    createTransferCheckedInstruction(from, mint, to, sender.publicKey, units, decimals)
  );
  tx.sign(sponsor, sender);

  const sig = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  return sig;
}
