import { existsSync } from "node:fs";
import { config as loadDotenv } from "dotenv";
import { getAddress } from "ethers";
import { readJson } from "./utils/files.js";

function requiredString(env, key) {
  const value = env[key];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required env var: ${key}`);
  }
  return value.trim();
}

function optionalString(env, key) {
  const value = env[key];
  return value && value.trim() !== "" && !value.includes("your_") ? value.trim() : null;
}

function parseBool(value, fallback) {
  if (value === undefined) {
    return fallback;
  }
  return String(value).toLowerCase() === "true";
}

function parsePositiveNumber(env, key, fallback) {
  const value = env[key] === undefined ? fallback : Number(env[key]);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Invalid positive number for ${key}`);
  }
  return value;
}

function validatePosition(position, index) {
  if (!Number.isSafeInteger(Number(position.tokenId))) {
    throw new Error(`config.positions[${index}].tokenId must be an integer`);
  }
  getAddress(position.poolAddress);
  if (!position.token0Symbol || !position.token1Symbol) {
    throw new Error(`config.positions[${index}] requires token symbols`);
  }
  return {
    enabled: position.enabled !== false,
    tokenId: Number(position.tokenId),
    poolAddress: getAddress(position.poolAddress),
    token0Symbol: String(position.token0Symbol),
    token1Symbol: String(position.token1Symbol),
    feeTier: Number(position.feeTier ?? 10000),
    strategy: String(position.strategy ?? "wide"),
    notes: position.notes ? String(position.notes) : ""
  };
}

export async function loadConfig() {
  if (existsSync(".env")) {
    loadDotenv();
  }

  const dryRun = parseBool(process.env.DRY_RUN, true);
  const privateKey = optionalString(process.env, "PRIVATE_KEY");

  if (!dryRun && !privateKey) {
    throw new Error("PRIVATE_KEY is required when DRY_RUN=false");
  }

  const rawConfig = await readJson("config.json");
  const positions = Array.isArray(rawConfig.positions)
    ? rawConfig.positions.map(validatePosition)
    : [];

  return {
    dryRun,
    privateKey,
    rpc: {
      primary: requiredString(process.env, "BASE_RPC_URL"),
      fallback: requiredString(process.env, "BASE_RPC_FALLBACK")
    },
    telegram: {
      botToken: optionalString(process.env, "TELEGRAM_BOT_TOKEN"),
      chatId: optionalString(process.env, "TELEGRAM_CHAT_ID")
    },
    thresholds: {
      ilStopLossPercent: parsePositiveNumber(process.env, "IL_STOP_LOSS_PERCENT", 10),
      rebalanceBufferPercent: parsePositiveNumber(process.env, "REBALANCE_BUFFER_PERCENT", 5),
      compoundIntervalHours: parsePositiveNumber(process.env, "COMPOUND_INTERVAL_HOURS", 6),
      pollIntervalSeconds: parsePositiveNumber(process.env, "POLL_INTERVAL_SECONDS", 60),
      dustUsdThreshold: parsePositiveNumber(process.env, "DUST_USD_THRESHOLD", 1),
      memecoinSlippageBps: parsePositiveNumber(process.env, "MEMECOIN_SLIPPAGE_BPS", 200)
    },
    maxGasEth: String(process.env.MAX_GAS_ETH ?? "0.005"),
    positions
  };
}
