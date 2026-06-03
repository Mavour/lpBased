import { formatUnits, parseUnits } from "ethers";
import { BPS_DENOMINATOR, Q96 } from "../constants.js";

export function sqrtPriceX96ToPriceParts(sqrtPriceX96, token0Decimals, token1Decimals) {
  const sqrt = BigInt(sqrtPriceX96);
  const numerator = sqrt * sqrt * 10n ** BigInt(token0Decimals);
  const denominator = Q96 * Q96 * 10n ** BigInt(token1Decimals);

  return { numerator, denominator };
}

export function formatRatio({ numerator, denominator }, decimals = 8) {
  if (denominator === 0n) {
    return "0";
  }

  const scaled = numerator * 10n ** BigInt(decimals) / denominator;
  const whole = scaled / 10n ** BigInt(decimals);
  const fraction = String(scaled % 10n ** BigInt(decimals)).padStart(decimals, "0");
  return `${whole}.${fraction}`.replace(/\.?0+$/, "");
}

export function applySlippageMin(amount, slippageBps) {
  return BigInt(amount) * (BPS_DENOMINATOR - BigInt(slippageBps)) / BPS_DENOMINATOR;
}

export function parseTokenAmount(value, decimals) {
  return parseUnits(String(value), decimals);
}

export function formatTokenAmount(value, decimals) {
  return formatUnits(value, decimals);
}

export function tickRangeWidth(tickLower, tickUpper) {
  return Math.max(1, Number(tickUpper) - Number(tickLower));
}

export function isNearRangeEdge(currentTick, tickLower, tickUpper, bufferPercent) {
  const width = tickRangeWidth(tickLower, tickUpper);
  const bufferTicks = Math.max(1, Math.ceil(width * Number(bufferPercent) / 100));
  const lowerDistance = Number(currentTick) - Number(tickLower);
  const upperDistance = Number(tickUpper) - Number(currentTick);

  return lowerDistance <= bufferTicks || upperDistance <= bufferTicks;
}

export function alignTick(tick, tickSpacing) {
  const spacing = Math.max(1, Math.abs(Number(tickSpacing)));
  return Math.floor(Number(tick) / spacing) * spacing;
}
