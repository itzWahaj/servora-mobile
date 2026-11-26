import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  Modal,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import {
  cancelPhoneChange,
  isApiError,
  requestPhoneChange,
} from "@/lib/api";
import { isValidPkMobile, normalizePkMobile } from "@/lib/phone";
import { errorMessage } from "@/stores/useAlertStore";
import { useAuthStore } from "@/stores/useAuthStore";

type Step = "phone" | "otp";

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Called after phone is verified and saved. */
  onSuccess?: (phone: string) => void;
  /** Checkout: primary button continues into place-order after save. */
  placeAfterSave?: boolean;
  titleAdd?: string;
  titleEdit?: string;
};

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

function formatCountdown(msLeft: number): string {
  const sec = Math.max(0, Math.ceil(msLeft / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function PhoneEditModal({
  visible,
  onClose,
  onSuccess,
  placeAfterSave = false,
  titleAdd = "Add phone number",
  titleEdit = "Edit phone number",
}: Props) {
  const insets = useSafeAreaInsets();
  const customer = useAuthStore((s) => s.customer);
  const updatePhone = useAuthStore((s) => s.updatePhone);
  const hasPhone = Boolean(customer?.phone?.trim());

  const [step, setStep] = useState<Step>("phone");
  const [phoneDraft, setPhoneDraft] = useState("");
  const [otp, setOtp] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [otpError, setOtpError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [emailHint, setEmailHint] = useState("");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [msLeft, setMsLeft] = useState(0);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [resendMsLeft, setResendMsLeft] = useState(0);
  const [otpFocusIndex, setOtpFocusIndex] = useState(0);
  const [keyboardPad, setKeyboardPad] = useState(0);

  const otpCellRefs = useRef<Array<TextInput | null>>([
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const otpSubmittingRef = useRef(false);

  const resetLocal = useCallback(() => {
    setStep("phone");
    setOtp("");
    setPhoneError("");
    setOtpError("");
    setFormError("");
    setBusy(false);
    setEmailHint("");
    setExpiresAt(null);
    setMsLeft(0);
    setResendAt(null);
    setResendMsLeft(0);
    setOtpFocusIndex(0);
    otpSubmittingRef.current = false;
  }, []);

  useEffect(() => {
    if (!visible) {
      setKeyboardPad(0);
      return;
    }
    setPhoneDraft(normalizePkMobile(customer?.phone || ""));
    resetLocal();
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvt, (e) => {
      setKeyboardPad(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvt, () => setKeyboardPad(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible, customer?.phone, resetLocal]);

  useEffect(() => {
    if (!visible || expiresAt == null) return;
    const tick = () => {
      const left = Math.max(0, expiresAt - Date.now());
      setMsLeft(left);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [visible, expiresAt]);

  useEffect(() => {
    if (!visible || resendAt == null) return;
    const tick = () => {
      setResendMsLeft(Math.max(0, resendAt - Date.now()));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [visible, resendAt]);

  const focusOtpCell = useCallback((i: number) => {
    otpCellRefs.current[i]?.focus();
  }, []);

  useEffect(() => {
    if (!visible || step !== "otp") return;
    const t = setTimeout(() => focusOtpCell(0), 220);
    return () => clearTimeout(t);
  }, [visible, step, focusOtpCell]);

  const handleClose = useCallback(() => {
    if (busy) return;
    if (step === "otp") {
      void cancelPhoneChange();
    }
    resetLocal();
    onClose();
  }, [busy, step, resetLocal, onClose]);

  const sendCode = async () => {
    const normalized = normalizePkMobile(phoneDraft);
    if (!normalized) {
      setPhoneError("Enter your mobile number");
      return;
    }
    if (!isValidPkMobile(normalized)) {
      setPhoneError("Use format 03######### (11 digits)");
      return;
    }
    const current = normalizePkMobile(customer?.phone || "");
    if (current && current === normalized) {
      setPhoneError("This is already your saved number");
      return;
    }

    setBusy(true);
    setPhoneError("");
    setFormError("");
    setOtpError("");
    try {
      const res = await requestPhoneChange(normalized);
      setPhoneDraft(normalized);
      setOtp("");
      setEmailHint(res.email_hint || "");
      const now = Date.now();
      const ttlMs =
        typeof res.expires_in === "number" && res.expires_in > 0
          ? res.expires_in * 1000
          : OTP_TTL_MS;
      const resendMs =
        typeof res.resend_in === "number" && res.resend_in > 0
          ? res.resend_in * 1000
          : RESEND_COOLDOWN_MS;
      setExpiresAt(now + ttlMs);
      setMsLeft(ttlMs);
      setResendAt(now + resendMs);
      setResendMsLeft(resendMs);
      setStep("otp");
    } catch (e) {
      if (isApiError(e) && e.fields.phone) {
        setPhoneError(e.fields.phone);
      } else {
        setFormError(errorMessage(e, "Could not send verification code"));
      }
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? otp).trim();
    if (!/^\d{6}$/.test(code)) {
      setOtpError("Enter the 6-digit code from your email");
      return;
    }
    if (otpSubmittingRef.current || busy) return;
    otpSubmittingRef.current = true;
    setBusy(true);
    setOtpError("");
    setFormError("");
    Keyboard.dismiss();
    try {
      const phone = normalizePkMobile(phoneDraft);
      await updatePhone(phone, code);
      resetLocal();
      onSuccess?.(phone);
      onClose();
    } catch (e) {
      if (isApiError(e) && e.fields.otp) {
        setOtpError(e.fields.otp);
      } else if (isApiError(e) && e.fields.phone) {
        setPhoneError(e.fields.phone);
        setStep("phone");
      } else {
        setOtpError(errorMessage(e, "Could not verify code"));
      }
      requestAnimationFrame(() => focusOtpCell(5));
    } finally {
      otpSubmittingRef.current = false;
      setBusy(false);
    }
  };

  const canResend = resendMsLeft <= 0 && !busy;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable style={styles.backdrop} onPress={handleClose} />
        <View
          style={[
            styles.card,
            {
              paddingBottom: Math.max(insets.bottom, 16) + 8,
              marginBottom: Platform.OS === "android" ? keyboardPad : 0,
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>
              {step === "otp"
                ? "Verify code"
                : hasPhone
                  ? titleEdit
                  : titleAdd}
            </Text>
            <Pressable onPress={handleClose} accessibilityLabel="Close">
              <X size={20} color="#3A2018" />
            </Pressable>
          </View>

          {step === "phone" ? (
            <>
              <Text style={styles.copy}>
                {hasPhone
                  ? "Enter the new number. We’ll email a 6-digit code to confirm before updating your account."
                  : "Enter your mobile number. We’ll email a 6-digit code to confirm before saving."}
              </Text>
              <TextInput
                style={[styles.input, phoneError ? styles.inputError : null]}
                placeholder="03#########"
                placeholderTextColor="#806D63"
                keyboardType="phone-pad"
                value={phoneDraft}
                onChangeText={(t) => {
                  setPhoneDraft(normalizePkMobile(t));
                  setPhoneError("");
                  setFormError("");
                }}
                editable={!busy}
                maxLength={11}
                autoComplete="tel"
                autoFocus
              />
              {phoneError ? (
                <Text style={styles.fieldError}>{phoneError}</Text>
              ) : null}
              {formError ? (
                <Text style={styles.fieldError}>{formError}</Text>
              ) : null}
              <Pressable
                style={[styles.primaryBtn, busy && styles.primaryDisabled]}
                disabled={busy}
                onPress={() => void sendCode()}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    Send verification code
                  </Text>
                )}
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.copy}>
                Enter the 6-digit code we sent
                {emailHint ? ` to ${emailHint}` : " to your email"}. This
                confirms your new number{" "}
                <Text style={styles.copyEm}>{phoneDraft}</Text>.
              </Text>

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
                        key={`phone-otp-${i}`}
                        ref={(el) => {
                          otpCellRefs.current[i] = el;
                        }}
                        style={[
                          styles.otpBox,
                          active && styles.otpBoxActive,
                          otpError ? styles.otpBoxError : null,
                        ]}
                        value={digit}
                        editable={!busy}
                        keyboardType="number-pad"
                        inputMode="numeric"
                        maxLength={1}
                        selectTextOnFocus
                        showSoftInputOnFocus
                        autoFocus={i === 0}
                        importantForAutofill={i === 0 ? "yes" : "no"}
                        autoComplete={i === 0 ? "sms-otp" : "off"}
                        textContentType={i === 0 ? "oneTimeCode" : "none"}
                        blurOnSubmit={false}
                        contextMenuHidden
                        underlineColorAndroid="transparent"
                        onFocus={() => setOtpFocusIndex(i)}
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
                          setOtpError("");
                          setFormError("");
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
                          if (next.length === 6 && /^\d{6}$/.test(next)) {
                            void submitOtp(next);
                          }
                        }}
                      />
                    );
                  })}
                </View>
              </View>

              {otpError ? (
                <Text style={styles.fieldError}>{otpError}</Text>
              ) : null}
              {formError ? (
                <Text style={styles.fieldError}>{formError}</Text>
              ) : null}

              {expiresAt != null ? (
                <Text
                  style={[
                    styles.timer,
                    msLeft <= 60_000 && styles.timerUrgent,
                  ]}
                >
                  Code expires in {formatCountdown(msLeft)}
                </Text>
              ) : null}

              <Pressable
                style={[styles.primaryBtn, busy && styles.primaryDisabled]}
                disabled={busy}
                onPress={() => void submitOtp()}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {placeAfterSave
                      ? "Verify & place order"
                      : "Verify & save"}
                  </Text>
                )}
              </Pressable>

              <View style={styles.footerRow}>
                <Pressable
                  disabled={!canResend}
                  onPress={() => void sendCode()}
                  hitSlop={8}
                >
                  <Text
                    style={[
                      styles.footerLink,
                      !canResend && styles.footerLinkMuted,
                    ]}
                  >
                    {canResend
                      ? "Resend code"
                      : `Resend in ${formatCountdown(resendMsLeft)}`}
                  </Text>
                </Pressable>
                <Pressable
                  disabled={busy}
                  onPress={() => {
                    setStep("phone");
                    setOtp("");
                    setOtpError("");
                    void cancelPhoneChange();
                  }}
                  hitSlop={8}
                >
                  <Text style={styles.footerLink}>Change number</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(43, 26, 21, 0.4)",
  },
  card: {
    backgroundColor: "#FFFCF7",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E9DED5",
    marginBottom: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: "#2B1A15",
    letterSpacing: -0.3,
  },
  copy: {
    fontSize: 13,
    lineHeight: 19,
    color: "#806D63",
    fontWeight: "500",
    marginBottom: 14,
  },
  copyEm: {
    color: "#3A2018",
    fontWeight: "800",
  },
  input: {
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: "#2B1A15",
    fontSize: 15,
    fontWeight: "600",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  inputError: {
    borderColor: "#D9362B",
  },
  fieldError: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: "700",
    color: "#D9362B",
  },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: "#3A2018",
    borderRadius: 14,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  otpWrap: {
    marginTop: 4,
  },
  otpBoxes: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  otpBox: {
    flex: 1,
    aspectRatio: 0.85,
    maxHeight: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E9DED5",
    backgroundColor: "#FFFFFF",
    textAlign: "center",
    fontSize: 20,
    fontWeight: "800",
    color: "#2B1A15",
    paddingVertical: 0,
  },
  otpBoxActive: {
    borderColor: "#D9A51C",
    backgroundColor: "#FFFCF7",
  },
  otpBoxError: {
    borderColor: "#D9362B",
  },
  timer: {
    marginTop: 12,
    fontSize: 12,
    fontWeight: "700",
    color: "#806D63",
    textAlign: "center",
  },
  timerUrgent: {
    color: "#D9362B",
  },
  footerRow: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerLink: {
    fontSize: 12,
    fontWeight: "800",
    color: "#D9A51C",
  },
  footerLinkMuted: {
    color: "#806D63",
    fontWeight: "600",
  },
});
