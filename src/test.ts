import { PublicKey } from "@solana/web3.js";
import fs from "fs";
import { loadOrCreateKeypair } from "./config";
import { sendUsdc } from "./sendUsdc";

async function main() {
  const sponsor = loadOrCreateKeypair("keys/sponsor.json");
  const alice = loadOrCreateKeypair("keys/alice.json");
  const bob = loadOrCreateKeypair("keys/bob.json");
  const mint = new PublicKey(JSON.parse(fs.readFileSync("keys/mint.json", "utf8")).mint);

  const sig = await sendUsdc(sponsor, alice, bob.publicKey, mint, 10);
  console.log(`https://explorer.solana.com/tx/${sig}?cluster=devnet`);
}
main();
