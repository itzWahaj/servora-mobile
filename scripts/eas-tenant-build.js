/**
 * Cloud APK build for one restaurant (same bake-ins as android:tenant).
 *
 *   npm run eas:tenant -- foodies-lounge
 *   npm run eas:tenant -- foodies-lounge --skip-icons
 *   npm run eas:tenant -- foodies-lounge --profile preview
 *   npm run eas:tenant -- foodies-lounge --local
 *
 * Steps:
 * 1) Load tenants.json → EXPO_PUBLIC_* bake-ins
 * 2) Fetch logo_url + bake launcher icons (unless --skip-icons)
 * 3) Write those env vars into eas.json "tenant" profile (EAS cloud needs them)
 * 4) eas build -p android --profile tenant
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { loadTenant, printTenant } = require("./load-tenant");
const { prepareTenantIcons } = require("./prepare-tenant-icons");

const ROOT = path.resolve(__dirname, "..");
const EAS_JSON = path.join(ROOT, "eas.json");

const PUBLIC_ENV_KEYS = [
  "EXPO_PUBLIC_MENU_API_URL",
  "EXPO_PUBLIC_RESTAURANT_ID",
  "EXPO_PUBLIC_RESTAURANT_SLUG",
  "EXPO_PUBLIC_RESTAURANT_NAME",
  "EXPO_PUBLIC_ANDROID_PACKAGE",
  "EXPO_PUBLIC_APP_SCHEME",
  "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID",
  "EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID",
];

function parseArgs(argv) {
  const skipIcons = argv.includes("--skip-icons");
  const local = argv.includes("--local");
  const nonInteractive = argv.includes("--non-interactive");
  const profileIdx = argv.indexOf("--profile");
  let baseProfile = "production";
  if (profileIdx >= 0 && argv[profileIdx + 1]) {
    baseProfile = argv[profileIdx + 1];
  }
  const passthrough = argv.filter(
    (a, i) =>
      a !== "--skip-icons" &&
      a !== "--local" &&
      a !== "--non-interactive" &&
      a !== "--profile" &&
      !(profileIdx >= 0 && i === profileIdx + 1)
  );
  const slug = passthrough[0];
  const easExtra = passthrough.slice(1);
  return { slug, skipIcons, local, nonInteractive, baseProfile, easExtra };
}

function collectTenantEnv() {
  const env = {};
  for (const key of PUBLIC_ENV_KEYS) {
    const val = process.env[key];
    if (val != null && String(val).trim() !== "") {
      env[key] = String(val).trim();
    }
  }
  return env;
}

function writeTenantProfile(baseProfile, tenantEnv) {
  if (!fs.existsSync(EAS_JSON)) {
    throw new Error("Missing eas.json — create it first.");
  }
  const eas = JSON.parse(fs.readFileSync(EAS_JSON, "utf8"));
  if (!eas.build || typeof eas.build !== "object") {
    eas.build = {};
  }

  const parent =
    baseProfile === "tenant" || !eas.build[baseProfile]
      ? "production"
      : baseProfile;

  eas.build.tenant = {
    extends: parent,
    android: {
      buildType: "apk",
    },
    env: tenantEnv,
  };

  fs.writeFileSync(EAS_JSON, `${JSON.stringify(eas, null, 2)}\n`, "utf8");
  return eas.build.tenant;
}

function runEasBuild({ local, nonInteractive, easExtra }) {
  const args = ["eas-cli", "build", "-p", "android", "--profile", "tenant"];
  if (local) args.push("--local");
  if (nonInteractive) args.push("--non-interactive");
  args.push(...easExtra);

  console.log(`\n  Running: npx ${args.join(" ")}\n`);

  const result = spawnSync("npx", args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  return result.status ?? 1;
}

function main() {
  const { slug, skipIcons, local, nonInteractive, baseProfile, easExtra } =
    parseArgs(process.argv.slice(2));

  if (!slug) {
    console.error("");
    console.error("  Which restaurant?");
    console.error("  npm run eas:tenant -- <slug>");
    console.error("");
    console.error("  Example: npm run eas:tenant -- foodies-lounge");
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

  if (!skipIcons) {
    try {
      prepareTenantIcons(slug);
      tenant = loadTenant(slug);
      printTenant(tenant);
    } catch (err) {
      console.error(err.message || err);
      process.exit(1);
    }
  } else {
    console.log("  Skipping logo fetch / icon bake (--skip-icons)\n");
  }

  // Ensure app.config.js / generated logo module resolve for this slug
  process.env.EXPO_PUBLIC_RESTAURANT_SLUG = slug;
  try {
    // Evaluate config so tenantLogo.generated.ts points at this tenant’s logo
    require(path.join(ROOT, "app.config.js"))();
  } catch (err) {
    console.warn("  Warning: could not refresh app.config.js logo module:", err.message || err);
  }

  const tenantEnv = collectTenantEnv();
  if (!tenantEnv.EXPO_PUBLIC_RESTAURANT_SLUG) {
    console.error("Tenant env missing after loadTenant — aborting.");
    process.exit(1);
  }

  console.log("  EAS bake-ins:");
  for (const [k, v] of Object.entries(tenantEnv)) {
    const shown =
      k.includes("CLIENT_ID") && v.length > 12
        ? `${v.slice(0, 8)}…${v.slice(-6)}`
        : v;
    console.log(`    ${k}=${shown}`);
  }

  writeTenantProfile(baseProfile, tenantEnv);
  console.log(
    `\n  Wrote eas.json profile "tenant" (extends ${baseProfile}, APK)\n`
  );

  const code = runEasBuild({ local, nonInteractive, easExtra });
  process.exit(code);
}

main();
