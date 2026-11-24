import React from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAlertStore, type AlertAction } from "@/stores/useAlertStore";

export default function AppAlert() {
  const visible = useAlertStore((s) => s.visible);
  const title = useAlertStore((s) => s.title);
  const message = useAlertStore((s) => s.message);
  const actions = useAlertStore((s) => s.actions);
  const hide = useAlertStore((s) => s.hide);

  const onAction = (action: AlertAction) => {
    if (action.onPress) action.onPress();
    else hide();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={hide}
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={hide} />
        <View style={styles.card}>
          <View style={styles.accentBar} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View
            style={[
              styles.actions,
              actions.length > 1 && styles.actionsRow,
            ]}
          >
            {actions.map((action) => {
              const variant = action.variant ?? "primary";
              return (
                <Pressable
                  key={action.label}
                  onPress={() => onAction(action)}
                  style={({ pressed }) => [
                    styles.button,
                    actions.length > 1 && styles.buttonFlex,
                    variant === "ghost" && styles.buttonGhost,
                    variant === "danger" && styles.buttonDanger,
                    variant === "primary" && styles.buttonPrimary,
                    pressed && styles.buttonPressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.buttonText,
                      variant === "ghost" && styles.buttonTextGhost,
                      variant === "danger" && styles.buttonTextDanger,
                    ]}
                  >
                    {action.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(43, 26, 21, 0.45)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#FFFCF7",
    borderRadius: 22,
    paddingTop: 22,
    paddingBottom: 18,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: "#E9DED5",
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 16,
    overflow: "hidden",
  },
  accentBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: "#D9A51C",
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: "#3A2018",
    letterSpacing: 0.2,
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    color: "#806D63",
    marginBottom: 20,
  },
  actions: {
    gap: 10,
  },
  actionsRow: {
    flexDirection: "row",
  },
  button: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonFlex: {
    flex: 1,
  },
  buttonPrimary: {
    backgroundColor: "#3A2018",
  },
  buttonDanger: {
    backgroundColor: "#B42318",
  },
  buttonGhost: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#E0D4C8",
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonText: {
    color: "#FFFCF7",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  buttonTextGhost: {
    color: "#3A2018",
  },
  buttonTextDanger: {
    color: "#FFFCF7",
  },
});
