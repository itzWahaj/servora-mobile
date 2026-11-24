/**
 * Persist JWTs across app restarts.
 * AsyncStorage on native; localStorage on web; memory as last resort.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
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
  try {
    const value = await AsyncStorage.getItem(key);
    if (value != null) {
      memory[key] = value;
      return value;
    }
  } catch {
    /* memory fallback */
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
    /* continue to AsyncStorage */
  }
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    /* memory already set */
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
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
