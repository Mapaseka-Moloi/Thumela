import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import fs from "fs";
import path from "path";
import { connection, loadOrCreateKeypair } from "./config";
import { paths } from "./transfer";

async function main() {
  const sponsor = loadOrCreateKeypair(paths.sponsor());
  const alice = loadOrCreateKeypair(paths.sender());
  loadOrCreateKeypair(paths.bob());
  console.log("Sponsor address:", sponsor.publicKey.toBase58());

  if ((await connection.getBalance(sponsor.publicKey)) < 0.05 * LAMPORTS_PER_SOL) {
    try {
      const sig = await connection.requestAirdrop(sponsor.publicKey, 2 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
      console.log("Airdrop received:", `https://explorer.solana.com/tx/${sig}?cluster=devnet`);
    } catch {
      console.error(
        "Devnet airdrop failed (usually rate-limited or closed).\n" +
          `Fund this address with devnet SOL, then run again: ${sponsor.publicKey.toBase58()}\n` +
          "Faucet: https://faucet.solana.com"
      );
      process.exit(1);
    }
  }

  const mint = await createMint(connection, sponsor, sponsor.publicKey, null, 6);
  const aliceAta = await getOrCreateAssociatedTokenAccount(connection, sponsor, mint, alice.publicKey);
  await mintTo(connection, sponsor, mint, aliceAta.address, sponsor, 1000 * 1_000_000);

  const mintFile = paths.mint();
  fs.mkdirSync(path.dirname(mintFile), { recursive: true });
  fs.writeFileSync(mintFile, JSON.stringify({ mint: mint.toBase58() }, null, 2) + "\n");
  console.log("Mint:", mint.toBase58(), "- Alice has 1000 test USDC");
}
main().catch((err) => {
  console.error("Setup failed:", err?.message ?? err);
  process.exit(1);
});
