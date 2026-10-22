// Runs the Python AI service the same way on Windows, macOS and Linux.
//   pnpm ai:setup   create apps/ai-service/.venv and install requirements
//   pnpm dev:ai     start it on http://localhost:8000 (reloads on save)
//   pnpm test:ai    run its tests
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "ai-service");
const win = process.platform === "win32";
const venvPython = join(dir, ".venv", win ? "Scripts" : "bin", win ? "python.exe" : "python");

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: dir, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

/** A Python 3.10+ on PATH: the py launcher on Windows, python3 elsewhere. */
function systemPython() {
  const candidates = win ? [["py", ["-3"]], ["python", []]] : [["python3", []], ["python", []]];
  for (const [cmd, pre] of candidates) {
    const r = spawnSync(cmd, [...pre, "-c", "import sys; print(sys.version_info >= (3, 10))"], { encoding: "utf8" });
    if (r.status === 0 && r.stdout.trim() === "True") return [cmd, pre];
  }
  return null;
}

function setup() {
  if (!existsSync(venvPython)) {
    const py = systemPython();
    if (!py) {
      console.error("Python 3.10 or newer was not found. Install Python 3.12 from https://www.python.org/downloads/ (tick 'Add to PATH'),\nor skip the AI service: the API falls back to its offline reader.");
      process.exit(1);
    }
    console.log("Creating apps/ai-service/.venv …");
    run(py[0], [...py[1], "-m", "venv", ".venv"]);
  }
  run(venvPython, ["-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-r", "requirements-dev.txt"]);
  console.log("AI service ready. Start it with: pnpm dev:ai");
}

const command = process.argv[2];
if (command === "setup") setup();
else if (command === "dev" || command === "test") {
  if (!existsSync(venvPython)) setup();
  if (command === "dev") run(venvPython, ["-m", "uvicorn", "app.main:app", "--port", "8000", "--reload"]);
  else run(venvPython, ["-m", "pytest", "-q"]);
} else {
  console.error("Usage: node scripts/ai.mjs setup|dev|test");
  process.exit(1);
}
