import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeInRight,
  FadeOutLeft,
  FadeInLeft,
  FadeOutRight,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { TENANT } from "@/constants/tenant";
import { getTenantLogo } from "@/constants/tenantLogo";
import { errorMessage, showAlert, showConfirm, useAlertStore } from "@/stores/useAlertStore";
import { requestPasswordReset } from "@/lib/api";
import {
  GoogleSignInCancelledError,
  isGoogleSignInConfigured,
  signInWithGoogleIdToken,
} from "@/lib/googleAuth";

type Mode = "login" | "register";

type FieldErrors = {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;
const PK_MOBILE_RE = /^03\d{9}$/;

function normalizePkMobile(raw: string): string {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("92") && digits.length >= 12) {
    digits = `0${digits.slice(2)}`;
  }
  if (digits.length === 10 && digits.startsWith("3")) {
    digits = `0${digits}`;
  }
  return digits.slice(0, 11);
}

function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

function isValidPkMobile(value: string): boolean {
  return PK_MOBILE_RE.test(normalizePkMobile(value));
}

/**
 * Full-screen gate — customers must sign in or create an account
 * before the main tab app mounts.
 */
export function AuthGate() {
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const brandLogo = getTenantLogo(restaurant?.logo_url);
  const login = useAuthStore((s) => s.login);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const register = useAuthStore((s) => s.register);
  const isAuthLoading = useAuthStore((s) => s.isAuthLoading);
  const authError = useAuthStore((s) => s.authError);

  const [mode, setMode] = useState<Mode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [tabWidth, setTabWidth] = useState(0);
  const [googleBusy, setGoogleBusy] = useState(false);

  const pillX = useSharedValue(0);
  const googleConfigured = isGoogleSignInConfigured();

  const displayName = restaurant?.name || TENANT.displayName;

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const onBack = () => {
      if (useAlertStore.getState().visible) {
        useAlertStore.getState().hide();
        return true;
      }
      showConfirm({
        title: "Leave the app?",
        message: `Are you sure you want to close ${displayName}?`,
        confirmLabel: "Close app",
        cancelLabel: "Stay",
        destructive: true,
        onConfirm: () => BackHandler.exitApp(),
      });
      return true;
    };
    const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
    return () => sub.remove();
  }, [displayName]);

  const handleGooglePress = async () => {
    setFormError(null);
    if (!googleConfigured) {
      setFormError(
        "Google Sign-In is not configured. Add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID."
      );
      return;
    }
    setGoogleBusy(true);
    try {
      const idToken = await signInWithGoogleIdToken();
      await loginWithGoogle(idToken);
    } catch (e) {
      if (e instanceof GoogleSignInCancelledError) {
        // User closed the account picker — not an error.
      } else {
        setFormError(errorMessage(e, "Google sign-in failed"));
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const onTabsLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    const inner = Math.max(0, (w - 8) / 2);
    setTabWidth(inner);
    pillX.value = mode === "register" ? inner : 0;
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setFormError(null);
    setFieldErrors({});
    pillX.value = withTiming(next === "register" ? tabWidth : 0, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    });
  };

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: tabWidth || undefined,
  }));

  const validateLogin = (): boolean => {
    const next: FieldErrors = {};
    if (!email.trim()) next.email = "Email is required";
    else if (!isValidEmail(email)) next.email = "Enter a valid email address";
    if (!password) next.password = "Password is required";
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateRegister = (): boolean => {
    const next: FieldErrors = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      next.fullName = "Enter your full name";
    }
    if (!email.trim()) next.email = "Email is required";
    else if (!isValidEmail(email)) next.email = "Enter a valid email address";
    if (!phone.trim()) next.phone = "Phone is required";
    else if (!isValidPkMobile(phone)) {
      next.phone = "Use format 03######### (11 digits)";
    }
    if (!password) next.password = "Password is required";
    else if (password.length < 6) {
      next.password = "Password must be at least 6 characters";
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async () => {
    setFormError(null);
    const ok = mode === "login" ? validateLogin() : validateRegister();
    if (!ok) return;

    try {
      if (mode === "login") {
        await login(email.trim(), password);
      } else {
        await register({
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          phone: normalizePkMobile(phone),
        });
      }
    } catch (e) {
      setFormError(
        errorMessage(
          e,
          mode === "login" ? "Login failed" : "Could not create account"
        )
      );
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <View style={styles.logoWrap}>
              <Image
                source={brandLogo}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.brand}>{displayName}</Text>
            <Text style={styles.tagline}>
              Create a customer account to order, track, and earn rewards
            </Text>
          </View>

          <View style={styles.card}>
            <View style={styles.tabs} onLayout={onTabsLayout}>
              {tabWidth > 0 ? (
                <Animated.View style={[styles.tabPill, pillStyle]} />
              ) : null}
              <Pressable style={styles.tab} onPress={() => switchMode("login")}>
                <Text
                  style={[
                    styles.tabText,
                    mode === "login" && styles.tabTextActive,
                  ]}
                >
                  Sign In
                </Text>
              </Pressable>
              <Pressable
                style={styles.tab}
                onPress={() => switchMode("register")}
              >
                <Text
                  style={[
                    styles.tabText,
                    mode === "register" && styles.tabTextActive,
                  ]}
                >
                  Create Account
                </Text>
              </Pressable>
            </View>

            <View style={styles.formStage}>
              {mode === "register" ? (
                <Animated.View
                  key="register"
                  entering={FadeInRight.duration(240)}
                  exiting={FadeOutLeft.duration(180)}
                  style={styles.formBlock}
                >
                  <TextInput
                    style={[
                      styles.input,
                      fieldErrors.fullName && styles.inputError,
                    ]}
                    placeholder="Full name"
                    placeholderTextColor="#806D63"
                    value={fullName}
                    onChangeText={(t) => {
                      setFullName(t);
                      if (fieldErrors.fullName) {
                        setFieldErrors((e) => ({ ...e, fullName: undefined }));
                      }
                    }}
                    autoComplete="name"
                  />
                  {fieldErrors.fullName ? (
                    <Text style={styles.fieldError}>{fieldErrors.fullName}</Text>
                  ) : null}

                  <TextInput
                    style={[
                      styles.input,
                      fieldErrors.phone && styles.inputError,
                    ]}
                    placeholder="Phone 03xxxxxxxxx"
                    placeholderTextColor="#806D63"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={(t) => {
                      setPhone(normalizePkMobile(t));
                      if (fieldErrors.phone) {
                        setFieldErrors((e) => ({ ...e, phone: undefined }));
                      }
                    }}
                    maxLength={11}
                    autoComplete="tel"
                  />
                  {fieldErrors.phone ? (
                    <Text style={styles.fieldError}>{fieldErrors.phone}</Text>
                  ) : null}

                  <TextInput
                    style={[
                      styles.input,
                      fieldErrors.email && styles.inputError,
                    ]}
                    placeholder="Email"
                    placeholderTextColor="#806D63"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={(t) => {
                      setEmail(t);
                      if (fieldErrors.email) {
                        setFieldErrors((e) => ({ ...e, email: undefined }));
                      }
                    }}
                    autoComplete="email"
                  />
                  {fieldErrors.email ? (
                    <Text style={styles.fieldError}>{fieldErrors.email}</Text>
                  ) : null}

                  <TextInput
                    style={[
                      styles.input,
                      fieldErrors.password && styles.inputError,
                    ]}
                    placeholder="Password"
                    placeholderTextColor="#806D63"
                    secureTextEntry
                    value={password}
                    onChangeText={(t) => {
                      setPassword(t);
                      if (fieldErrors.password) {
                        setFieldErrors((e) => ({ ...e, password: undefined }));
                      }
                    }}
                    autoComplete="new-password"
                  />
                  {fieldErrors.password ? (
                    <Text style={styles.fieldError}>{fieldErrors.password}</Text>
                  ) : null}
                </Animated.View>
              ) : (
                <Animated.View
                  key="login"
                  entering={FadeInLeft.duration(240)}
                  exiting={FadeOutRight.duration(180)}
                  style={styles.formBlock}
                >
                  <TextInput
                    style={[
                      styles.input,
                      fieldErrors.email && styles.inputError,
                    ]}
                    placeholder="Email"
                    placeholderTextColor="#806D63"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={(t) => {
                      setEmail(t);
                      if (fieldErrors.email) {
                        setFieldErrors((e) => ({ ...e, email: undefined }));
                      }
                    }}
                    autoComplete="email"
                  />
                  {fieldErrors.email ? (
                    <Text style={styles.fieldError}>{fieldErrors.email}</Text>
                  ) : null}

                  <TextInput
                    style={[
                      styles.input,
                      fieldErrors.password && styles.inputError,
                    ]}
                    placeholder="Password"
                    placeholderTextColor="#806D63"
                    secureTextEntry
                    value={password}
                    onChangeText={(t) => {
                      setPassword(t);
                      if (fieldErrors.password) {
                        setFieldErrors((e) => ({ ...e, password: undefined }));
                      }
                    }}
                    autoComplete="password"
                  />
                  {fieldErrors.password ? (
                    <Text style={styles.fieldError}>{fieldErrors.password}</Text>
                  ) : null}
                  <Pressable
                    onPress={() => {
                      const target = email.trim();
                      if (!isValidEmail(target)) {
                        showAlert(
                          "Enter your account email above, then tap Forgot password.",
                          "Reset password"
                        );
                        return;
                      }
                      void (async () => {
                        try {
                          await requestPasswordReset(target);
                          showAlert(
                            "If that email is registered, you’ll get a reset link shortly. Check spam too.",
                            "Check your email"
                          );
                        } catch (e) {
                          showAlert(
                            errorMessage(
                              e,
                              "Could not start a password reset. Try again or contact the restaurant."
                            ),
                            "Reset password"
                          );
                        }
                      })();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Forgot password"
                  >
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </Pressable>
                </Animated.View>
              )}
            </View>

            {(formError || authError) && (
              <Text style={styles.error}>{formError || authError}</Text>
            )}

            <Pressable
              style={[
                styles.submit,
                (isAuthLoading || googleBusy) && styles.submitDisabled,
              ]}
              onPress={() => void handleSubmit()}
              disabled={isAuthLoading || googleBusy}
            >
              {isAuthLoading && !googleBusy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>
                  {mode === "login" ? "Sign In" : "Create Account"}
                </Text>
              )}
            </Pressable>

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>or continue with</Text>
              <View style={styles.orLine} />
            </View>

            <Pressable
              style={[
                styles.googleBtn,
                (isAuthLoading || googleBusy || !googleConfigured) &&
                  styles.submitDisabled,
              ]}
              onPress={() => void handleGooglePress()}
              disabled={isAuthLoading || googleBusy || !googleConfigured}
              accessibilityLabel="Continue with Google"
            >
              {googleBusy ? (
                <ActivityIndicator color="#3A2018" />
              ) : (
                <>
                  <View style={styles.googleMark}>
                    <Text style={styles.googleG}>G</Text>
                  </View>
                  <Text style={styles.googleText}>Continue with Google</Text>
                </>
              )}
            </Pressable>

            <Pressable
              onPress={() =>
                switchMode(mode === "login" ? "register" : "login")
              }
              hitSlop={8}
            >
              <Text style={styles.footer}>
                {mode === "login"
                  ? "New here? Create an account"
                  : "Already have an account? Sign in"}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#FFFCF7",
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 40,
    justifyContent: "center",
  },
  hero: {
    alignItems: "center",
    marginBottom: 28,
  },
  logoWrap: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 16,
  },
  logo: {
    width: 78,
    height: 78,
  },
  brand: {
    fontSize: 24,
    fontWeight: "900",
    color: "#2B1A15",
    textAlign: "center",
    letterSpacing: -0.4,
  },
  tagline: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#806D63",
    textAlign: "center",
    maxWidth: 300,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 18,
    gap: 12,
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    padding: 4,
    marginBottom: 4,
    position: "relative",
  },
  tabPill: {
    position: "absolute",
    top: 4,
    left: 4,
    bottom: 4,
    borderRadius: 11,
    backgroundColor: "#3A2018",
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: "center",
    zIndex: 1,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#806D63",
  },
  tabTextActive: {
    color: "#FFF8EC",
  },
  formStage: {
    minHeight: 120,
  },
  formBlock: {
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E9DED5",
    backgroundColor: "#FFFCF7",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: "#2B1A15",
  },
  inputError: {
    borderColor: "#D9362B",
    backgroundColor: "rgba(217, 54, 43, 0.04)",
  },
  fieldError: {
    color: "#D9362B",
    fontSize: 12,
    fontWeight: "600",
    marginTop: -4,
    marginBottom: 2,
  },
  error: {
    color: "#D9362B",
    fontSize: 13,
    fontWeight: "600",
  },
  submit: {
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 4,
  },
  submitDisabled: {
    opacity: 0.7,
  },
  submitText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  forgotText: {
    alignSelf: "flex-end",
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#8A5A28",
  },
  footer: {
    textAlign: "center",
    fontSize: 12,
    color: "#806D63",
    marginTop: 4,
    fontWeight: "600",
  },
  orRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
  },
  orLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#E9DED5",
  },
  orText: {
    fontSize: 12,
    color: "#806D63",
    fontWeight: "600",
  },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  googleMark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DADCE0",
    alignItems: "center",
    justifyContent: "center",
  },
  googleG: {
    fontSize: 14,
    fontWeight: "800",
    color: "#4285F4",
  },
  googleText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#2B1A15",
  },
});
