import "dotenv/config";
import fs from "fs";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { connection, readKeypair } from "./config";
import { knownNames, loadContacts } from "./contacts";
import { loadMint, paths } from "./transfer";
import { detectVoiceProvider, canSpeak } from "./voice";

type State = "ok" | "warn" | "fail";
const results: Array<{ state: State; label: string; detail: string }> = [];

const record = (state: State, label: string, detail: string) => results.push({ state, label, detail });

const isPlaceholder = (v?: string) => !v || /^(paste_|your_|xxx|changeme)/i.test(v.trim());

async function main() {
  // --- .env -----------------------------------------------------------
  if (!fs.existsSync(".env")) {
    record("fail", ".env", "missing — copy .env.example to .env and fill it in");
  } else if (isPlaceholder(process.env.BOT_TOKEN)) {
    record("fail", "BOT_TOKEN", "missing or placeholder — get one from @BotFather");
  } else {
    record("ok", "BOT_TOKEN", "set");
  }

  const admins = (process.env.ADMIN_IDS ?? "")
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isInteger(v) && v > 0);
  record(
    admins.length ? "ok" : "fail",
    "ADMIN_IDS",
    admins.length ? `${admins.length} admin(s)` : "unset — nobody may use the bot (message @userinfobot for your ID)"
  );

  const voice = detectVoiceProvider();
  const tts = canSpeak();
  record(
    voice ? "ok" : "warn",
    "voice notes",
    voice
      ? `enabled (${voice})${tts ? " + spoken receipts (ElevenLabs TTS)" : ""}`
      : "optional — set ELEVENLABS_API_KEY (or GEMINI/GROQ/OPENAI) to enable"
  );

  // --- contacts -------------------------------------------------------
  if (!fs.existsSync("contacts.json")) {
    record("warn", "contacts.json", "missing — nobody can be paid (copy contacts.example.json)");
  } else {
    const contacts = loadContacts("contacts.json");
    const names = knownNames(contacts);
    record(
      names.length ? "ok" : "warn",
      "contacts.json",
      names.length ? `${names.length} contact(s): ${names.join(", ")}` : "no valid contacts"
    );
  }

  // --- wallets --------------------------------------------------------
  let sponsorPk: PublicKey | null = null;
  const wallets: Array<[label: string, path: string]> = [
    ["sponsor", paths.sponsor()],
    ["sender", paths.sender()],
    ["recipient", paths.bob()],
  ];
  for (const [label, path] of wallets) {
    if (!fs.existsSync(path)) {
      record(label === "sponsor" ? "fail" : "warn", `${label} keypair`, `${path} missing — run: npm run setup`);
      continue;
    }
    const kp = readKeypair(path);
    if (label === "sponsor") sponsorPk = kp.publicKey;
    record("ok", `${label} keypair`, path);
  }

  // --- mint -----------------------------------------------------------
  let mintOk = false;
  if (!fs.existsSync(paths.mint())) {
    record("fail", "mint", `${paths.mint()} missing — run: npm run setup`);
  } else {
    mintOk = true;
    record("ok", "mint", loadMint().toBase58());
  }

  // --- network --------------------------------------------------------
  try {
    await connection.getVersion();
    record("ok", "RPC", connection.rpcEndpoint);
  } catch (err) {
    record("fail", "RPC", `unreachable: ${(err as Error).message}`);
  }

  // --- balances -------------------------------------------------------
  if (sponsorPk) {
    try {
      const lamports = await connection.getBalance(sponsorPk);
      const sol = lamports / LAMPORTS_PER_SOL;
      record(
        sol >= 0.05 ? "ok" : "fail",
        "sponsor balance",
        `${sol.toFixed(4)} SOL${sol >= 0.05 ? "" : " — needs ≥0.05, fund at https://faucet.solana.com"}`
      );
    } catch (err) {
      record("warn", "sponsor balance", `could not read: ${(err as Error).message}`);
    }
  }

  if (mintOk) {
    try {
      const sender = readKeypair(paths.sender());
      const ata = getAssociatedTokenAddressSync(loadMint(), sender.publicKey);
      const bal = await connection.getTokenAccountBalance(ata);
      record("ok", "sender USDC", `${bal.value.uiAmountString} USDC`);
    } catch {
      record("warn", "sender USDC", "no token account — run: npm run setup");
    }
  }

  // --- report ---------------------------------------------------------
  const icon: Record<State, string> = { ok: "  ok  ", warn: " warn ", fail: " FAIL " };
  console.log("\nThumela doctor\n");
  for (const r of results) console.log(`${icon[r.state]} ${r.label.padEnd(18)} ${r.detail}`);

  const failed = results.filter((r) => r.state === "fail").length;
  const warned = results.filter((r) => r.state === "warn").length;
  console.log(
    `\n${failed ? `${failed} blocking problem(s)` : "No blockers."}${warned ? `, ${warned} warning(s)` : ""}`
  );
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error("Doctor crashed:", err?.message ?? err);
  process.exit(1);
});
