/**
 * Print the SHA-1 fingerprint used by the local Android debug keystore.
 * Add this value to a Google Cloud Android OAuth client (same package name)
 * to fix DEVELOPER_ERROR on local `npm run android:tenant` builds.
 *
 *   npm run google:sha1
 */
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const pkg = "com.flashiptechnologies.foodieslounge";
const debugKeystore = path.join(root, "android", "app", "debug.keystore");

function sha1FromKeytool(args) {
  const out = execFileSync("keytool", ["-list", "-v", ...args], {
    encoding: "utf8",
  });
  return (out.match(/SHA1:\s*([0-9A-Fa-f:]+)/) || [])[1] || null;
}

let source = "debug.keystore";
let sha1 = null;

const credentialsPath = path.join(root, "credentials.json");
if (fs.existsSync(credentialsPath)) {
  try {
    const credentials = JSON.parse(fs.readFileSync(credentialsPath, "utf8"));
    const ks = credentials?.android?.keystore;
    if (ks?.keystorePath) {
      const ksPath = path.resolve(root, ks.keystorePath);
      if (fs.existsSync(ksPath)) {
        sha1 = sha1FromKeytool([
          "-keystore",
          ksPath,
          "-alias",
          ks.keyAlias,
          "-storepass",
          ks.keystorePassword,
          "-keypass",
          ks.keyPassword || ks.keystorePassword,
        ]);
        source = ks.keystorePath + " (EAS / production via credentials.json)";
      }
    }
  } catch (e) {
    console.error("Could not read credentials.json:", e.message || e);
  }
}

if (!sha1) {
  if (!fs.existsSync(debugKeystore)) {
    console.error(`Missing keystore: ${debugKeystore}`);
    console.error(
      "Run a local Android build first, or: npm run google:use-production-keystore"
    );
    process.exit(1);
  }
  try {
    sha1 = sha1FromKeytool([
      "-keystore",
      debugKeystore,
      "-alias",
      "androiddebugkey",
      "-storepass",
      "android",
      "-keypass",
      "android",
    ]);
  } catch (e) {
    console.error(e.stdout || e.message || e);
    process.exit(1);
  }
}

if (!sha1) {
  console.error("Could not parse SHA-1 from keytool output.");
  process.exit(1);
}

console.log("");
console.log("  Local Google Sign-In fingerprint");
console.log("  --------------------------------");
console.log(`  Package : ${pkg}`);
console.log(`  Source  : ${source}`);
console.log(`  SHA-1   : ${sha1}`);
console.log("");
if (source.includes("credentials.json")) {
  console.log("  Local builds are using the production keystore — SHA-1 should");
  console.log("  match your Google Cloud Android OAuth client.");
} else {
  console.log("  Still on the debug keystore. To match production SHA-1 instead:");
  console.log("    npm run google:use-production-keystore");
  console.log("  Or add this debug SHA-1 to Google Cloud.");
}
console.log("");
