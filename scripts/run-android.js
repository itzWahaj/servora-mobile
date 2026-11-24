/**
 * Local Android builds fail on this machine when:
 * - ninja runs many clang++ jobs in parallel (OOM)
 * - Gradle uses Cursor's long sandbox cache path (>260 chars)
 *
 * Invoke Expo via node + local CLI (avoids Windows spawn EINVAL on npx.cmd).
 * Also bakes the restaurant logo_url into the APK launcher icon when a slug is set.
 */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { prepareTenantIcons } = require("./prepare-tenant-icons");

const ROOT = path.resolve(__dirname, "..");

function loadDotEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] == null) process.env[key] = val;
  }
}

loadDotEnv();

const rawArgs = process.argv.slice(2);
const skipIcons = rawArgs.includes("--skip-icons");
const expoArgs = rawArgs.filter((a) => a !== "--skip-icons");
const slug = (process.env.EXPO_PUBLIC_RESTAURANT_SLUG || "").trim();

if (!skipIcons && slug) {
  try {
    prepareTenantIcons(slug);
  } catch (err) {
    console.warn(`  Icon prepare skipped: ${err.message || err}\n`);
  }
} else if (skipIcons) {
  console.log("  Skipping logo fetch / icon bake (--skip-icons)\n");
}

const env = {
  ...process.env,
  // Always force a short Gradle home — Cursor may inject a long sandbox path.
  GRADLE_USER_HOME: "C:\\g",
  CMAKE_BUILD_PARALLEL_LEVEL: "1",
};

const expoCli = require.resolve("expo/bin/cli");
const child = spawn(
  process.execPath,
  [expoCli, "run:android", ...expoArgs],
  {
    stdio: "inherit",
    shell: false,
    env,
    cwd: ROOT,
  }
);

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
