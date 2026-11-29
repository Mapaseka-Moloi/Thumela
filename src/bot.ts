import "dotenv/config";
import "./health";
import fs from "fs";
import { PublicKey } from "@solana/web3.js";
import { Bot, Context, GrammyError, InlineKeyboard, InputFile } from "grammy";
import { isAuthorized, parseAdminIds } from "./auth";
import { knownNames, loadContacts, resolveRecipient } from "./contacts";
import { parsePaymentRequest, validateAmount } from "./parser";
import { getSenderBalance, paths, transferUsdc } from "./transfer";
import { detectVoiceProvider, canSpeak, speakText, transcribeAudio } from "./voice";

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

const formatRand = (amount: number) =>
  `R${amount.toLocaleString("en-ZA", { minimumFractionDigits: amount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

const shortRef = (sig: string) => `${sig.slice(0, 4)}…${sig.slice(-4)}`;

function welcomeText(): string {
  const names = knownNames(contacts);
  const voiceLine = detectVoiceProvider()
    ? '\n• Or send a 🎙️ voice note: "send R50 to Bob"'
    : "";
  return (
    "👋 Welcome to Thumela — instant money transfers, right in chat.\n\n" +
    "Just type what you want to do:\n" +
    '• "send R50 to Bob" or "pay Bob R50"\n' +
    '• "balance" — check your available balance\n' +
    '• "contacts" — see people you can pay' +
    voiceLine +
    "\n\nZero fees to send. Instant confirmation." +
    (names.length ? `\n\nSaved contacts: ${names.join(", ")}` : "")
  );
}

async function replyBalance(ctx: Context) {
  try {
    const balance = await getSenderBalance();
    return ctx.reply(`💰 Available balance: ${formatRand(balance)}`);
  } catch (err) {
    console.error("Balance check failed:", err);
    return ctx.reply("⚠️ Could not check your balance right now. Please try again shortly.");
  }
}

function replyContacts(ctx: Context) {
  const names = knownNames(contacts);
  return ctx.reply(
    names.length
      ? `👥 Saved contacts: ${names.join(", ")}\n\nTry: "send R50 to ${names[0]}"`
      : "No contacts are saved yet. You can still pay someone by pasting their payment ID."
  );
}

async function executeTransfer(ctx: Context, chatId: number, messageId: number, waiting: Pending) {
  await ctx.api.editMessageText(chatId, messageId, `⏳ Sending ${formatRand(waiting.amount)} to ${waiting.label}…`);
  try {
    const sig = await transferUsdc(waiting.amount, waiting.recipient);
    const remaining = await getSenderBalance().catch(() => null);
    const balanceLine = remaining !== null ? `\nRemaining balance: ${formatRand(remaining)}` : "";
    const receiptText = `✅ Sent ${formatRand(waiting.amount)} to ${waiting.label}\nRef: ${shortRef(sig)}${balanceLine}`;
    const verifyKeyboard = new InlineKeyboard().url(
      "🔍 View Verification",
      `https://explorer.solana.com/tx/${sig}?cluster=devnet`
    );

    await ctx.api.editMessageText(chatId, messageId, receiptText, { reply_markup: verifyKeyboard });

    // ElevenLabs TTS: speak the receipt back so the user hears the confirmation.
    if (canSpeak()) {
      const ttsText = `Sent ${formatRand(waiting.amount)} to ${waiting.label}. Remaining balance: ${remaining !== null ? formatRand(remaining) : "unavailable"}.`;
      const audio = await speakText(ttsText).catch((e) => {
        console.error("TTS failed:", e);
        return null;
      });
      if (audio) {
        await ctx.api.sendVoice(chatId, new InputFile(audio, "receipt.mp3"));
      }
    }
  } catch (err) {
    console.error("Transfer failed:", err);
    return ctx.api.editMessageText(
      chatId,
      messageId,
      `⚠️ Could not send: ${(err as Error).message ?? err}`
    );
  }
}

async function handleUserText(ctx: Context, userId: number, chatId: number, rawText: string) {
  const text = rawText.trim();

  const waiting = pending.get(userId);
  if (waiting) {
    pending.delete(userId);
    if (/^yes$/i.test(text)) {
      const receipt = await ctx.reply(`⏳ Sending ${formatRand(waiting.amount)} to ${waiting.label}…`);
      return executeTransfer(ctx, chatId, receipt.message_id, waiting);
    }
    // If they sent a brand-new payment request instead of YES, process it below.
    if (!parsePaymentRequest(text)) {
      return ctx.reply("Okay, I cancelled it. Nothing was sent.");
    }
  }

  if (/^(?:my\s+|check\s+)?balance$/i.test(text)) {
    return replyBalance(ctx);
  }
  if (/^(?:my\s+)?contacts$/i.test(text)) {
    return replyContacts(ctx);
  }

  const request = parsePaymentRequest(text);
  if (!request) {
    return ctx.reply(
      'I didn\'t catch that. Try:\n• "send R50 to Bob"\n• "pay Bob R50"\n• "balance"'
    );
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

  pending.set(userId, { amount: request.amount, recipient: resolved.recipient, label: resolved.label });
  const confirmKeyboard = new InlineKeyboard()
    .text(`✅ Confirm ${formatRand(request.amount)}`, "confirm_send")
    .text("❌ Cancel", "cancel_send");

  return ctx.reply(
    `Send ${formatRand(request.amount)} to ${resolved.label}?\nNo transfer fee.`,
    { reply_markup: confirmKeyboard }
  );
}

// Everything below this middleware is admin-only.
bot.use(async (ctx, next) => {
  if (isAuthorized(adminIds, ctx.from?.id)) return next();
  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery({ text: "This bot is private.", show_alert: true });
    return;
  }
  if (ctx.message?.text || ctx.message?.voice || ctx.message?.audio) {
    await ctx.reply("This bot is private. Ask the owner to add your ID.");
  }
});

bot.command(["start", "help"], (ctx) => ctx.reply(welcomeText()));

bot.command("balance", (ctx) => replyBalance(ctx));

bot.command("contacts", (ctx) => replyContacts(ctx));

bot.command("cancel", (ctx) => {
  const had = ctx.from ? pending.delete(ctx.from.id) : false;
  return ctx.reply(had ? "Cancelled — nothing was sent." : "There was nothing to cancel.");
});

bot.callbackQuery("confirm_send", async (ctx) => {
  const id = ctx.from.id;
  const waiting = pending.get(id);
  if (!waiting) {
    return ctx.answerCallbackQuery({ text: "This transfer request has expired." });
  }
  pending.delete(id);
  await ctx.answerCallbackQuery();

  const msg = ctx.callbackQuery.message;
  if (!msg) return;
  return executeTransfer(ctx, msg.chat.id, msg.message_id, waiting);
});

bot.callbackQuery("cancel_send", async (ctx) => {
  const id = ctx.from.id;
  pending.delete(id);
  await ctx.answerCallbackQuery({ text: "Cancelled" });

  const msg = ctx.callbackQuery.message;
  if (msg) {
    return ctx.api.editMessageText(msg.chat.id, msg.message_id, "Cancelled — nothing was sent.");
  }
});

bot.on("message:text", (ctx) => handleUserText(ctx, ctx.from.id, ctx.chat.id, ctx.message.text));

bot.on(["message:voice", "message:audio"], async (ctx) => {
  console.log(`Received voice/audio message from ${ctx.from.id}`);
  if (!detectVoiceProvider()) {
    return ctx.reply('🎙️ Voice notes are not enabled yet. Please type your message (e.g. "send R50 to Bob").');
  }

  const status = await ctx.reply("🎙️ Listening…");
  try {
    const file = await ctx.getFile();
    if (!file.file_path) throw new Error("Telegram did not return an audio file path.");

    const fileUrl = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
    const res = await fetch(fileUrl);
    if (!res.ok) throw new Error(`Could not download voice note (${res.status}).`);

    const audio = Buffer.from(await res.arrayBuffer());
    const mimeType = ctx.message.voice?.mime_type || ctx.message.audio?.mime_type || "audio/ogg";
    const transcript = await transcribeAudio(audio, mimeType);
    console.log(`Transcribed voice note: "${transcript}"`);

    await ctx.api.editMessageText(ctx.chat.id, status.message_id, `🎙️ Heard: "${transcript}"`);
    return handleUserText(ctx, ctx.from.id, ctx.chat.id, transcript);
  } catch (err) {
    console.error("Voice note failed:", err);
    return ctx.api.editMessageText(
      ctx.chat.id,
      status.message_id,
      "⚠️ Couldn't process that voice note. Please try again or type your message."
    );
  }
});

bot.catch((err) => {
  const e = err.error;
  if (e instanceof GrammyError) {
    console.error(`Telegram API error on ${e.method}: ${e.description}`);
  } else {
    console.error("Bot error:", e);
  }
});

bot.start({ onStart: () => console.log("Bot is running (long polling)") }).catch((err) => {
  console.error("Failed to start bot:", err?.description ?? err);
  process.exit(1);
});
