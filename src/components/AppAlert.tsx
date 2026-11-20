import React from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAlertStore } from "@/stores/useAlertStore";

export default function AppAlert() {
  const visible = useAlertStore((s) => s.visible);
  const title = useAlertStore((s) => s.title);
  const message = useAlertStore((s) => s.message);
  const hide = useAlertStore((s) => s.hide);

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
          <Pressable
            onPress={hide}
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>OK</Text>
          </Pressable>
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
  button: {
    alignSelf: "stretch",
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  buttonPressed: {
    backgroundColor: "#2B1A15",
    opacity: 0.92,
  },
  buttonText: {
    color: "#FFFCF7",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
});
