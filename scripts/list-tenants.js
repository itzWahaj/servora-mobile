const fs = require("fs");
const { listSlugs, TENANTS_PATH } = require("./load-tenant");
const { resolveTenantIcons } = require("./resolve-tenant-icons");

const tenants = JSON.parse(fs.readFileSync(TENANTS_PATH, "utf8"));
const slugs = listSlugs(tenants);

console.log("");
console.log("  Restaurants in tenants.json");
console.log("  ───────────────────────────");
if (!slugs.length) {
  console.log("  (none yet — add an entry to tenants.json)");
} else {
  for (const slug of slugs) {
    const t = tenants[slug];
    const icons = resolveTenantIcons(slug, t);
    console.log(`  • ${slug}`);
    console.log(`      id=${t.id}  name="${t.name}"`);
    console.log(`      package=${t.package}`);
    console.log(
      `      icon=${icons.source === "platform-default" ? "platform default" : "custom"}  (${icons.icon})`
    );
  }
}
console.log("");
console.log("  Icons: put files in assets/tenants/<slug>/");
console.log("  Missing icon → assets/tenants/_default/ (platform)");
console.log("  Build one:  npm run android:tenant -- <slug>");
console.log("");
