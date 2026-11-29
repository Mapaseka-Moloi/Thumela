#!/usr/bin/env node
/**
 * Prints the environment variables a host (Render/Railway/Fly) needs, built from
 * the key files on this machine. Copy the output into the host's dashboard.
 *
 * Usage: npm run deploy:env
 *
 * These values are secrets. Do not paste them into chat, a repo, or a screenshot.
 */
const fs = require("fs");
const path = require("path");

const read = (file, label) => {
  if (!fs.existsSync(file)) return null;
  try {
    return fs.readFileSync(file, "utf8");
  } catch (err) {
    console.error(`could not read ${label} (${file}): ${err.message}`);
    return null;
  }
};

const compact = (json, label) => {
  try {
    return JSON.stringify(JSON.parse(json));
  } catch {
    console.error(`${label} is not valid JSON — skipping`);
    return null;
  }
};

const out = [];
const put = (key, value) => {
  if (value) out.push(`${key}=${value}`);
};

const sponsor = read("keys/sponsor.json", "sponsor keypair");
if (sponsor) put("SPONSOR_KEYPAIR_JSON", compact(sponsor, "keys/sponsor.json"));

const sender = read("keys/alice.json", "sender keypair");
if (sender) put("SENDER_KEYPAIR_JSON", compact(sender, "keys/alice.json"));

const bob = read("keys/bob.json", "bob keypair");
if (bob) put("BOB_KEYPAIR_JSON", compact(bob, "keys/bob.json"));

const mint = read("keys/mint.json", "mint file");
if (mint) {
  try {
    put("MINT_ADDRESS", JSON.parse(mint).mint);
  } catch {
    console.error("keys/mint.json has no valid mint field — skipping");
  }
}

const contacts = read("contacts.json", "contacts");
if (contacts) put("CONTACTS_JSON", compact(contacts, "contacts.json"));

if (!out.length) {
  console.error("Nothing to print — run `npm run setup` first so keys/ exists.");
  process.exit(1);
}

console.log("# Paste these into your host's environment settings.");
console.log("# Also set BOT_TOKEN and ADMIN_IDS. Keep this output private.");
console.log();
console.log(out.join("\n"));
