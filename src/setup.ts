import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import fs from "fs";
import { connection, loadOrCreateKeypair } from "./config";

async function main() {
  const sponsor = loadOrCreateKeypair("keys/sponsor.json");
  const alice = loadOrCreateKeypair("keys/alice.json");
  loadOrCreateKeypair("keys/bob.json");
  console.log("Sponsor address:", sponsor.publicKey.toBase58());

  if ((await connection.getBalance(sponsor.publicKey)) < 0.05 * LAMPORTS_PER_SOL) {
    try {
      const sig = await connection.requestAirdrop(sponsor.publicKey, 2 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
      console.log("Airdrop received:", `https://explorer.solana.com/tx/${sig}?cluster=devnet`);
    } catch {
      console.error(
        "Devnet airdrop failed (usually rate-limited).\n" +
          `Fund this address with devnet SOL, then run again: ${sponsor.publicKey.toBase58()}\n` +
          "Faucet: https://faucet.solana.com"
      );
      process.exit(1);
    }
  }

  const mint = await createMint(connection, sponsor, sponsor.publicKey, null, 6);
  const aliceAta = await getOrCreateAssociatedTokenAccount(connection, sponsor, mint, alice.publicKey);
  await mintTo(connection, sponsor, mint, aliceAta.address, sponsor, 1000 * 1_000_000);

  fs.writeFileSync("keys/mint.json", JSON.stringify({ mint: mint.toBase58() }));
  console.log("Mint:", mint.toBase58(), "- Alice has 1000 test USDC");
}
main().catch((err) => {
  console.error("Setup failed:", err?.message ?? err);
  process.exit(1);
});
