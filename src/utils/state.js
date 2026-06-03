import { readFile, writeFile } from "node:fs/promises";

const STATE_PATH = "state.json";

export async function loadState() {
  try {
    const raw = await readFile(STATE_PATH, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return {
        positions: {},
        alerts: {}
      };
    }
    throw error;
  }
}

export async function saveState(state) {
  await writeFile(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

export function positionState(state, tokenId) {
  const key = String(tokenId);
  state.positions[key] ??= {};
  return state.positions[key];
}

export function alertState(state, key) {
  state.alerts[key] ??= {};
  return state.alerts[key];
}
