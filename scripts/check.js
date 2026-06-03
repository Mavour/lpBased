import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const JS_DIRS = ["src", "scripts"];
const forbidden = [
  { pattern: /\brequire\s*\(/, message: "CommonJS loader call is not allowed" },
  { pattern: /\bconsole\.(log|warn|error|info|debug)\s*\(/, message: "Use logger wrapper instead of console.*" },
  { pattern: /PRIVATE_KEY\s*=\s*["'][^"']+["']/, message: "Private key must not be hardcoded" }
];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await walk(path));
    } else if (entry.isFile() && path.endsWith(".js")) {
      files.push(path);
    }
  }
  return files;
}

function nodeCheck(file) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--check", file], {
      cwd: ROOT,
      stdio: "pipe"
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${file}\n${stderr}`));
      }
    });
  });
}

const files = (await Promise.all(JS_DIRS.map((dir) => walk(join(ROOT, dir))))).flat();
const failures = [];

for (const file of files) {
  const raw = await readFile(file, "utf8");
  for (const rule of forbidden) {
    if (rule.pattern.test(raw)) {
      failures.push(`${file}: ${rule.message}`);
    }
  }

  try {
    await nodeCheck(file);
  } catch (error) {
    failures.push(error.message);
  }
}

if (failures.length > 0) {
  throw new Error(`Check failed:\n${failures.join("\n")}`);
}
