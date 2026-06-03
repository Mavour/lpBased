# Base Aerodrome LP Agent

Autonomous monitoring and guarded execution agent for Aerodrome concentrated liquidity positions on Base mainnet. The first version is **dry-run by default**: it reads on-chain position data, evaluates stop-loss/rebalance/compound conditions, estimates transaction paths when a wallet is available, and sends Telegram alerts without sending live transactions.

## Setup

1. Install Node.js 20+.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and fill RPC and Telegram values.
4. Keep `DRY_RUN=true` until the agent has been observed with your real positions.
5. Edit `config.json` and set each real position with `enabled: true`.

Private keys must only live in `.env`. The agent does not require `PRIVATE_KEY` for monitor-only dry-run, but transaction gas estimation and live execution require it.

## Configuration

`.env`:

- `BASE_RPC_URL`, `BASE_RPC_FALLBACK`: primary and fallback Base RPC URLs.
- `PRIVATE_KEY`: wallet private key, required only when `DRY_RUN=false`.
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`: optional alert delivery.
- `DRY_RUN`: defaults to `true`.
- `MAX_GAS_ETH`: max estimated gas cost per transaction, default `0.005`.
- `IL_STOP_LOSS_PERCENT`, `REBALANCE_BUFFER_PERCENT`, `COMPOUND_INTERVAL_HOURS`, `POLL_INTERVAL_SECONDS`.
- `MEMECOIN_SLIPPAGE_BPS`: slippage policy value for guarded tx planning.

`config.json`:

```json
{
  "positions": [
    {
      "enabled": true,
      "tokenId": 12345,
      "poolAddress": "0x...",
      "token0Symbol": "WETH",
      "token1Symbol": "MEME",
      "feeTier": 10000,
      "strategy": "wide",
      "notes": "optional label"
    }
  ]
}
```

## State File

`state.json` is generated at runtime and intentionally ignored by git.

Schema:

```json
{
  "positions": {
    "12345": {
      "entryTick": 100,
      "entryLiquidity": "123456",
      "lastCompoundTimestamp": 1760000000000,
      "stopped": false,
      "stopReason": "optional reason",
      "stopLossPercent": 12.5
    }
  },
  "alerts": {
    "out-of-range:12345": {
      "lastSent": 1760000000000
    }
  }
}
```

If a stop-loss or basic rug guard triggers, the agent marks that position as stopped and will not re-enter automatically.

## Run

Local:

```bash
npm start
```

PM2 on Ubuntu VPS:

```bash
npm install
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 logs lp-agent
pm2 save
```

## Safety Model

- ESM only, no `require()`.
- ethers.js v6 BigInt paths for token amounts.
- RPC reads use retry and fallback.
- Every transaction path routes through gas estimation before live send.
- `wallet.getNonce("pending")` is used before live send.
- Telegram failures are logged to `logs/telegram_failed.log` and do not crash the loop.
- Basic rug guard stops a position if pool price or liquidity unexpectedly reads as zero.

## Verification

Run:

```bash
npm run check
```

This performs syntax checks and scans for forbidden production patterns such as `require()`, `console.*`, and hardcoded private keys.
