import Constants from "expo-constants";
import { Platform } from "react-native";
import {
  GoogleSignin,
  isSuccessResponse,
  statusCodes,
} from "@react-native-google-signin/google-signin";

type Extra = {
  googleWebClientId?: string;
  googleAndroidClientId?: string;
};

function googleClientIds() {
  const extra = (Constants.expoConfig?.extra ?? {}) as Extra;
  const webClientId =
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
    extra.googleWebClientId ||
    "";
  const androidClientId =
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ||
    extra.googleAndroidClientId ||
    "";
  return {
    webClientId: webClientId.trim(),
    androidClientId: androidClientId.trim(),
  };
}

let configured = false;

/**
 * Native Google Sign-In (Play Services account picker).
 * Avoids browser OAuth redirects that Google rejects for custom app schemes.
 */
export function isGoogleSignInConfigured(): boolean {
  const { webClientId, androidClientId } = googleClientIds();
  // webClientId is required so Android returns an idToken for our backend.
  if (!webClientId) return false;
  if (Platform.OS === "android" && !androidClientId) return false;
  return true;
}

function ensureConfigured(): void {
  if (configured) return;
  const { webClientId } = googleClientIds();
  if (!webClientId) {
    throw new Error(
      "Google Sign-In is not configured. Add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID."
    );
  }
  GoogleSignin.configure({
    webClientId,
    offlineAccess: false,
  });
  configured = true;
}

export class GoogleSignInCancelledError extends Error {
  constructor() {
    super("Google sign-in was cancelled.");
    this.name = "GoogleSignInCancelledError";
  }
}

/** Clear the native Google session so the next login shows the account picker. */
export async function signOutGoogle(): Promise<void> {
  if (!isGoogleSignInConfigured()) return;
  try {
    ensureConfigured();
    await GoogleSignin.signOut();
  } catch {
    /* already signed out / Play Services unavailable */
  }
}

/**
 * Opens the native Google account picker and returns an ID token
 * for POST /api/auth/google/.
 */
export async function signInWithGoogleIdToken(): Promise<string> {
  ensureConfigured();

  if (Platform.OS === "android") {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }

  try {
    const response = await GoogleSignin.signIn();
    if (isSuccessResponse(response)) {
      const idToken = response.data.idToken;
      if (!idToken) {
        throw new Error(
          "Google did not return an ID token. Check that the Web client ID is set."
        );
      }
      return idToken;
    }
    throw new GoogleSignInCancelledError();
  } catch (e: unknown) {
    if (e instanceof GoogleSignInCancelledError) throw e;
    const err = e as { code?: string | number; message?: string };
    if (err?.code === statusCodes.SIGN_IN_CANCELLED) {
      throw new GoogleSignInCancelledError();
    }
    if (err?.code === statusCodes.IN_PROGRESS) {
      throw new Error("Google sign-in is already in progress.");
    }
    if (err?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error("Google Play Services is required for Google Sign-In.");
    }
    const raw = String(err?.message || e || "");
    // Code 10 / DEVELOPER_ERROR = package name + SHA-1 mismatch in Google Cloud.
    if (
      raw.includes("DEVELOPER_ERROR") ||
      err?.code === 10 ||
      err?.code === "10"
    ) {
      throw new Error(
        "Google Sign-In is misconfigured for this build (DEVELOPER_ERROR). " +
          "Add this app’s debug SHA-1 to an Android OAuth client in Google Cloud " +
          "(package com.flashiptechnologies.foodieslounge). " +
          "Run: npm run google:sha1"
      );
    }
    throw e instanceof Error ? e : new Error(raw);
  }
}
