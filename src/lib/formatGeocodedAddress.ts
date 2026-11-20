import type { LocationGeocodedAddress } from "expo-location";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function uniqParts(parts: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const trimmed = (part ?? "").trim().replace(/\s+/g, " ");
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export type FormattedDeliveryAddress = {
  street: string;
  city: string;
  /** True when geocoder lacked a real street — user should confirm/edit. */
  approximate: boolean;
};

/**
 * Android Geocoder (esp. in PK) often returns empty street fields.
 * Prefer formattedAddress, then build a readable street/city without duplicates.
 */
export function formatGeocodedAddress(
  place: LocationGeocodedAddress,
  coords: { latitude: number; longitude: number }
): FormattedDeliveryAddress {
  const city =
    place.city?.trim() ||
    place.subregion?.trim() ||
    place.district?.trim() ||
    place.region?.trim() ||
    "Faisalabad";

  const cityKey = city.toLowerCase();
  const notCity = (value?: string | null) => {
    const t = value?.trim();
    if (!t) return null;
    return t.toLowerCase() === cityKey ? null : t;
  };

  if (place.formattedAddress?.trim()) {
    let street = place.formattedAddress.trim().replace(/\s+/g, " ");
    for (const drop of uniqParts([
      city,
      place.region,
      place.country,
      place.postalCode,
      place.isoCountryCode,
    ])) {
      street = street
        .replace(new RegExp(`(,\\s*)?${escapeRegExp(drop)}\\s*$`, "i"), "")
        .trim()
        .replace(/,\s*$/, "");
    }
    if (street.length >= 5) {
      return { street, city, approximate: !place.street && !place.streetNumber };
    }
    return {
      street: place.formattedAddress.trim(),
      city,
      approximate: true,
    };
  }

  const streetLine = uniqParts([
    place.streetNumber,
    place.street,
    notCity(place.name),
    notCity(place.district),
  ]).join(", ");

  if (streetLine.length >= 5) {
    return {
      street: streetLine,
      city,
      approximate: !place.street && !place.streetNumber,
    };
  }

  const area = uniqParts([
    notCity(place.district),
    notCity(place.subregion),
    notCity(place.name),
  ])[0];

  if (area) {
    return { street: `Near ${area}`, city, approximate: true };
  }

  return {
    street: `Near ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
    city,
    approximate: true,
  };
}
