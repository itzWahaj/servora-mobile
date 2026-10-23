import { tokenDelete, tokenGet, tokenSet } from "./tokenStorage";

export async function persistGetJson<T>(key: string): Promise<T | null> {
  const raw = await tokenGet(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function persistSetJson(key: string, value: unknown): Promise<void> {
  await tokenSet(key, JSON.stringify(value));
}

export async function persistRemove(key: string): Promise<void> {
  await tokenDelete(key);
}
