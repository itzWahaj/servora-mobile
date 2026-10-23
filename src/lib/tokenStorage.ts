/**
 * Lightweight token storage — localStorage on web, in-memory on native.
 * Avoids an extra native dependency for JWT session persistence.
 */

import { Platform } from "react-native";

const memory: Record<string, string> = {};

export async function tokenGet(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }
  } catch {
    /* ignore */
  }
  return memory[key] ?? null;
}

export async function tokenSet(key: string, value: string): Promise<void> {
  memory[key] = value;
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
  } catch {
    /* memory fallback */
  }
}

export async function tokenDelete(key: string): Promise<void> {
  delete memory[key];
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
}
