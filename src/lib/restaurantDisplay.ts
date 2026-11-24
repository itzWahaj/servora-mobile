import type { OperatingHours, OperatingHoursDay } from "@/lib/api";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** Pull city from a free-form address (e.g. "…, Faisalabad, Pakistan, 38000"). */
export function cityFromAddress(address?: string | null): string {
  if (!address?.trim()) return "";
  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return "";

  const countryIdx = parts.findIndex((p) =>
    /^(pakistan|pk|india|uae|usa|uk|england)$/i.test(p)
  );
  if (countryIdx > 0) return parts[countryIdx - 1];

  // Skip trailing postal codes
  for (let i = parts.length - 1; i >= 0; i--) {
    if (/^\d{4,}$/.test(parts[i])) continue;
    if (i === 0 && parts.length > 1) return parts[1];
    return parts[i];
  }
  return parts[0];
}

function formatClock(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return hhmm;
  let h = Number(m[1]);
  const min = m[2];
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  if (h === 0) h = 12;
  return min === "00" ? `${h} ${ampm}` : `${h}:${min} ${ampm}`;
}

function dayHours(
  hours: OperatingHours | undefined,
  day: string
): OperatingHoursDay | null {
  if (!hours) return null;
  const entry = hours[day] ?? hours[day.toLowerCase()];
  if (!entry || typeof entry !== "object") return null;
  return entry;
}

/** Today's open–close label, or a compact weekly summary. */
export function formatOperatingHours(
  hours: OperatingHours | undefined | null
): string {
  if (!hours || typeof hours !== "object") return "";

  const today = DAY_NAMES[new Date().getDay()];
  const todayH = dayHours(hours, today);
  if (todayH && !todayH.is_closed && todayH.open && todayH.close) {
    return `${formatClock(todayH.open)} – ${formatClock(todayH.close)}`;
  }

  const opens: string[] = [];
  const closes: string[] = [];
  for (const day of DAY_NAMES) {
    const h = dayHours(hours, day);
    if (!h || h.is_closed || !h.open || !h.close) continue;
    opens.push(h.open);
    closes.push(h.close);
  }
  if (opens.length === 0) return "";

  opens.sort();
  closes.sort();
  return `${formatClock(opens[0])} – ${formatClock(closes[closes.length - 1])}`;
}

export function shortRestaurantName(name?: string | null): string {
  if (!name?.trim()) return "";
  return name.replace(/^the\s+/i, "").trim();
}
