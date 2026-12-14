/**
 * Download restaurant.logo_url into assets/tenants/<slug>/logo.<ext>
 * so bake-tenant-icons / APK builds pick up the live branding.
 *
 * Usage:
 *   node scripts/fetch-tenant-logo.js foodies-lounge
 *   node scripts/fetch-tenant-logo.js foodies-lounge --api https://api.example.com
 *
 * Requires the public restaurant endpoint:
 *   GET {api}/api/restaurant/{slug}/
 */
const fs = require("fs");
const path = require("path");
const https = require("https");
const http = require("http");

const slug = process.argv[2];
const apiFlag = process.argv.indexOf("--api");
const apiBase = (
  (apiFlag >= 0 ? process.argv[apiFlag + 1] : null) ||
  process.env.EXPO_PUBLIC_MENU_API_URL ||
  ""
).replace(/\/$/, "");

if (!slug) {
  console.error("Usage: node scripts/fetch-tenant-logo.js <slug> [--api URL]");
  process.exit(1);
}
if (!apiBase) {
  console.error(
    "Set EXPO_PUBLIC_MENU_API_URL or pass --api https://api.your-domain.com"
  );
  process.exit(1);
}

const outDir = path.join(__dirname, "..", "assets", "tenants", slug);
fs.mkdirSync(outDir, { recursive: true });

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    lib
      .get(url, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetchJson(res.headers.location).then(resolve, reject);
          return;
        }
        let data = "";
        res.on("data", (c) => (data += c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(data));
          } catch (e) {
            reject(e);
          }
        });
      })
      .on("error", reject);
  });
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https") ? https : http;
    const file = fs.createWriteStream(dest);
    lib
      .get(url, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          file.close();
          download(res.headers.location, dest).then(resolve, reject);
          return;
        }
        res.pipe(file);
        file.on("finish", () => file.close(() => resolve(dest)));
      })
      .on("error", (err) => {
        fs.unlink(dest, () => reject(err));
      });
  });
}

(async () => {
  const url = `${apiBase}/api/restaurant/${slug}/`;
  console.log("Fetching", url);
  const restaurant = await fetchJson(url);
  const logoUrl = (restaurant.logo_url || "").trim();
  if (!logoUrl) {
    console.error("No logo_url on restaurant — upload a logo in admin/platform first.");
    process.exit(2);
  }
  const extMatch = logoUrl.split("?")[0].match(/\.(jpe?g|png|webp|gif)$/i);
  const ext = (extMatch ? extMatch[1] : "jpg").toLowerCase().replace("jpeg", "jpg");
  const dest = path.join(outDir, `logo.${ext === "jpg" ? "jpg" : ext}`);
  console.log("Downloading", logoUrl, "→", dest);
  await download(logoUrl, dest);
  console.log("Done. Run bake-tenant-icons.py / sync-android-icons.py before building the APK.");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
