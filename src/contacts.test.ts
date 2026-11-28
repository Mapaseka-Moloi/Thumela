import fs from "fs";
import { Keypair, PublicKey } from "@solana/web3.js";
import { Contacts, knownNames, loadContacts, looksLikeAddress, lookupContact, resolveRecipient } from "./contacts";

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    failures++;
    console.error(`FAIL ${name}: got ${a}, want ${e}`);
  } else {
    console.log(`ok   ${name}`);
  }
}

const TMP = "tmp-contacts.json";
const addr1 = Keypair.generate().publicKey.toBase58();
const addr2 = Keypair.generate().publicKey.toBase58();

const write = (value: unknown) => fs.writeFileSync(TMP, JSON.stringify(value));

// happy path, messy labels
write({ Mama: addr1, "Uncle  Sipho": addr2 });
const contacts = loadContacts(TMP);
check("loads all contacts", contacts.size, 2);
check("finds by exact name", lookupContact(contacts, "Mama")?.address.toBase58(), addr1);
check("finds ignoring case", lookupContact(contacts, "mama")?.address.toBase58(), addr1);
check("finds ignoring extra spaces", lookupContact(contacts, "uncle sipho")?.address.toBase58(), addr2);
check("keeps original label", lookupContact(contacts, "MAMA")?.label, "Mama");
check("unknown contact -> null", lookupContact(contacts, "Tata"), null);
check("lists names sorted", knownNames(contacts), ["Mama", "Uncle  Sipho"]);

// invalid values are skipped, not fatal
write({ Good: addr1, Bad: "not-an-address" });
check("skips invalid address", loadContacts(TMP).size, 1);

// missing / broken files
fs.rmSync(TMP, { force: true });
check("missing file -> empty", loadContacts(TMP).size, 0);
fs.writeFileSync(TMP, "{ not json");
check("broken json -> empty", loadContacts(TMP).size, 0);
fs.writeFileSync(TMP, "[1,2]");
check("array -> empty", loadContacts(TMP).size, 0);
fs.rmSync(TMP, { force: true });

// raw address input
check("valid address accepted", looksLikeAddress(addr1), true);
check("random text rejected", looksLikeAddress("Mama"), false);
check("too short rejected", looksLikeAddress("123"), false);

// resolveRecipient: name -> wallet, or raw address -> wallet
const some: Contacts = new Map([["mama", { label: "Mama", address: new PublicKey(addr1) }]]);
const resolvedName = resolveRecipient(some, "MAMA");
check("resolves contact name", resolvedName.ok && resolvedName.label, "Mama");
check(
  "resolved contact address",
  resolvedName.ok ? resolvedName.recipient.toBase58() : null,
  addr1
);

const resolvedRaw = resolveRecipient(some, addr2);
check(
  "resolves raw address",
  resolvedRaw.ok ? resolvedRaw.recipient.toBase58() : null,
  addr2
);
check("raw address label is shortened", resolvedRaw.ok && resolvedRaw.label, `${addr2.slice(0, 4)}…${addr2.slice(-4)}`);

const unknown = resolveRecipient(some, "Tata");
check("unknown contact fails", unknown.ok, false);
check("unknown error lists names", !unknown.ok && unknown.error.includes("Mama"), true);
check(
  "no contacts -> error is friendly",
  (() => {
    const r = resolveRecipient(new Map(), "Mama");
    return !r.ok && r.error.includes("No contacts are saved yet");
  })(),
  true
);

if (failures > 0) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
console.log("\nAll contacts tests passed");
