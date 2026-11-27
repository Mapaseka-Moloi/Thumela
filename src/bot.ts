import "dotenv/config";
import { Bot, GrammyError } from "grammy";
import { isAuthorized, parseAdminIds } from "./auth";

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
const pending = new Map<number, { amount: number; name: string }>();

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

bot.command("start", (ctx) =>
  ctx.reply('Hello! Tell me who to send money to, for example: "send R500 to Mama"')
);

bot.on("message:text", async (ctx) => {
  const id = ctx.from.id;
  const text = ctx.message.text.trim();

  const waiting = pending.get(id);
  if (waiting) {
    pending.delete(id);
    if (/^yes$/i.test(text)) {
      // TODO: call sendUsdc here once the sponsor wallet is funded
      return ctx.reply(`Done (demo mode). R${waiting.amount} sent to ${waiting.name}.`);
    }
    return ctx.reply("Okay, I cancelled it. Nothing was sent.");
  }

  const m = text.match(/send\s+R?\s*(\d+(?:\.\d+)?)\s+to\s+(.+)/i);
  if (!m) {
    return ctx.reply('I did not understand. Try: "send R500 to Mama"');
  }
  const amount = Number(m[1]);
  const name = m[2].trim();
  pending.set(id, { amount, name });
  return ctx.reply(`Send R${amount} to ${name}? Reply YES to confirm, or anything else to cancel.`);
});

bot.catch((err) => {
  const e = err.error;
  if (e instanceof GrammyError) {
    console.error(`Telegram API error on ${e.method}: ${e.description}`);
  } else {
    console.error("Bot error:", e);
  }
});

bot.start()
  .then(() => console.log("Bot is running (long polling)"))
  .catch((err) => {
    console.error("Failed to start bot:", err?.description ?? err);
    process.exit(1);
  });
