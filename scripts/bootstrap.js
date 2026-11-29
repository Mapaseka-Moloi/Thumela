#!/usr/bin/env node
/**
 * Deploy-time secret hydration.
 *
 * Hosts like Render/Railway/Fly have no persistent disk and your `keys/` folder
 * is gitignored, so the bot would start with no wallets. This script recreates
 * the files the bot expects from environment variables before `npm start`.
 *
 * It only reads the real process environment (not .env), so local development
 * is untouched unless you export these variables yourself.
 *
 * Supported variables:
 *   SPONSOR_KEYPAIR_JSON  secret key -> $SPONSOR_KEYPAIR (default keys/sponsor.json)
 *   SENDER_KEYPAIR_JSON   secret key -> $SENDER_KEYPAIR  (default keys/alice.json)
 *   BOB_KEYPAIR_JSON      secret key -> $BOB_KEYPAIR     (default keys/bob.json)
 *   MINT_ADDRESS          base58 mint -> $MINT_FILE      (default keys/mint.json)
 *   CONTACTS_JSON         {"Name":"address"} -> contacts.json
 *
 * A secret key may be given as a 64-number JSON array, a base58 string, or a
 * JSON object with a `secretKey` field. Values are never printed.
 */
const fs = require("fs");
const path = require("path");

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function decodeBase58(input) {
  let num = 0n;
  for (const ch of input) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error(`invalid base58 character "${ch}"`);
    num = num * 58n + BigInt(idx);
  }
  const bytes = [];
  while (num > 0n) {
    bytes.push(Number(num % 256n));
    num /= 256n;
  }
  bytes.reverse();
  let zeros = 0;
  while (zeros < input.length && input[zeros] === "1") zeros++;
  return Buffer.from([...new Array(zeros).fill(0), ...bytes]);
}

function parseSecretKey(raw, label) {
  const trimmed = raw.trim();
  let parsed = trimmed;
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(`${label} is not valid JSON`);
    }
  }

  if (Array.isArray(parsed)) {
    if (parsed.length !== 64) throw new Error(`${label} must hold 64 bytes, got ${parsed.length}`);
    return Buffer.from(parsed.map(Number));
  }

  if (parsed && typeof parsed === "object") {
    const key = parsed.secretKey ?? parsed.secret_key ?? parsed.privateKey;
    if (!key) throw new Error(`${label} object has no secretKey field`);
    return parseSecretKey(typeof key === "string" ? key : JSON.stringify(key), label);
  }

  if (typeof parsed === "string") {
    const bytes = decodeBase58(parsed);
    if (bytes.length !== 64) throw new Error(`${label} decodes to ${bytes.length} bytes, expected 64`);
    return bytes;
  }

  throw new Error(`${label} has an unsupported format`);
}

const written = [];
const skipped = [];

function writeJson(file, value, label) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value) + "\n");
  written.push(`${label} -> ${file}`);
}

function hydrateKeypair(envName, file, label) {
  const raw = process.env[envName];
  if (!raw || !raw.trim()) return skipped.push(`${label} (${envName} not set)`);
  const bytes = parseSecretKey(raw, envName);
  writeJson(file, Array.from(bytes), label);
}

function hydrateMint(file) {
  const raw = process.env.MINT_ADDRESS;
  if (!raw || !raw.trim()) return skipped.push(`mint (MINT_ADDRESS not set)`);
  writeJson(file, { mint: raw.trim() }, "mint");
}

function hydrateContacts(file) {
  const raw = process.env.CONTACTS_JSON;
  if (!raw || !raw.trim()) return skipped.push("contacts (CONTACTS_JSON not set)");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("CONTACTS_JSON is not valid JSON");
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error('CONTACTS_JSON must be an object like {"Mama":"<address>"}');
  }
  writeJson(file, parsed, "contacts");
}

function main() {
  hydrateKeypair(
    "SPONSOR_KEYPAIR_JSON",
    process.env.SPONSOR_KEYPAIR?.trim() || "keys/sponsor.json",
    "sponsor keypair"
  );
  hydrateKeypair(
    "SENDER_KEYPAIR_JSON",
    process.env.SENDER_KEYPAIR?.trim() || "keys/alice.json",
    "sender keypair"
  );
  hydrateKeypair("BOB_KEYPAIR_JSON", process.env.BOB_KEYPAIR?.trim() || "keys/bob.json", "bob keypair");
  hydrateMint(process.env.MINT_FILE?.trim() || "keys/mint.json");
  hydrateContacts("contacts.json");

  if (written.length) {
    console.log(`bootstrap: restored ${written.length} file(s) from environment`);
    for (const line of written) console.log(`  + ${line}`);
  } else {
    console.log("bootstrap: nothing to restore (running from local files)");
  }
}

try {
  main();
} catch (err) {
  console.error(`bootstrap: ${err.message}`);
  process.exit(1);
}
