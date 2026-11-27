import "dotenv/config";
import { Connection, Keypair } from "@solana/web3.js";
import fs from "fs";

export const connection = new Connection(
  process.env.SOLANA_RPC_URL || "https://api.devnet.solana.com",
  "confirmed"
);

export function loadOrCreateKeypair(path: string): Keypair {
  if (fs.existsSync(path)) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path, "utf8"))));
  }
  fs.mkdirSync(path.replace(/[\\/][^\\/]+$/, "") || ".", { recursive: true });
  const kp = Keypair.generate();
  fs.writeFileSync(path, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}
