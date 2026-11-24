/**
 * Resolve launcher / splash icons for a restaurant slug.
 *
 * Order:
 * 1. Explicit paths in tenants.json (icon, iconForeground, …)
 * 2. assets/tenants/<slug>/<file>
 * 3. assets/tenants/_default/<file>  (Servora platform fallback logo/icons)
 * 4. assets/images/<file>           (legacy)
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

const FILES = {
  icon: "icon.png",
  foreground: "android-icon-foreground.png",
  background: "android-icon-background.png",
  monochrome: "android-icon-monochrome.png",
  favicon: "favicon.png",
  splash: "splash-icon.png",
  logoPng: "logo.png",
  logoJpg: "logo.jpg",
};

function toProjectRelative(absPath) {
  const rel = path.relative(ROOT, absPath).split(path.sep).join("/");
  return rel.startsWith(".") ? rel : `./${rel}`;
}

function firstExisting(candidates) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const abs = path.isAbsolute(candidate)
      ? candidate
      : path.resolve(ROOT, candidate);
    if (fs.existsSync(abs)) return toProjectRelative(abs);
  }
  return null;
}

/**
 * @param {string} slug
 * @param {Record<string, unknown>} [entry] tenants.json entry
 */
function resolveTenantIcons(slug, entry = {}) {
  const tenantDir = path.join(ROOT, "assets", "tenants", slug);
  const defaultDir = path.join(ROOT, "assets", "tenants", "_default");
  const legacyDir = path.join(ROOT, "assets", "images");

  const pick = (explicitKey, fileName) => {
    const explicit = entry[explicitKey]
      ? String(entry[explicitKey]).trim()
      : "";
    return firstExisting([
      explicit || null,
      path.join(tenantDir, fileName),
      path.join(defaultDir, fileName),
      path.join(legacyDir, fileName),
    ]);
  };

  const icon = pick("icon", FILES.icon);
  const foreground = pick("iconForeground", FILES.foreground) || icon;
  const background = pick("iconBackground", FILES.background);
  const monochrome = pick("iconMonochrome", FILES.monochrome);
  const favicon = pick("favicon", FILES.favicon) || icon;
  const splash = pick("splash", FILES.splash) || icon;
  // Prefer restaurant logo.png/jpg; else Servora _default; never legacy Foodie's assets/images/logo.jpg first
  const logo =
    firstExisting([
      entry.logo ? String(entry.logo).trim() : null,
      path.join(tenantDir, FILES.logoPng),
      path.join(tenantDir, FILES.logoJpg),
      path.join(defaultDir, FILES.logoPng),
      path.join(defaultDir, FILES.logoJpg),
      path.join(defaultDir, FILES.splash),
    ]) ||
    splash ||
    icon;

  const usedDefault =
    icon &&
    icon.includes("/tenants/_default/") &&
    !fs.existsSync(path.join(tenantDir, FILES.icon));

  return {
    icon,
    foreground,
    background,
    monochrome,
    favicon,
    splash,
    logo,
    source: usedDefault ? "platform-default" : "tenant",
    tenantDir: toProjectRelative(tenantDir),
    defaultDir: toProjectRelative(defaultDir),
  };
}

module.exports = { resolveTenantIcons, FILES, ROOT };
