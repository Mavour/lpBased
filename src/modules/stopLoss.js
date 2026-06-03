import { ZeroAddress } from "ethers";
import { UINT128_MAX } from "../constants.js";
import { nftManager } from "../utils/contracts.js";
import { logger } from "../utils/logger.js";
import { positionState, saveState } from "../utils/state.js";
import { estimateAndMaybeSend } from "../utils/tx.js";

function estimateIlPercent(positionData, posState) {
  const entryTick = Number(posState.entryTick ?? positionData.currentTick);
  const currentTick = Number(positionData.currentTick);
  if (entryTick === 0) {
    return 0;
  }

  return Math.abs(currentTick - entryTick) / Math.max(1, Math.abs(entryTick)) * 100;
}

export async function checkStopLoss({ positionData, config, wallet, state, telegram }) {
  const posState = positionState(state, positionData.tokenId);
  posState.entryTick ??= positionData.currentTick;
  posState.entryLiquidity ??= positionData.liquidity.toString();

  if (positionData.unsafePoolState) {
    posState.stopped = true;
    posState.stopReason = "unsafe_pool_state";
    await saveState(state);
    await telegram.sendAlert(
      `STOP LOSS / RUG GUARD #${positionData.tokenId}: pool ${positionData.token0.symbol}/${positionData.token1.symbol} zero price/liquidity. Posisi ditandai stopped, jangan re-enter.`,
      "critical"
    );
    await logger.stopLoss("Unsafe pool state stop", { tokenId: positionData.tokenId });
    return { action: "stopped_unsafe_pool" };
  }

  const ilPercent = estimateIlPercent(positionData, posState);
  if (ilPercent < config.thresholds.ilStopLossPercent) {
    await saveState(state);
    return { action: "none", ilPercent };
  }

  const manager = await nftManager(wallet ?? wallet?.provider);
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);

  if (positionData.liquidity > 0n) {
    await estimateAndMaybeSend({
      contract: manager,
      method: "decreaseLiquidity",
      args: [{
        tokenId: BigInt(positionData.tokenId),
        liquidity: positionData.liquidity,
        amount0Min: 0n,
        amount1Min: 0n,
        deadline
      }],
      wallet,
      config,
      label: `stop-loss decrease position ${positionData.tokenId}`
    });
  }

  await estimateAndMaybeSend({
    contract: manager,
    method: "collect",
    args: [{
      tokenId: BigInt(positionData.tokenId),
      recipient: wallet?.address ?? ZeroAddress,
      amount0Max: UINT128_MAX,
      amount1Max: UINT128_MAX
    }],
    wallet,
    config,
    label: `stop-loss collect position ${positionData.tokenId}`
  });

  posState.stopped = true;
  posState.stopReason = "il_stop_loss";
  posState.stopLossPercent = ilPercent;
  await saveState(state);

  await telegram.sendAlert(
    `STOP LOSS TRIGGERED\nPosition: #${positionData.tokenId}\nPool: ${positionData.token0.symbol}/${positionData.token1.symbol}\nIL estimate: ${ilPercent.toFixed(2)}%\nAction: full withdrawal plan executed${config.dryRun ? " sebagai dry-run" : ""}.`,
    "critical"
  );
  await logger.stopLoss("Stop loss triggered", { tokenId: positionData.tokenId, ilPercent });

  return { action: "stop_loss", ilPercent };
}
