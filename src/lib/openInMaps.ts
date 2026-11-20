import { Linking, Platform } from "react-native";

type MapsTarget = {
  latitude?: number | null;
  longitude?: number | null;
  label?: string;
  addressLine?: string;
};

function hasCoords(
  lat?: number | null,
  lng?: number | null
): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
  );
}

/** Open Google / Apple Maps at coords (preferred) or address text. */
export async function openInMaps(target: MapsTarget): Promise<boolean> {
  const { latitude, longitude, label, addressLine } = target;

  if (hasCoords(latitude, longitude)) {
    const name = encodeURIComponent(label || "Delivery");
    const url =
      Platform.OS === "ios"
        ? `http://maps.apple.com/?ll=${latitude},${longitude}&q=${name}`
        : Platform.OS === "android"
          ? `geo:${latitude},${longitude}?q=${latitude},${longitude}(${name})`
          : `https://www.google.com/maps?q=${latitude},${longitude}`;
    const can = await Linking.canOpenURL(url);
    if (can) {
      await Linking.openURL(url);
      return true;
    }
    await Linking.openURL(
      `https://www.google.com/maps?q=${latitude},${longitude}`
    );
    return true;
  }

  const query = (addressLine || "").trim();
  if (!query) return false;
  await Linking.openURL(
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
  );
  return true;
}

export function mapsQueryFromAddress(parts: {
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
}): string {
  return [parts.address_line_1, parts.address_line_2, parts.city]
    .map((p) => (p || "").trim())
    .filter(Boolean)
    .join(", ");
}
