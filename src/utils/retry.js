import { logger } from "./logger.js";

const RETRY_DELAYS_MS = [2_000, 4_000, 8_000];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseError(error) {
  return {
    name: error?.name,
    code: error?.code,
    shortMessage: error?.shortMessage,
    reason: error?.reason,
    message: error?.message
  };
}

export async function withRetry(label, action, options = {}) {
  const delays = options.delays ?? RETRY_DELAYS_MS;
  let lastError;

  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      return await action(attempt);
    } catch (error) {
      lastError = error;
      await logger.warn(`RPC/action failed: ${label}`, {
        attempt: attempt + 1,
        error: parseError(error)
      });

      if (attempt < delays.length) {
        await sleep(delays[attempt]);
      }
    }
  }

  throw lastError;
}

export async function withFallback(label, primaryAction, fallbackAction) {
  try {
    return await withRetry(`${label}:primary`, primaryAction);
  } catch (primaryError) {
    await logger.warn(`Switching to fallback RPC: ${label}`, { error: parseError(primaryError) });
    return withRetry(`${label}:fallback`, fallbackAction);
  }
}
