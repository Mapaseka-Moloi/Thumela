import fs from "fs";
import { PublicKey } from "@solana/web3.js";
import { readKeypair } from "./config";
import { getBalance, sendUsdc } from "./sendUsdc";

const env = (name: string, fallback: string) => process.env[name]?.trim() || fallback;

export const paths = {
  sponsor: () => env("SPONSOR_KEYPAIR", "keys/sponsor.json"),
  sender: () => env("SENDER_KEYPAIR", "keys/alice.json"),
  bob: () => env("BOB_KEYPAIR", "keys/bob.json"),
  mint: () => env("MINT_FILE", "keys/mint.json"),
};

/** Reads keys/mint.json (written by `npm run setup`). Throws a friendly error when absent. */
export function loadMint(): PublicKey {
  const path = paths.mint();
  if (!fs.existsSync(path)) {
    throw new Error(`No mint found at ${path}. Run this first: npm run setup`);
  }
  const { mint } = JSON.parse(fs.readFileSync(path, "utf8"));
  if (!mint) throw new Error(`${path} has no "mint" field.`);
  return new PublicKey(mint);
}

/**
 * Runs one transfer: the sender's wallet moves USDC, the sponsor wallet pays
 * the network fee. Returns the transaction signature.
 */
export async function transferUsdc(amount: number, recipient: PublicKey): Promise<string> {
  // Throws instead of silently creating an empty wallet when setup never ran.
  const sponsor = readKeypair(paths.sponsor());
  const sender = readKeypair(paths.sender());
  const mint = loadMint();
  return sendUsdc(sponsor, sender, recipient, mint, amount);
}

/** Returns the sender's current balance in Rand. */
export async function getSenderBalance(): Promise<number> {
  const sender = readKeypair(paths.sender());
  const mint = loadMint();
  return getBalance(sender.publicKey, mint);
}
