import { parseEther } from "ethers";
import { logger } from "./logger.js";
import { parseError, withRetry } from "./retry.js";

export async function estimateAndMaybeSend({ contract, method, args, wallet, config, label }) {
  if (!wallet) {
    if (config.dryRun) {
      await logger.warn(`DRY_RUN transaction estimate skipped without wallet: ${label}`, { method });
      return { skipped: true, reason: "missing_wallet", method };
    }
    throw new Error(`Wallet is required for transaction path: ${label}`);
  }

  const connected = contract.connect(wallet);
  const gasLimit = await withRetry(`${label}:estimateGas`, () => (
    connected[method].estimateGas(...args)
  ));
  const feeData = await withRetry(`${label}:feeData`, () => wallet.provider.getFeeData());
  const gasPrice = feeData.maxFeePerGas ?? feeData.gasPrice;

  if (!gasPrice) {
    throw new Error(`Unable to resolve gas price for ${label}`);
  }

  const estimatedCostWei = gasLimit * gasPrice;
  const maxGasWei = parseEther(config.maxGasEth);

  if (estimatedCostWei > maxGasWei) {
    await logger.warn(`Skipping ${label}: gas above cap`, {
      gasLimit,
      gasPrice,
      estimatedCostWei,
      maxGasWei
    });
    return { skipped: true, reason: "gas_cap", gasLimit, estimatedCostWei };
  }

  if (config.dryRun) {
    await logger.info(`DRY_RUN transaction skipped: ${label}`, {
      method,
      gasLimit,
      estimatedCostWei
    });
    return { dryRun: true, method, gasLimit, estimatedCostWei };
  }

  try {
    const nonce = await withRetry(`${label}:nonce`, () => wallet.getNonce("pending"));
    const tx = await withRetry(`${label}:send`, () => (
      connected[method](...args, { gasLimit, nonce })
    ));
    return { hash: tx.hash, nonce, gasLimit };
  } catch (error) {
    await logger.error(`Transaction failed: ${label}`, { error: parseError(error) });
    throw error;
  }
}
