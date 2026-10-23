import React, { useState } from "react";
import { Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { Heart } from "lucide-react-native";
import { useFavoritesStore } from "@/stores/useFavoritesStore";

type Props = {
  itemId: number;
  size?: number;
};

export function FavoriteButton({ itemId, size = 18 }: Props) {
  const ids = useFavoritesStore((s) => s.ids);
  const toggle = useFavoritesStore((s) => s.toggle);
  const active = ids.includes(itemId);
  const [busy, setBusy] = useState(false);

  return (
    <Pressable
      hitSlop={10}
      style={[styles.btn, active && styles.btnActive]}
      disabled={busy}
      onPress={() => {
        setBusy(true);
        void toggle(itemId).finally(() => setBusy(false));
      }}
      accessibilityLabel={active ? "Remove favorite" : "Save favorite"}
    >
      {busy ? (
        <ActivityIndicator size="small" color="#D9362B" />
      ) : (
        <Heart
          size={size}
          color={active ? "#D9362B" : "#806D63"}
          fill={active ? "#D9362B" : "transparent"}
          strokeWidth={2.4}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "rgba(255,252,247,0.92)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  btnActive: {
    backgroundColor: "rgba(217,54,43,0.1)",
    borderColor: "rgba(217,54,43,0.25)",
  },
});
