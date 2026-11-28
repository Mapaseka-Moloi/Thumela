# Thumela

A Telegram bot that sends USDC on Solana (devnet). The sponsor wallet pays all
network fees, so the person sending money never needs SOL.

## Prerequisites

- Node.js 18+ (tested on Node 24)
- A Telegram bot token from [@BotFather](https://t.me/BotFather) (`/newbot`)
- A little devnet SOL for the sponsor wallet (https://faucet.solana.com)

## Setup

```bash
npm install
cp .env.example .env      # then edit it
```

`.env` (gitignored — never commit it):

```
BOT_TOKEN=123456789:ABC-your-real-token-here
ADMIN_IDS=your_telegram_id        # from @userinfobot — required to send
```

Without `ADMIN_IDS` the bot refuses everyone, by design.

## Run

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm start`         | Starts the Telegram bot (long polling)                    |
| `npm run setup`     | Creates keypairs, a devnet mint, and mints 1000 test USDC to Alice |
| `npm run send`      | Sends 10 test USDC from Alice to Bob, prints explorer link |
| `npm run doctor`    | Checks .env, wallets, mint, RPC and balances — lists what's blocking you |
| `npm test`          | Unit tests for parsing, auth and contacts                |
| `npm run typecheck` | Type-checks the project (`tsc --noEmit`)                  |

First-run order:

```bash
npm run doctor      # see what is still missing
npm run setup       # needs a funded sponsor wallet (see Troubleshooting)
npm run doctor      # should report no blockers
npm start           # in another terminal: talk to your bot
```

## Paying people: contacts.json

The bot only pays addresses it knows. Create `contacts.json` next to
`package.json` (gitignored; see `contacts.example.json`):

```json
{
  "Mama": "<solana address>",
  "Uncle Sipho": "<solana address>"
}
```

Names are matched ignoring case and extra spaces. You can also paste a raw
address straight into the chat — `send R500 to 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM`
works and shows a shortened label. Invalid entries are skipped with a warning,
so a typo in the file never crashes the bot.

## Talking to the bot

Thumela hides all blockchain complexity from the user — it feels like everyday mobile money inside Telegram, while settling gaslessly on Solana devnet under the hood:

```
/start or /help      -> welcome + simple examples
balance / /balance   -> 💰 Available balance: R1,000
contacts / /contacts -> 👥 Saved contacts: Alice, Bob
🎙️ Voice note        -> say "send R50 to Bob" (when GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY is set)
send R500 to Mama    -> Send R500 to Mama? [✅ Confirm R500] [❌ Cancel]
pay Mama R500        -> also works!
[✅ Confirm] or YES  -> ✅ Sent R500 to Mama + Ref + Remaining balance + [🔍 View Verification]
/cancel              -> aborts a pending transfer
send R0 to Mama      -> rejected (amount validation)
send to Mama         -> rejected (no amount)
```

Only `ADMIN_IDS` may use the bot; everyone else gets "This bot is private."

## Transfers

`src/sendUsdc.ts` moves USDC with an SPL `TransferChecked`:

- the **sponsor** wallet pays the transaction fee (sender needs no SOL)
- the **recipient's token account is created on the fly** if it doesn't exist
- pre-flight checks report missing USDC, a missing setup, or an unfunded
  sponsor in plain English before anything is signed
- decimals are read from the mint, not hard-coded

## Troubleshooting

**`BOT_TOKEN is missing or still a placeholder`** — put a real token from
@BotFather into `.env`.

**`Devnet airdrop failed` / `410 The RPC faucet is closed on this cluster`**
— the programmatic faucet is disabled; use the web faucet at
https://faucet.solana.com (sign in with GitHub for more than 2 claims per 8
hours), or https://faucet.chainstack.com for 1 SOL per 24h. Fund **your** sponsor
wallet — `npm run setup` prints the address (it also lives in
`keys/sponsor.json`, which is gitignored and differs per clone). About 0.1 SOL
is plenty; the setup script mints the test USDC itself.

**`No mint found at keys/mint.json`** — run `npm run setup` first.

**`This bot is private`** — add your Telegram ID to `ADMIN_IDS` in `.env` and
restart.

## Project layout

```
src/config.ts      connection, strict/creating keypair loaders
src/transfer.ts    loads wallets + mint, runs one transfer (env-overridable paths)
src/sendUsdc.ts    SPL transfer with pre-flight checks, sponsor pays fees
src/contacts.ts    contacts.json loading + recipient resolution
src/parser.ts      "send R500 to Mama" parsing and amount rules
src/auth.ts        ADMIN_IDS whitelist
src/setup.ts       devnet mint + test accounts
src/test.ts        end-to-end send test
src/bot.ts         Telegram bot entry point
src/doctor.ts       environment/keys/balance diagnostic (npm run doctor)
*.test.ts          unit tests (npm test)
```
