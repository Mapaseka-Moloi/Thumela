import "dotenv/config";
import { Connection, Keypair } from "@solana/web3.js";
import fs from "fs";

export const connection = new Connection(
  process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com",
  "confirmed"
);

export function loadOrCreateKeypair(path: string): Keypair {
  if (fs.existsSync(path)) {
    return readKeypair(path);
  }
  fs.mkdirSync(path.replace(/[\\/][^\\/]+$/, "") || ".", { recursive: true });
  const kp = Keypair.generate();
  fs.writeFileSync(path, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}

/**
 * Reads an existing keypair. Unlike loadOrCreateKeypair it refuses to invent a
 * new empty wallet, which would otherwise produce confusing "no funds" errors.
 */
export function readKeypair(path: string): Keypair {
  if (!fs.existsSync(path)) {
    throw new Error(`Keypair not found: ${path} — run "npm run setup" first.`);
  }
  const secret = JSON.parse(fs.readFileSync(path, "utf8"));
  if (!Array.isArray(secret) || secret.length === 0) {
    throw new Error(`${path} does not contain a secret key array.`);
  }
  return Keypair.fromSecretKey(Uint8Array.from(secret));
}
