/**
 * Persist JWTs securely across app restarts.
 * Native: expo-secure-store (migrates legacy AsyncStorage values).
 * Web: localStorage. Memory as last resort.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const memory: Record<string, string> = {};

const SECURE_OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

async function migrateFromAsyncStorage(key: string): Promise<string | null> {
  try {
    const legacy = await AsyncStorage.getItem(key);
    if (legacy == null) return null;
    try {
      await SecureStore.setItemAsync(key, legacy, SECURE_OPTS);
      await AsyncStorage.removeItem(key);
    } catch {
      /* keep legacy if secure write fails */
    }
    return legacy;
  } catch {
    return null;
  }
}

export async function tokenGet(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }
  } catch {
    /* ignore */
  }

  if (Platform.OS !== "web") {
    try {
      const secure = await SecureStore.getItemAsync(key);
      if (secure != null) {
        memory[key] = secure;
        return secure;
      }
      const migrated = await migrateFromAsyncStorage(key);
      if (migrated != null) {
        memory[key] = migrated;
        return migrated;
      }
    } catch {
      /* fall through */
    }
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
      return;
    }
  } catch {
    /* continue */
  }

  if (Platform.OS !== "web") {
    try {
      await SecureStore.setItemAsync(key, value, SECURE_OPTS);
      try {
        await AsyncStorage.removeItem(key);
      } catch {
        /* ignore */
      }
      return;
    } catch {
      /* fall back to AsyncStorage */
    }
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
  if (Platform.OS !== "web") {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      /* ignore */
    }
  }
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
