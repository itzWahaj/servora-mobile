import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Platform,
  Pressable,
  RefreshControl,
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
import {
  cancelPasswordReset,
  confirmPasswordReset,
  isApiError,
  requestPasswordReset,
  verifyPasswordResetOtp,
} from "@/lib/api";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
  GoogleSignInCancelledError,
  isGoogleSignInConfigured,
  signInWithGoogleIdToken,
} from "@/lib/googleAuth";

const RESET_OTP_TTL_MS = 10 * 60 * 1000;
const RESET_RESEND_COOLDOWN_MS = 60 * 1000;

function formatResetCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type Mode = "login" | "register";
type AuthScreen = "auth" | "reset";
type ResetStep = "request" | "otp" | "password";
type ResetDir = "forward" | "back";

const RESET_STEP_ORDER: Record<ResetStep, number> = {
  request: 0,
  otp: 1,
  password: 2,
};

type FieldErrors = {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  otp?: string;
  newPassword?: string;
  confirmPassword?: string;
};

type TabErrorState = {
  formError: string | null;
  fieldErrors: FieldErrors;
};

const emptyTabErrors = (): TabErrorState => ({
  formError: null,
  fieldErrors: {},
});

/** Prefer field errors; never mirror the same text as formError + fieldError. */
function mapResetApiError(e: unknown, fallback: string): TabErrorState {
  if (!isApiError(e)) {
    return { formError: errorMessage(e, fallback), fieldErrors: {} };
  }

  const fieldErrors: FieldErrors = {};
  if (e.fields.email) fieldErrors.email = e.fields.email;
  if (e.fields.otp) fieldErrors.otp = e.fields.otp;
  if (e.fields.new_password || e.fields.password) {
    fieldErrors.newPassword = e.fields.new_password || e.fields.password;
  }
  if (e.fields.confirm_password) {
    fieldErrors.confirmPassword = e.fields.confirm_password;
  }

  const fieldValues = Object.values(fieldErrors).filter(Boolean) as string[];
  let formError: string | null = e.fields.detail || null;
  if (!formError && fieldValues.length === 0) {
    formError = e.message || fallback;
  }
  if (formError && fieldValues.some((v) => v === formError)) {
    formError = null;
  }
  if (!formError && fieldValues.length === 0) {
    formError = fallback;
  }

  return { formError, fieldErrors };
}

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

function humanizeAuthField(
  field: string,
  raw: string,
  mode: Mode
): string {
  const text = raw.trim();
  const lower = text.toLowerCase();

  if (field === "email") {
    if (lower.includes("already exists") || lower.includes("already registered")) {
      return "An account with this email already exists. Sign in instead.";
    }
    if (lower.includes("no account") || lower.includes("not found")) {
      return "No account found with this email. Create an account first.";
    }
    if (lower.includes("disabled") || lower.includes("inactive")) {
      return "This account is disabled. Contact the restaurant for help.";
    }
  }

  if (field === "phone") {
    if (lower.includes("already") || lower.includes("exists")) {
      // Backend may include the linked email: "…registered with user@x.com."
      if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)) {
        return text.endsWith(".") ? text : `${text}.`;
      }
      return "This phone number is already registered with another account.";
    }
  }

  if (field === "password") {
    if (
      lower.includes("incorrect") ||
      lower.includes("wrong") ||
      lower.includes("invalid password")
    ) {
      return "Incorrect password. Try again or use Forgot password.";
    }
    if (lower.includes("too short") || lower.includes("at least")) {
      return "Password must be at least 8 characters.";
    }
    if (lower.includes("too common") || lower.includes("entirely numeric")) {
      return text;
    }
  }

  if (
    field === "detail" &&
    (lower.includes("no active account") || lower.includes("credentials"))
  ) {
    return mode === "login"
      ? "Email or password is incorrect. Check both and try again."
      : text;
  }

  return text;
}

/**
 * Full-screen gate — customers must sign in or create an account
 * before the main tab app mounts.
 */
export function AuthGate() {
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);
  const brandLogo = getTenantLogo(restaurant?.logo_url);
  const login = useAuthStore((s) => s.login);
  const loginWithGoogle = useAuthStore((s) => s.loginWithGoogle);
  const register = useAuthStore((s) => s.register);
  const isAuthLoading = useAuthStore((s) => s.isAuthLoading);

  const [mode, setMode] = useState<Mode>("register");
  const [screen, setScreen] = useState<AuthScreen>("auth");
  const [resetStep, setResetStep] = useState<ResetStep>("request");
  const [resetDir, setResetDir] = useState<ResetDir>("forward");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetExpiresAt, setResetExpiresAt] = useState<number | null>(null);
  const [resetMsLeft, setResetMsLeft] = useState(0);
  const [resendAvailableAt, setResendAvailableAt] = useState<number | null>(
    null
  );
  const [resendMsLeft, setResendMsLeft] = useState(0);
  const [resetErrors, setResetErrors] = useState<TabErrorState>(emptyTabErrors());
  const resetEmailRef = useRef("");
  const resetActiveRef = useRef(false);
  const [tabErrors, setTabErrors] = useState<Record<Mode, TabErrorState>>({
    login: emptyTabErrors(),
    register: emptyTabErrors(),
  });
  const [tabWidth, setTabWidth] = useState(0);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [otpFocusIndex, setOtpFocusIndex] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const otpCellRefs = useRef<Array<TextInput | null>>([
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const focusOtpTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const otpSubmittingRef = useRef(false);

  const pillX = useSharedValue(0);
  const googleConfigured = isGoogleSignInConfigured();

  const displayName = restaurant?.name || TENANT.displayName;
  const formError = tabErrors[mode].formError;
  const fieldErrors = tabErrors[mode].fieldErrors;
  resetEmailRef.current = email;
  resetActiveRef.current =
    screen === "reset" &&
    resetExpiresAt != null &&
    (resetStep === "otp" || resetStep === "password");

  const patchTabErrors = useCallback(
    (tab: Mode, patch: Partial<TabErrorState>) => {
      setTabErrors((prev) => ({
        ...prev,
        [tab]: {
          formError:
            patch.formError !== undefined ? patch.formError : prev[tab].formError,
          fieldErrors:
            patch.fieldErrors !== undefined
              ? patch.fieldErrors
              : prev[tab].fieldErrors,
        },
      }));
    },
    []
  );

  const clearFieldError = useCallback(
    (key: keyof FieldErrors) => {
      setTabErrors((prev) => {
        if (!prev[mode].fieldErrors[key]) return prev;
        const nextFields = { ...prev[mode].fieldErrors };
        delete nextFields[key];
        return {
          ...prev,
          [mode]: { ...prev[mode], fieldErrors: nextFields },
        };
      });
    },
    [mode]
  );

  const onPullRefresh = useCallback(async () => {
    await fetchStatus({ force: true });
  }, [fetchStatus]);

  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const focusOtpCell = useCallback((index: number) => {
    const i = Math.max(0, Math.min(5, index));
    setOtpFocusIndex(i);
    otpCellRefs.current[i]?.focus();
  }, []);

  useEffect(() => {
    if (screen !== "reset" || resetStep !== "otp") return;
    // No blocking alert on this step — focus the first real digit cell so
    // Android opens the number pad from a normal TextInput.
    const t1 = setTimeout(() => focusOtpCell(0), 320);
    const t2 = setTimeout(() => focusOtpCell(0), 700);
    focusOtpTimers.current = [t1, t2];
    return () => {
      focusOtpTimers.current.forEach(clearTimeout);
      focusOtpTimers.current = [];
    };
  }, [screen, resetStep, focusOtpCell]);

  /** Keep the focused field above the keyboard once layout settles. */
  const ensureFocusedVisible = (where: "start" | "end" = "end") => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (where === "start") {
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        } else {
          scrollRef.current?.scrollToEnd({ animated: true });
        }
      }, Platform.OS === "ios" ? 50 : 120);
    });
  };

  const handleGooglePress = async () => {
    patchTabErrors(mode, { formError: null });
    if (!googleConfigured) {
      patchTabErrors(mode, {
        formError:
          "Google Sign-In is not configured. Add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID.",
      });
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
        patchTabErrors(mode, {
          formError: errorMessage(e, "Google sign-in failed"),
        });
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
    // Keep each tab's validation / API errors when switching.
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
    patchTabErrors("login", { fieldErrors: next, formError: null });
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
    else if (password.length < 8) {
      next.password = "Password must be at least 8 characters";
    }
    patchTabErrors("register", { fieldErrors: next, formError: null });
    return Object.keys(next).length === 0;
  };

  const mapAuthApiError = (
    e: unknown,
    active: Mode
  ): { fieldErrors: FieldErrors; formError: string | null } => {
    const fallback =
      active === "login" ? "Login failed" : "Could not create account";

    if (isApiError(e)) {
      const next: FieldErrors = {};
      const emailMsg = e.fields.email || e.fields.username;
      const phoneMsg = e.fields.phone;
      const passwordMsg = e.fields.password;
      const detail = e.fields.detail || e.message;

      if (emailMsg) next.email = humanizeAuthField("email", emailMsg, active);
      if (phoneMsg) next.phone = humanizeAuthField("phone", phoneMsg, active);
      if (passwordMsg) {
        next.password = humanizeAuthField("password", passwordMsg, active);
      }

      // Generic JWT / old backends that only return detail.
      if (Object.keys(next).length === 0 && detail) {
        const lower = detail.toLowerCase();
        if (
          lower.includes("no active account") ||
          lower.includes("credentials")
        ) {
          next.password =
            "Email or password is incorrect. Check both and try again.";
        } else if (lower.includes("already exists") && lower.includes("email")) {
          next.email =
            "An account with this email already exists. Sign in instead.";
        } else if (lower.includes("already exists") && lower.includes("phone")) {
          next.phone =
            "This phone number is already registered with another account.";
        } else {
          return { fieldErrors: {}, formError: humanizeAuthField("detail", detail, active) };
        }
      }

      if (Object.keys(next).length > 0) {
        return { fieldErrors: next, formError: null };
      }
      return { fieldErrors: {}, formError: detail || fallback };
    }

    return {
      fieldErrors: {},
      formError: errorMessage(e, fallback),
    };
  };

  const handleSubmit = async () => {
    const active = mode;
    patchTabErrors(active, { formError: null });
    const ok = active === "login" ? validateLogin() : validateRegister();
    if (!ok) return;

    try {
      if (active === "login") {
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
      const mapped = mapAuthApiError(e, active);
      patchTabErrors(active, mapped);
    }
  };

  const goResetStep = useCallback((next: ResetStep) => {
    setResetStep((prev) => {
      setResetDir(
        RESET_STEP_ORDER[next] >= RESET_STEP_ORDER[prev] ? "forward" : "back"
      );
      return next;
    });
  }, []);

  const clearResetTimer = useCallback(() => {
    setResetExpiresAt(null);
    setResetMsLeft(0);
    setResendAvailableAt(null);
    setResendMsLeft(0);
  }, []);

  const invalidateResetSession = useCallback(
    (opts?: { silent?: boolean }) => {
      const target = resetEmailRef.current.trim();
      const hadActive = resetActiveRef.current || resetExpiresAt != null;
      clearResetTimer();
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      if (hadActive && isValidEmail(target)) {
        void cancelPasswordReset(target);
      }
      if (!opts?.silent) {
        setResetErrors({
          formError: null,
          fieldErrors: {},
        });
      }
    },
    [clearResetTimer, resetExpiresAt]
  );

  const openReset = () => {
    invalidateResetSession({ silent: true });
    setResetDir("forward");
    setScreen("reset");
    setResetStep("request");
    setResetErrors(emptyTabErrors());
  };

  const closeReset = useCallback(() => {
    invalidateResetSession({ silent: true });
    setScreen("auth");
    setMode("login");
    setResetDir("back");
    setResetStep("request");
    setResetErrors(emptyTabErrors());
    pillX.value = withTiming(0, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [invalidateResetSession, pillX]);

  // Live countdowns: OTP expiry (10m) + resend cooldown (60s).
  useEffect(() => {
    if (
      screen !== "reset" ||
      (resetExpiresAt == null && resendAvailableAt == null) ||
      (resetStep !== "otp" && resetStep !== "password")
    ) {
      return;
    }
    const tick = () => {
      const now = Date.now();
      if (resendAvailableAt != null) {
        setResendMsLeft(Math.max(0, resendAvailableAt - now));
      }
      if (resetExpiresAt == null) return;
      const left = resetExpiresAt - now;
      setResetMsLeft(left);
      if (left <= 0) {
        clearResetTimer();
        setOtp("");
        setNewPassword("");
        setConfirmPassword("");
        setResetDir("back");
        setResetStep("request");
        setResetErrors({
          formError:
            "Code expired. Request a new one to continue resetting your password.",
          fieldErrors: {},
        });
        const target = resetEmailRef.current.trim();
        if (isValidEmail(target)) void cancelPasswordReset(target);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [
    screen,
    resetStep,
    resetExpiresAt,
    resendAvailableAt,
    clearResetTimer,
  ]);

  // Keep Enter code alive when the app is only minimized. Cancel OTP when the
  // user leaves via Back to Sign In / Android back, or confirms closing the app.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const onBack = () => {
      if (useAlertStore.getState().visible) {
        useAlertStore.getState().hide();
        return true;
      }
      if (screen === "reset") {
        closeReset();
        return true;
      }
      showConfirm({
        title: "Leave the app?",
        message: `Are you sure you want to close ${displayName}?`,
        confirmLabel: "Close app",
        cancelLabel: "Stay",
        destructive: true,
        onConfirm: () => {
          invalidateResetSession({ silent: true });
          BackHandler.exitApp();
        },
      });
      return true;
    };
    const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
    return () => sub.remove();
  }, [displayName, screen, closeReset, invalidateResetSession]);

  const maskedResetEmail = (() => {
    const value = email.trim();
    const at = value.indexOf("@");
    if (at <= 1) return value || "your email";
    return `${value[0]}•••${value.slice(at)}`;
  })();

  const sendResetCode = async () => {
    const target = email.trim();
    if (!isValidEmail(target)) {
      setResetErrors({
        formError: null,
        fieldErrors: {
          email: "Enter a valid account email to receive the code.",
        },
      });
      return;
    }
    setResetBusy(true);
    setResetErrors(emptyTabErrors());
    try {
      const res = await requestPasswordReset(target);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      const now = Date.now();
      const ttlMs =
        typeof res?.expires_in === "number" && res.expires_in > 0
          ? res.expires_in * 1000
          : RESET_OTP_TTL_MS;
      const resendMs =
        typeof res?.resend_in === "number" && res.resend_in > 0
          ? res.resend_in * 1000
          : RESET_RESEND_COOLDOWN_MS;
      setResetExpiresAt(now + ttlMs);
      setResetMsLeft(ttlMs);
      setResendAvailableAt(now + resendMs);
      setResendMsLeft(resendMs);
      // Skip modal alert here — it steals focus and blocks the Android numpad.
      goResetStep("otp");
    } catch (e) {
      setResetErrors(mapResetApiError(e, "Could not send reset code"));
    } finally {
      setResetBusy(false);
    }
  };

  const submitOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? otp).trim();
    if (!/^\d{6}$/.test(code)) {
      setResetErrors({
        formError: null,
        fieldErrors: { otp: "Enter the 6-digit code from your email" },
      });
      return;
    }
    if (otpSubmittingRef.current || resetBusy) return;
    otpSubmittingRef.current = true;
    setResetBusy(true);
    setResetErrors(emptyTabErrors());
    Keyboard.dismiss();
    try {
      await verifyPasswordResetOtp({
        email: email.trim(),
        otp: code,
      });
      setNewPassword("");
      setConfirmPassword("");
      goResetStep("password");
    } catch (e) {
      // Older API builds may not have /verify/ yet — still allow password step;
      // confirm will validate the OTP when updating the password.
      if (isApiError(e) && e.status === 404) {
        setNewPassword("");
        setConfirmPassword("");
        goResetStep("password");
        return;
      }
      const mapped = mapResetApiError(e, "Could not verify code");
      if (
        isApiError(e) &&
        e.status >= 500 &&
        !mapped.fieldErrors.otp &&
        !mapped.formError
      ) {
        mapped.fieldErrors.otp = "Could not verify code. Try again.";
      }
      // Prefer a field error so it shows under the boxes.
      if (mapped.formError && !mapped.fieldErrors.otp) {
        mapped.fieldErrors.otp = mapped.formError;
        mapped.formError = null;
      }
      setResetErrors(mapped);
      // Keep digits so the user can edit; refocus last cell for a quick retry.
      requestAnimationFrame(() => focusOtpCell(5));
    } finally {
      otpSubmittingRef.current = false;
      setResetBusy(false);
    }
  };

  const submitNewPassword = async () => {
    const next: FieldErrors = {};
    if (!newPassword) next.newPassword = "Enter a new password";
    else if (newPassword.length < 8) {
      next.newPassword = "Password must be at least 8 characters";
    }
    if (confirmPassword !== newPassword) {
      next.confirmPassword = "Passwords do not match";
    }
    if (Object.keys(next).length) {
      setResetErrors({ formError: null, fieldErrors: next });
      return;
    }

    setResetBusy(true);
    setResetErrors(emptyTabErrors());
    try {
      await confirmPasswordReset({
        email: email.trim(),
        otp: otp.trim(),
        new_password: newPassword,
      });
      showAlert(
        "Password updated. Sign in with your new password.",
        "Password reset"
      );
      setPassword("");
      clearResetTimer();
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setScreen("auth");
      setMode("login");
      setResetStep("request");
      setResetErrors(emptyTabErrors());
      pillX.value = withTiming(0, {
        duration: 260,
        easing: Easing.out(Easing.cubic),
      });
    } catch (e) {
      const mapped = mapResetApiError(e, "Could not reset password");
      setResetErrors(mapped);
      if (isApiError(e) && e.fields.otp) goResetStep("otp");
    } finally {
      setResetBusy(false);
    }
  };

  const onResetPrimary = () => {
    if (resetStep === "request") return void sendResetCode();
    if (resetStep === "otp") return void submitOtp();
    return void submitNewPassword();
  };

  return (
    <SafeAreaView
      style={styles.safe}
      edges={keyboardOpen ? ["top"] : ["top", "bottom"]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scroll,
            keyboardOpen && styles.scrollKeyboardOpen,
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets
          contentInsetAdjustmentBehavior="always"
          refreshControl={<RefreshControl {...refreshControlProps} />}
        >
          <View style={[styles.hero, keyboardOpen && styles.heroCompact]}>
            <View
              style={[styles.logoWrap, keyboardOpen && styles.logoWrapCompact]}
            >
              <Image
                source={brandLogo}
                style={[styles.logo, keyboardOpen && styles.logoCompact]}
                resizeMode="contain"
              />
            </View>
            <Text style={[styles.brand, keyboardOpen && styles.brandCompact]}>
              {displayName}
            </Text>
            {!keyboardOpen ? (
              <Text style={styles.tagline}>
                {screen === "reset"
                  ? resetStep === "request"
                    ? "Enter your email to receive a verification code"
                    : resetStep === "otp"
                      ? "Enter the 6-digit code from your email"
                      : "Choose a new password for your account"
                  : "Create a customer account to order, track, and earn rewards"}
              </Text>
            ) : null}
          </View>

          <View style={styles.card}>
            {screen === "reset" ? (
              <View style={styles.formBlock}>
                <Animated.View
                  key={`reset-step-${resetStep}`}
                  entering={
                    resetDir === "forward"
                      ? FadeInRight.duration(280)
                      : FadeInLeft.duration(280)
                  }
                  exiting={
                    resetDir === "forward"
                      ? FadeOutLeft.duration(180)
                      : FadeOutRight.duration(180)
                  }
                  style={styles.resetStepBody}
                >
                  {resetStep === "otp" ? (
                    <View style={styles.resetOtpHeader}>
                      <Text style={styles.resetTitleOtp}>Enter code</Text>
                      <Text style={styles.resetSentTo}>
                        Code sent to {maskedResetEmail}
                      </Text>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.resetTitle}>
                        {resetStep === "request"
                          ? "Reset password"
                          : "New password"}
                      </Text>
                      <Text style={styles.resetHint}>
                        {resetStep === "request"
                          ? "We’ll email a 6-digit code to your account."
                          : "Create a strong password you haven’t used before."}
                      </Text>
                    </>
                  )}

                  {resetStep === "request" ? (
                    <>
                      <TextInput
                        style={[
                          styles.input,
                          resetErrors.fieldErrors.email && styles.inputError,
                        ]}
                        placeholder="Email"
                        placeholderTextColor="#806D63"
                        autoCapitalize="none"
                        keyboardType="email-address"
                        value={email}
                        editable={!resetBusy}
                        onChangeText={(t) => {
                          setEmail(t);
                          if (resetErrors.fieldErrors.email) {
                            setResetErrors((prev) => ({
                              ...prev,
                              fieldErrors: {
                                ...prev.fieldErrors,
                                email: undefined,
                              },
                            }));
                          }
                        }}
                        onFocus={() => ensureFocusedVisible("start")}
                        autoComplete="email"
                      />
                      {resetErrors.fieldErrors.email ? (
                        <Text style={styles.fieldError}>
                          {resetErrors.fieldErrors.email}
                        </Text>
                      ) : null}
                    </>
                  ) : null}

                  {resetStep === "otp" ? (
                    <View style={styles.otpSection}>
                      <View
                        style={styles.otpWrap}
                        accessibilityLabel="Enter 6-digit verification code"
                      >
                        <View style={styles.otpBoxes}>
                          {Array.from({ length: 6 }).map((_, i) => {
                            const digit = otp[i] || "";
                            const active = otpFocusIndex === i;
                            return (
                              <TextInput
                                key={`otp-cell-${i}`}
                                ref={(el) => {
                                  otpCellRefs.current[i] = el;
                                }}
                                style={[
                                  styles.otpBox,
                                  styles.otpDigitInput,
                                  active && styles.otpBoxActive,
                                  resetErrors.fieldErrors.otp &&
                                    styles.otpBoxError,
                                ]}
                                value={digit}
                                editable={!resetBusy}
                                keyboardType="number-pad"
                                inputMode="numeric"
                                maxLength={1}
                                selectTextOnFocus
                                showSoftInputOnFocus
                                autoFocus={i === 0}
                                importantForAutofill={i === 0 ? "yes" : "no"}
                                autoComplete={i === 0 ? "sms-otp" : "off"}
                                textContentType={
                                  i === 0 ? "oneTimeCode" : "none"
                                }
                                blurOnSubmit={false}
                                contextMenuHidden
                                underlineColorAndroid="transparent"
                                onFocus={() => {
                                  setOtpFocusIndex(i);
                                  ensureFocusedVisible("end");
                                }}
                                onKeyPress={({ nativeEvent }) => {
                                  if (
                                    nativeEvent.key === "Backspace" &&
                                    !digit &&
                                    i > 0
                                  ) {
                                    const slots = Array.from(
                                      { length: 6 },
                                      (_, idx) => otp[idx] || ""
                                    );
                                    slots[i - 1] = "";
                                    setOtp(slots.join(""));
                                    focusOtpCell(i - 1);
                                  }
                                }}
                                onChangeText={(t) => {
                                  const cleaned = t.replace(/\D/g, "");
                                  if (
                                    resetErrors.fieldErrors.otp ||
                                    resetErrors.formError
                                  ) {
                                    setResetErrors(emptyTabErrors());
                                  }
                                  // SMS autofill can paste the full code into cell 0.
                                  if (cleaned.length > 1) {
                                    const next = cleaned.slice(0, 6);
                                    setOtp(next);
                                    if (next.length === 6) {
                                      void submitOtp(next);
                                    } else {
                                      focusOtpCell(Math.min(next.length, 5));
                                    }
                                    return;
                                  }
                                  const slots = Array.from(
                                    { length: 6 },
                                    (_, idx) => otp[idx] || ""
                                  );
                                  slots[i] = cleaned.slice(-1);
                                  const next = slots.join("");
                                  setOtp(next);
                                  if (cleaned && i < 5) focusOtpCell(i + 1);
                                  if (
                                    next.length === 6 &&
                                    /^\d{6}$/.test(next)
                                  ) {
                                    void submitOtp(next);
                                  }
                                }}
                              />
                            );
                          })}
                        </View>
                      </View>
                      {resetErrors.fieldErrors.otp ? (
                        <Text style={[styles.fieldError, styles.otpError]}>
                          {resetErrors.fieldErrors.otp}
                        </Text>
                      ) : null}

                      {resetExpiresAt != null ? (
                        <View style={styles.resetTimerRow}>
                          <Text
                            style={[
                              styles.resetTimer,
                              resetMsLeft <= 60_000 && styles.resetTimerUrgent,
                            ]}
                          >
                            Code expires in{" "}
                            {formatResetCountdown(resetMsLeft)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  {resetStep === "password" ? (
                    <>
                      <TextInput
                        style={[
                          styles.input,
                          resetErrors.fieldErrors.newPassword &&
                            styles.inputError,
                        ]}
                        placeholder="New password"
                        placeholderTextColor="#806D63"
                        secureTextEntry
                        value={newPassword}
                        editable={!resetBusy}
                        onChangeText={(t) => {
                          setNewPassword(t);
                          if (resetErrors.fieldErrors.newPassword) {
                            setResetErrors((prev) => ({
                              ...prev,
                              fieldErrors: {
                                ...prev.fieldErrors,
                                newPassword: undefined,
                              },
                            }));
                          }
                        }}
                        onFocus={() => ensureFocusedVisible("end")}
                        autoComplete="new-password"
                      />
                      {resetErrors.fieldErrors.newPassword ? (
                        <Text style={styles.fieldError}>
                          {resetErrors.fieldErrors.newPassword}
                        </Text>
                      ) : null}

                      <TextInput
                        style={[
                          styles.input,
                          resetErrors.fieldErrors.confirmPassword &&
                            styles.inputError,
                        ]}
                        placeholder="Confirm new password"
                        placeholderTextColor="#806D63"
                        secureTextEntry
                        value={confirmPassword}
                        editable={!resetBusy}
                        onChangeText={(t) => {
                          setConfirmPassword(t);
                          if (resetErrors.fieldErrors.confirmPassword) {
                            setResetErrors((prev) => ({
                              ...prev,
                              fieldErrors: {
                                ...prev.fieldErrors,
                                confirmPassword: undefined,
                              },
                            }));
                          }
                        }}
                        onFocus={() => ensureFocusedVisible("end")}
                        autoComplete="new-password"
                      />
                      {resetErrors.fieldErrors.confirmPassword ? (
                        <Text style={styles.fieldError}>
                          {resetErrors.fieldErrors.confirmPassword}
                        </Text>
                      ) : null}

                      {resetExpiresAt != null ? (
                        <View style={styles.resetTimerRow}>
                          <Text
                            style={[
                              styles.resetTimer,
                              resetMsLeft <= 60_000 && styles.resetTimerUrgent,
                            ]}
                          >
                            Code expires in{" "}
                            {formatResetCountdown(resetMsLeft)}
                          </Text>
                        </View>
                      ) : null}
                    </>
                  ) : null}

                  {resetErrors.formError ? (
                    <Text style={styles.error}>{resetErrors.formError}</Text>
                  ) : null}

                  <Pressable
                    style={[styles.submit, resetBusy && styles.submitDisabled]}
                    onPress={onResetPrimary}
                    disabled={
                      resetBusy ||
                      ((resetStep === "otp" || resetStep === "password") &&
                        (resetExpiresAt == null || resetMsLeft <= 0))
                    }
                  >
                    {resetBusy ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.submitText}>
                        {resetStep === "request"
                          ? "Send code"
                          : resetStep === "otp"
                            ? "Verify code"
                            : "Update password"}
                      </Text>
                    )}
                  </Pressable>

                  {resetStep === "otp" ? (
                    <Pressable
                      onPress={() => void sendResetCode()}
                      disabled={
                        resetBusy ||
                        (resendAvailableAt != null && resendMsLeft > 0)
                      }
                      hitSlop={8}
                    >
                      <Text
                        style={[
                          styles.footer,
                          resendAvailableAt != null &&
                            resendMsLeft > 0 &&
                            styles.footerDisabled,
                        ]}
                      >
                        {resendAvailableAt != null && resendMsLeft > 0
                          ? `Resend code in ${formatResetCountdown(resendMsLeft)}`
                          : "Resend code"}
                      </Text>
                    </Pressable>
                  ) : null}
                </Animated.View>

                <Pressable onPress={closeReset} hitSlop={8}>
                  <Text style={styles.footer}>Back to Sign In</Text>
                </Pressable>
              </View>
            ) : (
              <>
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
                      clearFieldError("fullName");
                    }}
                    onFocus={() => ensureFocusedVisible("start")}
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
                      clearFieldError("phone");
                    }}
                    onFocus={() => ensureFocusedVisible("end")}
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
                      clearFieldError("email");
                    }}
                    onFocus={() => ensureFocusedVisible("end")}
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
                      clearFieldError("password");
                    }}
                    onFocus={() => ensureFocusedVisible("end")}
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
                      clearFieldError("email");
                    }}
                    onFocus={() => ensureFocusedVisible("start")}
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
                      clearFieldError("password");
                    }}
                    onFocus={() => ensureFocusedVisible("end")}
                    autoComplete="password"
                  />
                  {fieldErrors.password ? (
                    <Text style={styles.fieldError}>{fieldErrors.password}</Text>
                  ) : null}
                  <Pressable
                    onPress={openReset}
                    accessibilityRole="button"
                    accessibilityLabel="Forgot password"
                  >
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </Pressable>
                </Animated.View>
              )}
            </View>

            {formError ? <Text style={styles.error}>{formError}</Text> : null}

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
              </>
            )}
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
  scrollKeyboardOpen: {
    justifyContent: "flex-start",
    paddingTop: 12,
    paddingBottom: 120,
  },
  hero: {
    alignItems: "center",
    marginBottom: 28,
  },
  heroCompact: {
    marginBottom: 12,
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
  logoWrapCompact: {
    width: 56,
    height: 56,
    borderRadius: 16,
    marginBottom: 8,
  },
  logo: {
    width: 78,
    height: 78,
  },
  logoCompact: {
    width: 44,
    height: 44,
  },
  brand: {
    fontSize: 24,
    fontWeight: "900",
    color: "#2B1A15",
    textAlign: "center",
    letterSpacing: -0.4,
  },
  brandCompact: {
    fontSize: 18,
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
  resetTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#2B1A15",
    letterSpacing: -0.3,
  },
  resetOtpHeader: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingTop: 4,
    paddingBottom: 12,
    paddingHorizontal: 8,
  },
  resetTitleOtp: {
    textAlign: "center",
    fontSize: 20,
    fontWeight: "900",
    color: "#2B1A15",
    letterSpacing: 0.4,
  },
  resetHint: {
    fontSize: 13,
    lineHeight: 18,
    color: "#806D63",
    marginBottom: 4,
  },
  resetTimerRow: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 0,
    marginBottom: 0,
  },
  resetSentTo: {
    textAlign: "center",
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: "#806D63",
    letterSpacing: 0.1,
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 4,
  },
  resetTimer: {
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    color: "#806D63",
    letterSpacing: 0.2,
  },
  resetTimerUrgent: {
    color: "#D9362B",
  },
  resetStepBody: {
    gap: 10,
    minHeight: 56,
  },
  otpSection: {
    gap: 6,
  },
  otpWrap: {
    position: "relative",
    alignSelf: "center",
    width: "100%",
    maxWidth: 320,
    height: 52,
    marginTop: 4,
    marginBottom: 0,
    paddingHorizontal: 4,
    justifyContent: "center",
  },
  otpBoxes: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  otpBox: {
    width: 44,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E9DED5",
    backgroundColor: "#FFFCF7",
  },
  otpDigitInput: {
    textAlign: "center",
    fontSize: 20,
    fontWeight: "800",
    color: "#2B1A15",
    padding: 0,
    margin: 0,
    includeFontPadding: false,
  },
  otpBoxActive: {
    borderColor: "#D9A51C",
    backgroundColor: "#FFF8EC",
    shadowColor: "#D9A51C",
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  otpBoxError: {
    borderColor: "#D9362B",
    backgroundColor: "rgba(217, 54, 43, 0.04)",
  },
  otpError: {
    textAlign: "center",
  },
  footer: {
    textAlign: "center",
    fontSize: 12,
    color: "#806D63",
    marginTop: 4,
    fontWeight: "600",
  },
  footerDisabled: {
    color: "#B5A79C",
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
