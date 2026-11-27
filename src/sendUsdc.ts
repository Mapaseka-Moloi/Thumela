import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { connection } from "./config";

// The sponsor pays all fees, so the sender never needs SOL.
export async function sendUsdc(
  sponsor: Keypair, sender: Keypair, recipient: PublicKey, mint: PublicKey, amount: number
): Promise<string> {
  const units = Math.round(amount * 1_000_000);
  const from = getAssociatedTokenAddressSync(mint, sender.publicKey);
  const to = getAssociatedTokenAddressSync(mint, recipient);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();

  const tx = new Transaction({ feePayer: sponsor.publicKey, blockhash, lastValidBlockHeight });
  tx.add(
    // Creates the recipient's token account if needed, paid by the sponsor
    createAssociatedTokenAccountIdempotentInstruction(sponsor.publicKey, to, recipient, mint),
    createTransferCheckedInstruction(from, mint, to, sender.publicKey, units, 6)
  );
  tx.sign(sponsor, sender);

  const sig = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  return sig;
}
