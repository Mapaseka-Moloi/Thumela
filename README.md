# Thumela

A Telegram bot that sends USDC on Solana (devnet). The sponsor wallet pays all
fees, so the person sending money never needs SOL.

## Prerequisites

- Node.js 18+ (tested on Node 24)
- A Telegram bot token from [@BotFather](https://t.me/BotFather) (`/newbot`)
- A Solana devnet wallet with a little SOL (faucet: https://faucet.solana.com)

## Setup

```bash
npm install
```

Create a `.env` file in the project root (it is gitignored — never commit it):

```
BOT_TOKEN=123456789:ABC-your-real-token-here
# optional, overrides the default devnet RPC
SOLANA_RPC_URL=https://api.devnet.solana.com
```

## Run

| Command          | What it does                                            |
| ---------------- | ------------------------------------------------------- |
| `npm start`      | Starts the Telegram bot (long polling)                  |
| `npm run setup`  | Creates sponsor/alice/bob keypairs, a devnet mint, and mints 1000 test USDC to Alice |
| `npm run send`   | Sends 10 test USDC from Alice to Bob and prints the explorer link |
| `npm run typecheck` | Type-checks the project (`tsc --noEmit`)              |

First run order:

```bash
npm run setup     # fund keys/sponsor.json with devnet SOL first if airdrop fails
npm start         # in another terminal: talk to your bot
```

## Talking to the bot

```
/start               -> Hello! Tell me who to send money to...
send R500 to Mama    -> Send R500 to Mama? Reply YES to confirm...
YES                  -> Done (demo mode).
```

> **Demo mode:** `src/bot.ts` does not yet call `src/sendUsdc.ts` — confirmation
> replies are simulated until the sponsor wallet is funded and a name -> wallet
> mapping exists. The transfer logic itself is implemented and tested by
> `npm run send`.

## Project layout

```
src/config.ts    connection + keypair loading (keys/ is gitignored)
src/setup.ts     devnet mint + test accounts
src/sendUsdc.ts  SPL token transfer, sponsor pays fees
src/test.ts      end-to-end send test
src/bot.ts       Telegram bot entry point
```
