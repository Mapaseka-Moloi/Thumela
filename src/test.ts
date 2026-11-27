import { readKeypair } from "./config";
import { transferUsdc } from "./transfer";

async function main() {
  const bob = readKeypair("keys/bob.json");
  const sig = await transferUsdc(10, bob.publicKey);
  console.log(`Sent 10 test USDC. https://explorer.solana.com/tx/${sig}?cluster=devnet`);
}
main().catch((err) => {
  console.error("Send failed:", err?.message ?? err);
  process.exit(1);
});
