import { mkdir, appendFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const LOG_DIR = join(process.cwd(), "logs");

function serializeMeta(meta) {
  if (meta === undefined) {
    return "";
  }

  return ` ${JSON.stringify(meta, (_, value) => (
    typeof value === "bigint" ? value.toString() : value
  ))}`;
}

async function writeLog(fileName, level, message, meta) {
  const filePath = join(LOG_DIR, fileName);
  await mkdir(dirname(filePath), { recursive: true });
  const line = `${new Date().toISOString()} ${level.toUpperCase()} ${message}${serializeMeta(meta)}\n`;
  await appendFile(filePath, line, "utf8");
}

export const logger = {
  info(message, meta) {
    return writeLog("combined.log", "info", message, meta);
  },
  warn(message, meta) {
    return writeLog("combined.log", "warning", message, meta);
  },
  error(message, meta) {
    return Promise.all([
      writeLog("combined.log", "error", message, meta),
      writeLog("errors.log", "error", message, meta)
    ]);
  },
  stopLoss(message, meta) {
    return writeLog("stop_loss.log", "critical", message, meta);
  },
  telegramFailed(message, meta) {
    return writeLog("telegram_failed.log", "warning", message, meta);
  }
};
