import { poolContract } from "../utils/contracts.js";
import { formatRatio, sqrtPriceX96ToPriceParts } from "../utils/math.js";
import { withFallback } from "../utils/retry.js";

function tickToApproxPriceParts(tick, token0Decimals, token1Decimals) {
  const price = Math.pow(1.0001, Number(tick));
  const decimalAdjustment = Math.pow(10, Number(token0Decimals) - Number(token1Decimals));
  const adjusted = price * decimalAdjustment;
  const scaled = BigInt(Math.max(0, Math.floor(adjusted * 1e8)));
  return { numerator: scaled, denominator: 100_000_000n };
}

export async function getPrice({ poolAddress, token0Decimals, token1Decimals, providers }) {
  const primaryPool = await poolContract(poolAddress, providers.primary);
  const fallbackPool = await poolContract(poolAddress, providers.fallback);

  const slot0 = await withFallback(
    `slot0:${poolAddress}`,
    () => primaryPool.slot0(),
    () => fallbackPool.slot0()
  );

  const spotParts = sqrtPriceX96ToPriceParts(
    slot0.sqrtPriceX96,
    token0Decimals,
    token1Decimals
  );

  let twapTick = Number(slot0.tick);
  try {
    const observe = await withFallback(
      `observe:${poolAddress}`,
      () => primaryPool.observe([300, 0]),
      () => fallbackPool.observe([300, 0])
    );
    const tickCumulatives = observe.tickCumulatives ?? observe[0];
    twapTick = Number((BigInt(tickCumulatives[1]) - BigInt(tickCumulatives[0])) / 300n);
  } catch {
    twapTick = Number(slot0.tick);
  }

  const twapParts = tickToApproxPriceParts(twapTick, token0Decimals, token1Decimals);

  return {
    spotPrice: formatRatio(spotParts),
    twapPrice: formatRatio(twapParts),
    currentTick: Number(slot0.tick),
    sqrtPriceX96: BigInt(slot0.sqrtPriceX96),
    twapTick
  };
}
