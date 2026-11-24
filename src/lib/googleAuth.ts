import Constants from "expo-constants";
import type { AuthSessionResult } from "expo-auth-session";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";

WebBrowser.maybeCompleteAuthSession();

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
  return { webClientId: webClientId.trim(), androidClientId: androidClientId.trim() };
}

export function isGoogleSignInConfigured(): boolean {
  return Boolean(googleClientIds().webClientId);
}

/**
 * Hook wrapping Expo Google ID-token auth request.
 * Caller should react to `response` and call store.loginWithGoogle(idToken).
 */
export function useGoogleIdTokenAuth() {
  const { webClientId, androidClientId } = googleClientIds();
  const configured = Boolean(webClientId);

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest(
    configured
      ? {
          clientId: webClientId,
          webClientId,
          ...(androidClientId ? { androidClientId } : {}),
        }
      : {
          // Placeholder so the hook always runs (Rules of Hooks);
          // prompt is blocked when not configured.
          clientId: "unset.apps.googleusercontent.com",
          webClientId: "unset.apps.googleusercontent.com",
        }
  );

  return {
    configured,
    request,
    response,
    promptAsync: configured ? promptAsync : null,
  };
}

export function idTokenFromGoogleResponse(
  response: AuthSessionResult | null
): string | null {
  if (!response || response.type !== "success") return null;
  const params = response.params as Record<string, string | undefined>;
  const token =
    params?.id_token ||
    (response as { authentication?: { idToken?: string | null } })
      .authentication?.idToken;
  return token ? String(token) : null;
}
