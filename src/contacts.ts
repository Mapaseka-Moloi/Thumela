import fs from "fs";
import { PublicKey } from "@solana/web3.js";

export interface Contact {
  label: string;
  address: PublicKey;
}

/** contacts.json is a flat map of name -> Solana address. */
export type Contacts = Map<string, Contact>;

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function loadContacts(path = "contacts.json"): Contacts {
  const contacts: Contacts = new Map();
  if (!fs.existsSync(path)) return contacts;

  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(path, "utf8"));
  } catch (err) {
    console.warn(`contacts.json is not valid JSON: ${(err as Error).message}`);
    return contacts;
  }
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    console.warn('contacts.json must be a JSON object like { "Mama": "<solana address>" }');
    return contacts;
  }

  for (const [label, address] of Object.entries(raw as Record<string, unknown>)) {
    try {
      contacts.set(normalizeName(label), { label, address: new PublicKey(String(address)) });
    } catch {
      console.warn(`Skipping contact "${label}": "${address}" is not a valid Solana address`);
    }
  }
  return contacts;
}

/** Case-insensitive, whitespace-insensitive lookup. */
export function lookupContact(contacts: Contacts, name: string): Contact | null {
  return contacts.get(normalizeName(name)) ?? null;
}

/** True when the text is a bare base58 Solana address (32-44 chars). */
export function looksLikeAddress(text: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) return false;
  try {
    new PublicKey(text);
    return true;
  } catch {
    return false;
  }
}

export function knownNames(contacts: Contacts): string[] {
  return [...contacts.values()].map((c) => c.label).sort();
}

export type Resolution =
  | { ok: true; recipient: PublicKey; label: string }
  | { ok: false; error: string };

/**
 * Turns the free text after "to ..." into a wallet address:
 * first a contacts.json match, otherwise a bare base58 address.
 */
export function resolveRecipient(contacts: Contacts, text: string): Resolution {
  const contact = lookupContact(contacts, text);
  if (contact) return { ok: true, recipient: contact.address, label: contact.label };

  if (looksLikeAddress(text)) {
    return { ok: true, recipient: new PublicKey(text), label: `${text.slice(0, 4)}…${text.slice(-4)}` };
  }

  const names = knownNames(contacts);
  return {
    ok: false,
    error:
      `I don't know who "${text}" is.\n` +
      (names.length
        ? `Known contacts: ${names.join(", ")}.\nAdd new people to contacts.json.`
        : 'Create contacts.json with { "Mama": "<solana address>" } — see contacts.example.json.'),
  };
}
