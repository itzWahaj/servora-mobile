/**
 * Build / run the Android app for one restaurant.
 *
 *   npm run android:tenant -- foodies-lounge
 *   npm run android:tenant -- spice-route
 */
const { spawn } = require("child_process");
const path = require("path");
const { loadTenant, printTenant } = require("./load-tenant");

const slug = process.argv[2];
if (!slug) {
  console.error("");
  console.error("  Which restaurant?");
  console.error("  npm run android:tenant -- <slug>");
  console.error("");
  console.error("  Example: npm run android:tenant -- foodies-lounge");
  console.error("  Add restaurants in tenants.json");
  console.error("");
  process.exit(1);
}

let tenant;
try {
  tenant = loadTenant(slug);
} catch (err) {
  console.error(err.message || err);
  process.exit(1);
}

printTenant(tenant);

const env = {
  ...process.env,
  GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || "C:\\g",
  CMAKE_BUILD_PARALLEL_LEVEL: "1",
};

const expoCli = require.resolve("expo/bin/cli");
const child = spawn(
  process.execPath,
  [expoCli, "run:android", ...process.argv.slice(3)],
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
