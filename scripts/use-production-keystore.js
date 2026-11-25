/**
 * Download the EAS Android keystore into credentials.json so local
 * `npm run android:tenant` builds share the production SHA-1 (fixes
 * Google Sign-In DEVELOPER_ERROR without adding the debug fingerprint).
 *
 * Interactive (required by eas-cli):
 *   npm run google:use-production-keystore
 *
 * Then in the menu pick:
 *   1) credentials.json: Upload/Download credentials between EAS servers and your local json
 *   2) Download credentials from EAS to credentials.json
 *
 * After that, rebuild:
 *   npm run android:tenant -- foodies-lounge
 */
const { spawn } = require("child_process");
const path = require("path");

console.log("");
console.log("  Download EAS Android keystore for local Google Sign-In");
console.log("  ------------------------------------------------------");
console.log("  In the menu, choose:");
console.log("    → credentials.json: Upload/Download credentials between EAS servers and your local json");
console.log("    → Download credentials from EAS to credentials.json");
console.log("");
console.log("  Keep any existing production SHA-1 in Google Cloud — local builds");
console.log("  will start using that same keystore.");
console.log("");

const child = spawn("eas", ["credentials", "-p", "android"], {
  stdio: "inherit",
  shell: true,
  cwd: path.resolve(__dirname, ".."),
  env: process.env,
});

child.on("exit", (code) => process.exit(code ?? 1));
