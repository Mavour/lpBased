import { logger } from "../utils/logger.js";

const PREFIX = {
  info: "INFO",
  warning: "WARNING",
  critical: "CRITICAL"
};

let queue = Promise.resolve();

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createTelegram(config) {
  async function sendAlert(message, level = "info") {
    if (!config.telegram.botToken || !config.telegram.chatId) {
      await logger.warn("Telegram not configured; alert skipped", { level, message });
      return { skipped: true };
    }

    queue = queue.then(async () => {
      await delay(500);
      const text = `[${PREFIX[level] ?? PREFIX.info}] ${message}`;
      const url = `https://api.telegram.org/bot${config.telegram.botToken}/sendMessage`;

      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            chat_id: config.telegram.chatId,
            text,
            disable_web_page_preview: true
          })
        });

        if (!response.ok) {
          throw new Error(`Telegram HTTP ${response.status}: ${await response.text()}`);
        }

        return { ok: true };
      } catch (error) {
        await logger.telegramFailed("Telegram alert failed", {
          level,
          message,
          error: {
            name: error?.name,
            message: error?.message
          }
        });
        return { failed: true };
      }
    });

    return queue;
  }

  return { sendAlert };
}
