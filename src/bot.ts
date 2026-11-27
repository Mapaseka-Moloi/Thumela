import "dotenv/config";
import { Bot } from "grammy";

const bot = new Bot(process.env.BOT_TOKEN!);
const pending = new Map<number, { amount: number; name: string }>();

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

bot.start();
console.log("Bot is running");
