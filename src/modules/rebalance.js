import { ZeroAddress } from "ethers";
import { UINT128_MAX } from "../constants.js";
import { nftManager } from "../utils/contracts.js";
import { alignTick, isNearRangeEdge } from "../utils/math.js";
import { estimateAndMaybeSend } from "../utils/tx.js";

function plannedRange(positionData) {
  const current = Number(positionData.currentTick);
  const spacing = Math.max(1, Math.abs(Number(positionData.tickSpacing)));
  const halfWidth = Math.max(spacing * 20, Math.round(Math.abs(current) * 0.02));
  return {
    lower: alignTick(current - halfWidth, spacing),
    upper: alignTick(current + halfWidth, spacing)
  };
}

export async function checkAndRebalance({ positionData, config, wallet, telegram }) {
  const shouldRebalance = !positionData.isInRange || isNearRangeEdge(
    positionData.currentTick,
    positionData.tickLower,
    positionData.tickUpper,
    config.thresholds.rebalanceBufferPercent
  );

  if (!shouldRebalance) {
    return { action: "none" };
  }

  const manager = await nftManager(wallet ?? wallet?.provider);
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
  const range = plannedRange(positionData);

  const decreaseParams = {
    tokenId: BigInt(positionData.tokenId),
    liquidity: positionData.liquidity,
    amount0Min: 0n,
    amount1Min: 0n,
    deadline
  };
  const collectParams = {
    tokenId: BigInt(positionData.tokenId),
    recipient: wallet?.address ?? ZeroAddress,
    amount0Max: UINT128_MAX,
    amount1Max: UINT128_MAX
  };

  if (positionData.liquidity > 0n) {
    await estimateAndMaybeSend({
      contract: manager,
      method: "decreaseLiquidity",
      args: [decreaseParams],
      wallet,
      config,
      label: `rebalance decrease position ${positionData.tokenId}`
    });
  }

  await estimateAndMaybeSend({
    contract: manager,
    method: "collect",
    args: [collectParams],
    wallet,
    config,
    label: `rebalance collect position ${positionData.tokenId}`
  });

  await telegram.sendAlert(
    `Rebalanced plan posisi #${positionData.tokenId} - range baru ${range.lower} -> ${range.upper}. Mode: ${config.dryRun ? "dry-run, belum kirim tx live" : "live guarded"}.`,
    "info"
  );

  return { action: "rebalance_plan", range };
}
