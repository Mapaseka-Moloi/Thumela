import "dotenv/config";
import fs from "fs";
import { PublicKey } from "@solana/web3.js";
import { Bot, GrammyError } from "grammy";
import { isAuthorized, parseAdminIds } from "./auth";
import { knownNames, loadContacts, resolveRecipient } from "./contacts";
import { parsePaymentRequest, validateAmount } from "./parser";
import { paths, transferUsdc } from "./transfer";

const token = process.env.BOT_TOKEN?.trim();
if (!token || /^(paste_|your_|xxx|changeme)/i.test(token)) {
  console.error(
    "BOT_TOKEN is missing or still a placeholder in .env.\n" +
      "1. Open Telegram, talk to @BotFather, run /newbot and copy the token.\n" +
      "2. Put it in .env as BOT_TOKEN=123456:ABC-DEF...\n" +
      "3. Run: npm start"
  );
  process.exit(1);
}

const bot = new Bot(token);

interface Pending {
  amount: number;
  recipient: PublicKey;
  label: string;
}
const pending = new Map<number, Pending>();

const contacts = loadContacts();
if (contacts.size === 0) {
  console.warn(
    'contacts.json has no usable contacts — nobody can be paid yet.\n' +
      'Create contacts.json next to package.json: { "Mama": "<solana address>" }\n' +
      "(see contacts.example.json)"
  );
}

if (!fs.existsSync(paths.mint())) {
  console.warn(`WARNING: ${paths.mint()} is missing — transfers will fail. Run: npm run setup`);
}

const adminIds = parseAdminIds(process.env.ADMIN_IDS);
if (adminIds.length === 0) {
  console.warn(
    "WARNING: ADMIN_IDS is not set in .env — nobody is allowed to use the bot.\n" +
      "Message @userinfobot in Telegram to get your ID, then set ADMIN_IDS=your_id"
  );
}

// Everything below this middleware is admin-only.
bot.use(async (ctx, next) => {
  if (isAuthorized(adminIds, ctx.from?.id)) return next();
  if (ctx.message?.text) await ctx.reply("This bot is private. Ask the owner to add your ID.");
});

bot.command("start", (ctx) => {
  const names = knownNames(contacts);
  return ctx.reply(
    'Hello! Tell me who to send money to, for example: "send R500 to Mama".\n' +
      "Reply YES to confirm, or use /cancel to abort a pending transfer." +
      (names.length ? `\nKnown contacts: ${names.join(", ")}` : "")
  );
});

bot.command("cancel", (ctx) => {
  const had = ctx.from ? pending.delete(ctx.from.id) : false;
  return ctx.reply(had ? "Cancelled — nothing was sent." : "There was nothing to cancel.");
});

bot.on("message:text", async (ctx) => {
  const id = ctx.from.id;
  const text = ctx.message.text.trim();

  const waiting = pending.get(id);
  if (waiting) {
    pending.delete(id);
    if (!/^yes$/i.test(text)) {
      return ctx.reply("Okay, I cancelled it. Nothing was sent.");
    }

    const receipt = await ctx.reply(`Sending R${waiting.amount} to ${waiting.label}…`);
    try {
      const sig = await transferUsdc(waiting.amount, waiting.recipient);
      return ctx.api.editMessageText(
        ctx.chat.id,
        receipt.message_id,
        `✅ Sent R${waiting.amount} to ${waiting.label}.\n` +
          `https://explorer.solana.com/tx/${sig}?cluster=devnet`
      );
    } catch (err) {
      console.error("Transfer failed:", err);
      return ctx.api.editMessageText(
        ctx.chat.id,
        receipt.message_id,
        `⚠️ Could not send: ${(err as Error).message ?? err}`
      );
    }
  }

  const request = parsePaymentRequest(text);
  if (!request) {
    return ctx.reply('I did not understand. Try: "send R500 to Mama"');
  }
  const problem = validateAmount(request.amount);
  if (problem) {
    return ctx.reply(problem);
  }

  // Resolve "Mama" to a wallet: contacts.json first, then a raw base58 address.
  const resolved = resolveRecipient(contacts, request.recipient);
  if (!resolved.ok) {
    return ctx.reply(resolved.error);
  }

  pending.set(id, { amount: request.amount, recipient: resolved.recipient, label: resolved.label });
  return ctx.reply(
    `Send R${request.amount} to ${resolved.label}? Reply YES to confirm, anything else (or /cancel) to abort.`
  );
});

bot.catch((err) => {
  const e = err.error;
  if (e instanceof GrammyError) {
    console.error(`Telegram API error on ${e.method}: ${e.description}`);
  } else {
    console.error("Bot error:", e);
  }
});

bot.start({ onStart: () => console.log("Bot is running (long polling)") })

  .catch((err) => {
    console.error("Failed to start bot:", err?.description ?? err);
    process.exit(1);
  });
