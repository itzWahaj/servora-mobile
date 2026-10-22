import type { Category, MenuItem } from "@/types";

/** Prefer item photo; fall back to its category image (same Unsplash style). */
export function resolveMenuImageUrl(
  item: MenuItem,
  categories: Category[]
): string {
  if (item.image_url) return item.image_url;
  const cat = categories.find((c) => c.id === item.category_id);
  return cat?.image_url || "";
}

export function resolveCategoryImageUrl(cat: Category): string {
  return cat.image_url || "";
}
