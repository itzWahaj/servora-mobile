/**
 * Load a restaurant from tenants.json into process.env (EXPO_PUBLIC_*).
 *
 * Usage:
 *   node scripts/load-tenant.js foodies-lounge
 *   npm run android:tenant -- foodies-lounge
 */
const fs = require("fs");
const path = require("path");
const { resolveTenantIcons } = require("./resolve-tenant-icons");

const ROOT = path.resolve(__dirname, "..");
const TENANTS_PATH = path.join(ROOT, "tenants.json");

function loadDotEnvFallback() {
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

function listSlugs(tenants) {
  return Object.keys(tenants).filter((k) => !k.startsWith("_"));
}

function loadTenant(slug) {
  if (!fs.existsSync(TENANTS_PATH)) {
    throw new Error(`Missing ${TENANTS_PATH}`);
  }
  const tenants = JSON.parse(fs.readFileSync(TENANTS_PATH, "utf8"));
  const entry = tenants[slug];
  if (!entry || typeof entry !== "object") {
    const known = listSlugs(tenants).join(", ") || "(none)";
    throw new Error(
      `Unknown restaurant "${slug}". Add it to tenants.json.\nKnown: ${known}`
    );
  }

  const id = Number(entry.id);
  if (!Number.isFinite(id) || id < 1) {
    throw new Error(`tenants.json → ${slug}.id must be a positive number`);
  }

  const name = String(entry.name || slug).trim();
  const pkg = String(
    entry.package || `com.servora.${slug.replace(/[^a-z0-9]/gi, "")}`
  ).trim();
  const scheme = String(
    entry.scheme || slug.replace(/[^a-z0-9]/gi, "")
  ).trim();

  loadDotEnvFallback();

  process.env.EXPO_PUBLIC_RESTAURANT_ID = String(id);
  process.env.EXPO_PUBLIC_RESTAURANT_SLUG = slug;
  process.env.EXPO_PUBLIC_RESTAURANT_NAME = name;
  process.env.EXPO_PUBLIC_ANDROID_PACKAGE = pkg;
  process.env.EXPO_PUBLIC_APP_SCHEME = scheme;

  const icons = resolveTenantIcons(slug, entry);
  return {
    slug,
    id,
    name,
    package: pkg,
    scheme,
    icon: icons.icon,
    iconSource: icons.source,
  };
}

function printTenant(t) {
  console.log("");
  console.log("  Restaurant APK");
  console.log("  ──────────────");
  console.log(`  Slug:    ${t.slug}`);
  console.log(`  ID:      ${t.id}`);
  console.log(`  Name:    ${t.name}`);
  console.log(`  Package: ${t.package}`);
  console.log(
    `  Icon:    ${t.icon || "(missing)"} (${t.iconSource || "unknown"})`
  );
  console.log("");
}

module.exports = { loadTenant, listSlugs, printTenant, TENANTS_PATH };

if (require.main === module) {
  const slug = process.argv[2];
  if (!slug) {
    const tenants = JSON.parse(fs.readFileSync(TENANTS_PATH, "utf8"));
    console.log("Usage: node scripts/load-tenant.js <slug>");
    console.log("Known restaurants:", listSlugs(tenants).join(", ") || "(none)");
    process.exit(1);
  }
  try {
    printTenant(loadTenant(slug));
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}
