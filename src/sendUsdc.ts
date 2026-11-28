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

const formatRand = (units: number, decimals: number) =>
  (units / 10 ** decimals).toLocaleString("en-ZA", { maximumFractionDigits: decimals });

/** Returns the owner's spendable balance in Rand (0 if the account is not initialized yet). */
export async function getBalance(owner: PublicKey, mint: PublicKey): Promise<number> {
  const decimals = (await getMint(connection, mint)).decimals;
  const ata = getAssociatedTokenAddressSync(mint, owner);
  const bal = await connection.getTokenAccountBalance(ata).catch(() => null);
  if (!bal) return 0;
  return Number(bal.value.amount) / 10 ** decimals;
}

/**
 * The sponsor pays all fees, so the sender never needs SOL.
 * Checks balances first so the caller gets a readable, jargon-free error
 * instead of a raw RPC failure.
 */
export async function sendUsdc(
  sponsor: Keypair, sender: Keypair, recipient: PublicKey, mint: PublicKey, amount: number
): Promise<string> {
  if (!(amount > 0) || !Number.isFinite(amount)) {
    throw new Error("Amount must be greater than zero.");
  }

  const decimals = (await getMint(connection, mint)).decimals;
  const units = Math.round(amount * 10 ** decimals);
  if (units <= 0) throw new Error(`R${amount} is too small to transfer.`);

  const from = getAssociatedTokenAddressSync(mint, sender.publicKey);
  const to = getAssociatedTokenAddressSync(mint, recipient);

  // --- pre-flight ---------------------------------------------------
  const senderBalance = await connection.getTokenAccountBalance(from).catch(() => null);
  if (!senderBalance) {
    console.error("Sender has no token account. Run: npm run setup");
    throw new Error("Your account is not activated yet. Please contact support.");
  }
  const available = Number(senderBalance.value.amount);
  if (available < units) {
    throw new Error(`You only have R${formatRand(available, decimals)} available, but R${amount} was requested.`);
  }

  const sponsorLamports = await connection.getBalance(sponsor.publicKey);
  if (sponsorLamports < MIN_SPONSOR_LAMPORTS) {
    console.error(
      `Sponsor wallet ${sponsor.publicKey.toBase58()} needs SOL for fees ` +
        `(has ${(sponsorLamports / 1e9).toFixed(4)} SOL). Fund at https://faucet.solana.com`
    );
    throw new Error("Transfer service is temporarily unavailable. Please try again shortly.");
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
