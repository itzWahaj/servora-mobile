import * as Location from "expo-location";
import { formatGeocodedAddress } from "./formatGeocodedAddress";

export type DeviceLocationResult = {
  latitude: number;
  longitude: number;
  street: string;
  city: string;
  approximate: boolean;
};

/**
 * Request permission, read GPS, and reverse-geocode into street/city.
 */
export async function readDeviceLocation(
  fallbackCity = ""
): Promise<DeviceLocationResult> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    throw new Error("Location permission is required to fill your address.");
  }

  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  const latitude = Math.round(pos.coords.latitude * 1e6) / 1e6;
  const longitude = Math.round(pos.coords.longitude * 1e6) / 1e6;

  const places = await Location.reverseGeocodeAsync({ latitude, longitude });
  const place = places[0];
  if (place) {
    const formatted = formatGeocodedAddress(place, { latitude, longitude });
    return {
      latitude,
      longitude,
      street: formatted.street,
      city: formatted.city || fallbackCity,
      approximate: formatted.approximate,
    };
  }

  return {
    latitude,
    longitude,
    street: `Near ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
    city: fallbackCity,
    approximate: true,
  };
}
