import { getAddress } from "ethers";
import { ADDRESSES, UINT128_MAX } from "../constants.js";
import { erc20Contract, nftManager, poolContract } from "../utils/contracts.js";
import { formatRatio, sqrtPriceX96ToPriceParts } from "../utils/math.js";
import { withFallback } from "../utils/retry.js";

async function readTokenMeta(address, providers) {
  const primary = await erc20Contract(address, providers.primary);
  const fallback = await erc20Contract(address, providers.fallback);

  const [decimals, symbol] = await Promise.all([
    withFallback(`decimals:${address}`, () => primary.decimals(), () => fallback.decimals()),
    withFallback(`symbol:${address}`, () => primary.symbol(), () => fallback.symbol())
  ]);

  return {
    address: getAddress(address),
    decimals: Number(decimals),
    symbol
  };
}

export async function getPositionData(positionConfig, providers) {
  const primaryManager = await nftManager(providers.primary);
  const fallbackManager = await nftManager(providers.fallback);
  const tokenId = BigInt(positionConfig.tokenId);

  const position = await withFallback(
    `position:${tokenId}`,
    () => primaryManager.positions(tokenId),
    () => fallbackManager.positions(tokenId)
  );

  const [token0Meta, token1Meta] = await Promise.all([
    readTokenMeta(position.token0, providers),
    readTokenMeta(position.token1, providers)
  ]);

  const primaryPool = await poolContract(positionConfig.poolAddress, providers.primary);
  const fallbackPool = await poolContract(positionConfig.poolAddress, providers.fallback);

  const [slot0, poolLiquidity] = await Promise.all([
    withFallback(
      `pool slot0:${positionConfig.poolAddress}`,
      () => primaryPool.slot0(),
      () => fallbackPool.slot0()
    ),
    withFallback(
      `pool liquidity:${positionConfig.poolAddress}`,
      () => primaryPool.liquidity(),
      () => fallbackPool.liquidity()
    )
  ]);

  const collectParams = {
    tokenId,
    recipient: ADDRESSES.WETH,
    amount0Max: UINT128_MAX,
    amount1Max: UINT128_MAX
  };

  let simulatedFees = { amount0: 0n, amount1: 0n };
  try {
    const result = await withFallback(
      `collect static:${tokenId}`,
      () => primaryManager.collect.staticCall(collectParams),
      () => fallbackManager.collect.staticCall(collectParams)
    );
    simulatedFees = {
      amount0: BigInt(result.amount0 ?? result[0]),
      amount1: BigInt(result.amount1 ?? result[1])
    };
  } catch {
    simulatedFees = {
      amount0: BigInt(position.tokensOwed0),
      amount1: BigInt(position.tokensOwed1)
    };
  }

  const priceParts = sqrtPriceX96ToPriceParts(
    slot0.sqrtPriceX96,
    token0Meta.decimals,
    token1Meta.decimals
  );

  const currentTick = Number(slot0.tick);
  const tickLower = Number(position.tickLower);
  const tickUpper = Number(position.tickUpper);

  return {
    tokenId: Number(positionConfig.tokenId),
    poolAddress: positionConfig.poolAddress,
    token0: token0Meta,
    token1: token1Meta,
    tickSpacing: Number(position.tickSpacing),
    tickLower,
    tickUpper,
    currentTick,
    liquidity: BigInt(position.liquidity),
    poolLiquidity: BigInt(poolLiquidity),
    feeGrowthInside0: BigInt(position.feeGrowthInside0LastX128),
    feeGrowthInside1: BigInt(position.feeGrowthInside1LastX128),
    tokensOwed0: BigInt(position.tokensOwed0),
    tokensOwed1: BigInt(position.tokensOwed1),
    simulatedFees,
    sqrtPriceX96: BigInt(slot0.sqrtPriceX96),
    spotPrice: formatRatio(priceParts),
    isInRange: currentTick >= tickLower && currentTick < tickUpper,
    unsafePoolState: BigInt(slot0.sqrtPriceX96) === 0n || BigInt(poolLiquidity) === 0n,
    raw: { slot0 }
  };
}
