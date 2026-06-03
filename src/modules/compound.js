import { ZeroAddress } from "ethers";
import { UINT128_MAX } from "../constants.js";
import { nftManager } from "../utils/contracts.js";
import { formatTokenAmount } from "../utils/math.js";
import { positionState, saveState } from "../utils/state.js";
import { estimateAndMaybeSend } from "../utils/tx.js";

function hasDustThreshold(positionData) {
  return positionData.simulatedFees.amount0 > 0n || positionData.simulatedFees.amount1 > 0n;
}

export async function compoundRewards({ positionData, config, wallet, state, telegram }) {
  const posState = positionState(state, positionData.tokenId);
  const lastCompoundTimestamp = Number(posState.lastCompoundTimestamp ?? 0);
  const dueMs = config.thresholds.compoundIntervalHours * 3_600_000;

  if (Date.now() - lastCompoundTimestamp < dueMs) {
    return { action: "not_due" };
  }

  if (!hasDustThreshold(positionData)) {
    return { action: "dust" };
  }

  const manager = await nftManager(wallet ?? wallet?.provider);
  const collectParams = {
    tokenId: BigInt(positionData.tokenId),
    recipient: wallet?.address ?? ZeroAddress,
    amount0Max: UINT128_MAX,
    amount1Max: UINT128_MAX
  };

  const result = await estimateAndMaybeSend({
    contract: manager,
    method: "collect",
    args: [collectParams],
    wallet,
    config,
    label: `compound collect position ${positionData.tokenId}`
  });

  posState.lastCompoundTimestamp = Date.now();
  await saveState(state);

  await telegram.sendAlert(
    `Compounded plan #${positionData.tokenId} - fees ${formatTokenAmount(positionData.simulatedFees.amount0, positionData.token0.decimals)} ${positionData.token0.symbol} + ${formatTokenAmount(positionData.simulatedFees.amount1, positionData.token1.decimals)} ${positionData.token1.symbol}. ${config.dryRun ? "Dry-run dulu, tx tidak dikirim." : "Collect live sudah diproses."}`,
    "info"
  );

  return { action: "compound_collect", result };
}
