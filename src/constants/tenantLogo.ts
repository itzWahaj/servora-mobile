/**
 * In-app logo for splash / headers.
 * Prefer live restaurant.logo_url from API when available; otherwise use the
 * asset baked at config time from assets/tenants/<slug>/logo.*
 */
import type { ImageSourcePropType } from "react-native";
import TENANT_LOGO from "./tenantLogo.generated";

export function getTenantLogo(
  remoteUrl?: string | null
): ImageSourcePropType {
  const url = (remoteUrl || "").trim();
  if (/^https?:\/\//i.test(url)) {
    return { uri: url };
  }
  return TENANT_LOGO as ImageSourcePropType;
}

/** Baked asset only — used when remote URL is not ready yet (e.g. splash). */
export function getBakedTenantLogo(): ImageSourcePropType {
  return TENANT_LOGO as ImageSourcePropType;
}
