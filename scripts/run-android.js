/**
 * Local Android builds fail on this machine when:
 * - ninja runs many clang++ jobs in parallel (OOM)
 * - Gradle uses Cursor's long sandbox cache path (>260 chars)
 *
 * Invoke Expo via node + local CLI (avoids Windows spawn EINVAL on npx.cmd).
 */
const { spawn } = require("child_process");
const path = require("path");

const env = {
  ...process.env,
  // Always force a short Gradle home — Cursor may inject a long sandbox path.
  GRADLE_USER_HOME: "C:\\g",
  CMAKE_BUILD_PARALLEL_LEVEL: "1",
};

const expoCli = require.resolve("expo/bin/cli");
const child = spawn(
  process.execPath,
  [expoCli, "run:android", ...process.argv.slice(2)],
  {
    stdio: "inherit",
    shell: false,
    env,
    cwd: path.resolve(__dirname, ".."),
  }
);

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
