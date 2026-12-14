/**
 * Pull restaurant.logo_url from the API and bake Android launcher icons.
 *
 *   node scripts/prepare-tenant-icons.js foodies-lounge
 *   node scripts/prepare-tenant-icons.js foodies-lounge --api https://api.your-domain.com
 *
 * Soft-fails if the API has no logo and local icons already exist.
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: "inherit",
    shell: false,
    env: process.env,
    ...opts,
  });
  return result.status ?? 1;
}

function pythonCmd() {
  for (const candidate of ["python", "py"]) {
    const probe = spawnSync(candidate, ["--version"], {
      cwd: ROOT,
      stdio: "ignore",
      shell: false,
    });
    if ((probe.status ?? 1) === 0) return candidate;
  }
  return "python";
}

function hasLocalLogoOrIcon(slug) {
  const dir = path.join(ROOT, "assets", "tenants", slug);
  if (!fs.existsSync(dir)) return false;
  return [
    "logo.png",
    "logo.jpg",
    "logo.jpeg",
    "logo.webp",
    "icon.png",
  ].some((name) => fs.existsSync(path.join(dir, name)));
}

function prepareTenantIcons(slug, { api } = {}) {
  if (!slug) {
    throw new Error("prepare-tenant-icons: slug is required");
  }

  console.log(`\n  Preparing launcher icons for "${slug}"…\n`);

  const fetchArgs = [path.join(__dirname, "fetch-tenant-logo.js"), slug];
  if (api) fetchArgs.push("--api", api);
  const fetchStatus = run(process.execPath, fetchArgs);

  if (fetchStatus !== 0) {
    if (hasLocalLogoOrIcon(slug)) {
      console.warn(
        `  Warning: could not fetch logo_url (exit ${fetchStatus}); using existing local assets.`
      );
    } else {
      throw new Error(
        `No logo_url from API and no local assets for "${slug}". Upload a logo in Servora Settings, then retry.`
      );
    }
  }

  const py = pythonCmd();
  const bakeStatus = run(py, [
    path.join(__dirname, "bake-tenant-icons.py"),
    slug,
  ]);
  if (bakeStatus !== 0) {
    throw new Error(
      `bake-tenant-icons failed (exit ${bakeStatus}). Is Pillow installed? (pip install pillow)`
    );
  }

  const androidRes = path.join(ROOT, "android", "app", "src", "main", "res");
  if (fs.existsSync(androidRes)) {
    const syncStatus = run(py, [
      path.join(__dirname, "sync-android-icons.py"),
      slug,
    ]);
    if (syncStatus !== 0) {
      console.warn(
        `  Warning: sync-android-icons failed (exit ${syncStatus}); Expo prebuild may still pick up assets.`
      );
    }
  } else {
    console.log(
      "  No android/ folder yet — Expo will generate mipmaps from assets on first build."
    );
  }

  console.log(`  Icons ready for "${slug}".\n`);
}

module.exports = { prepareTenantIcons };

if (require.main === module) {
  const args = process.argv.slice(2);
  const skipIdx = args.indexOf("--skip-icons");
  if (skipIdx >= 0) args.splice(skipIdx, 1);
  const apiIdx = args.indexOf("--api");
  let api;
  if (apiIdx >= 0) {
    api = args[apiIdx + 1];
    args.splice(apiIdx, 2);
  }
  const slug = args[0];
  if (!slug) {
    console.error("Usage: node scripts/prepare-tenant-icons.js <slug> [--api URL]");
    process.exit(1);
  }
  try {
    prepareTenantIcons(slug, { api });
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}
