# How to build an APK for a restaurant (simple)

Think of it like this:

1. **One shared app codebase**
2. **One small config per restaurant** in `tenants.json`
3. **One command** to build that restaurant’s APK

The APK is locked to that restaurant forever (it always talks to that restaurant’s menu/orders).

---

## Step 1 — Add the restaurant

Open [`tenants.json`](../tenants.json) and add a block. Use the same **id** and **slug** as in Servora (Platform → restaurant detail).

```json
{
  "foodies-lounge": {
    "id": 1,
    "name": "The Foodie's Lounge",
    "package": "com.flashiptechnologies.foodieslounge",
    "scheme": "foodieslounge"
  },
  "spice-route": {
    "id": 2,
    "name": "Spice Route",
    "package": "com.servora.spiceroute",
    "scheme": "spiceroute"
  }
}
```

| Field | What it is |
|---|---|
| key (`spice-route`) | Restaurant **slug** (must match Servora) |
| `id` | Restaurant **ID** number from Servora |
| `name` | App title on the phone |
| `package` | Unique Android id (must be different per restaurant) |
| `scheme` | Deep-link scheme (optional) |

### App icon + restaurant logo

Upload the restaurant logo in **Servora** (Platform → restaurant → logo, or restaurant **Settings → Restaurant logo**). That URL is used:

- In the ops dashboard sidebar
- Inside the guest app (login / home / splash) as soon as the API returns `logo_url`
- As the **Android home-screen icon** — automatically fetched and baked when you run `android:tenant` / `android`

```bash
# One command: fetch logo_url → bake launcher icons → build APK
npm run android:tenant -- foodies-lounge

# Icons only (no build)
npm run icons:prepare -- foodies-lounge

# Skip icon refresh on a fast rebuild
npm run android:tenant -- foodies-lounge --skip-icons
```

| Situation | What the phone shows |
|---|---|
| Logo uploaded in Servora + APK rebuilt | Restaurant logo as launcher + in-app |
| Logo uploaded, APK not rebuilt yet | In-app uses live `logo_url`; launcher still old/baked |
| No logo / missing assets | Servora default from `assets/tenants/_default/` |

Minimum for a custom launcher: a `logo_url` on the restaurant (or a local `assets/tenants/<slug>/logo.jpg`).

List what’s configured:

```bash
npm run tenants
```

---

## Step 2 — Build that restaurant’s APK

### Local (device / emulator)

```bash
npm run android:tenant -- foodies-lounge
```

or

```bash
npm run android:tenant -- spice-route
```

### Cloud APK (EAS) — same tenant bake-ins

```bash
npm run eas:tenant -- foodies-lounge
```

That command:

1. Loads `tenants.json` for that slug (`id`, name, package, scheme)
2. Fetches `logo_url` and bakes the launcher icon
3. Writes those `EXPO_PUBLIC_*` values into the EAS `tenant` profile
4. Runs `eas build -p android --profile tenant` (APK)

Useful flags:

```bash
npm run eas:tenant -- foodies-lounge --skip-icons
npm run eas:tenant -- foodies-lounge --profile preview
npm run eas:tenant -- foodies-lounge --local
```

Do **not** run bare `eas build -p android --profile production` for a guest APK — it won’t lock the restaurant. Always use `eas:tenant` with a slug.

---

## Step 3 — Publish the download

1. Find the APK from the Android build output (or EAS artifact).
2. In Servora: **Platform → that restaurant → Android guest APK**
3. Upload the file (or paste a Play Store / CDN URL) and save.

The guest website `/{slug}` then shows the **App** download for that restaurant only.

---

## Updating an existing restaurant

1. Change code / bump version as usual.
2. Run the **same** command again for that slug:
   ```bash
   npm run android:tenant -- foodies-lounge
   ```
3. Upload the new APK in Platform (update version string too).

No need to touch other restaurants’ configs.

---

## Do not

- Don’t ship one APK with a restaurant picker.
- Don’t reuse the same `package` for two restaurants (Android won’t allow side-by-side installs cleanly, and stores treat them as one app).
