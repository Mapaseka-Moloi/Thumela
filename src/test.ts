import { PublicKey } from "@solana/web3.js";
import fs from "fs";
import { loadOrCreateKeypair } from "./config";
import { sendUsdc } from "./sendUsdc";

async function main() {
  if (!fs.existsSync("keys/mint.json")) {
    console.error("No mint found at keys/mint.json. Run this first:  npm run setup");
    process.exit(1);
  }
  const sponsor = loadOrCreateKeypair("keys/sponsor.json");
  const alice = loadOrCreateKeypair("keys/alice.json");
  const bob = loadOrCreateKeypair("keys/bob.json");
  const mint = new PublicKey(JSON.parse(fs.readFileSync("keys/mint.json", "utf8")).mint);

  const sig = await sendUsdc(sponsor, alice, bob.publicKey, mint, 10);
  console.log(`https://explorer.solana.com/tx/${sig}?cluster=devnet`);
}
main().catch((err) => {
  console.error("Send failed:", err?.message ?? err);
  process.exit(1);
});
