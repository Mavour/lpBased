import { loadConfig } from "./config.js";
import { getPositionData } from "./modules/position.js";
import { getPrice } from "./modules/price.js";
import { checkAndRebalance } from "./modules/rebalance.js";
import { compoundRewards } from "./modules/compound.js";
import { checkStopLoss } from "./modules/stopLoss.js";
import { createTelegram } from "./modules/telegram.js";
import { logger } from "./utils/logger.js";
import { parseError } from "./utils/retry.js";
import { createProviders, createWallet, verifyBaseNetwork } from "./utils/provider.js";
import { alertState, loadState, positionState, saveState } from "./utils/state.js";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function maybeOutOfRangeAlert({ positionData, state, telegram }) {
  if (positionData.isInRange) {
    return;
  }

  const alert = alertState(state, `out-of-range:${positionData.tokenId}`);
  const lastSent = Number(alert.lastSent ?? 0);
  if (Date.now() - lastSent < 30 * 60_000) {
    return;
  }

  alert.lastSent = Date.now();
  await saveState(state);
  await telegram.sendAlert(
    `Position #${positionData.tokenId} out of range. Current tick ${positionData.currentTick}, range ${positionData.tickLower}-${positionData.tickUpper}. Cek rebalancing ya.`,
    "warning"
  );
}

async function processPosition({ positionConfig, providers, config, wallet, state, telegram }) {
  const posState = positionState(state, positionConfig.tokenId);
  if (posState.stopped) {
    await logger.info("Position skipped because state is stopped", {
      tokenId: positionConfig.tokenId,
      reason: posState.stopReason
    });
    return;
  }

  const positionData = await getPositionData(positionConfig, providers);
  const priceData = await getPrice({
    poolAddress: positionConfig.poolAddress,
    token0Decimals: positionData.token0.decimals,
    token1Decimals: positionData.token1.decimals,
    providers
  });

  await logger.info("Position snapshot", {
    tokenId: positionConfig.tokenId,
    pair: `${positionData.token0.symbol}/${positionData.token1.symbol}`,
    isInRange: positionData.isInRange,
    currentTick: positionData.currentTick,
    tickLower: positionData.tickLower,
    tickUpper: positionData.tickUpper,
    spotPrice: priceData.spotPrice,
    twapPrice: priceData.twapPrice,
    dryRun: config.dryRun
  });

  const stopLoss = await checkStopLoss({ positionData, config, wallet, state, telegram });
  if (stopLoss.action === "stop_loss" || stopLoss.action === "stopped_unsafe_pool") {
    return;
  }

  if (!positionData.isInRange) {
    await checkAndRebalance({ positionData, config, wallet, telegram });
  }

  await compoundRewards({ positionData, config, wallet, state, telegram });
  await maybeOutOfRangeAlert({ positionData, state, telegram });
}

async function main() {
  const config = await loadConfig();
  const providers = createProviders(config);
  await verifyBaseNetwork(providers);
  const wallet = createWallet(config, providers.primary);
  const telegram = createTelegram(config);
  const state = await loadState();
  const activePositions = config.positions.filter((position) => position.enabled);

  await logger.info("LP Agent started", {
    positions: activePositions.length,
    dryRun: config.dryRun,
    hasWallet: Boolean(wallet)
  });

  await telegram.sendAlert(
    `LP Agent started. Monitoring ${activePositions.length} posisi di Base/Aerodrome. Mode: ${config.dryRun ? "dry-run" : "live guarded"}.`,
    "info"
  );

  while (true) {
    for (const positionConfig of activePositions) {
      try {
        await processPosition({ positionConfig, providers, config, wallet, state, telegram });
      } catch (error) {
        await logger.error("Position loop failed; continuing", {
          tokenId: positionConfig.tokenId,
          error: parseError(error)
        });
        await telegram.sendAlert(
          `Warning: posisi #${positionConfig.tokenId} error tapi main loop lanjut. Detail ada di logs/errors.log.`,
          "warning"
        );
      }
    }

    await sleep(config.thresholds.pollIntervalSeconds * 1000);
  }
}

main().catch(async (error) => {
  await logger.error("Fatal startup error", { error: parseError(error) });
  process.exitCode = 1;
});
