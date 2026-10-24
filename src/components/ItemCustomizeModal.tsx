import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  Image,
  StyleSheet,
  Modal,
  useWindowDimensions,
} from "react-native";
import { Check, Minus, Plus, X } from "lucide-react-native";
import { Category, CartItemModifier, ItemModifier, MenuItem } from "@/types";
import { resolveMenuImageUrl } from "@/lib/menuImages";
import { useMenuStore } from "@/stores/useMenuStore";

type Props = {
  item: MenuItem | null;
  categories: Category[];
  onClose: () => void;
  onAdd: (
    item: MenuItem,
    modifiers: CartItemModifier[],
    quantity: number,
    notes: string
  ) => void;
  /** Prefill when editing an existing cart line */
  initialModifiers?: CartItemModifier[];
  initialQuantity?: number;
  initialNotes?: string;
  submitLabel?: string;
};

function isExclusiveGroup(groupName: string) {
  const g = groupName.toLowerCase().trim();
  return (
    g === "size" ||
    g === "pieces" ||
    g === "flavor" ||
    g === "flavour" ||
    g === "crust"
  );
}

function availableModifiers(item: MenuItem): ItemModifier[] {
  return [...(item.modifiers ?? [])]
    .filter((m) => m.is_available !== false)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
}

function groupModifiers(mods: ItemModifier[]) {
  const groups = new Map<string, ItemModifier[]>();
  for (const mod of mods) {
    const key = (mod.group_name || "Options").trim() || "Options";
    const list = groups.get(key) ?? [];
    list.push(mod);
    groups.set(key, list);
  }
  return Array.from(groups.entries());
}

function buildDefaultModifiers(mods: ItemModifier[]): CartItemModifier[] {
  const defaults = mods
    .filter((m) => m.is_default)
    .map((m) => ({
      id: m.id,
      modifier_name: m.name,
      price_adjustment: Number(m.price_adjustment) || 0,
    }));

  const grouped = groupModifiers(mods);
  const withFallbacks = [...defaults];
  for (const [groupName, groupMods] of grouped) {
    if (!isExclusiveGroup(groupName)) continue;
    const hasPick = withFallbacks.some((s) =>
      groupMods.some((m) => m.id === s.id)
    );
    if (!hasPick && groupMods.length > 0) {
      const first = groupMods[0];
      withFallbacks.push({
        id: first.id,
        modifier_name: first.name,
        price_adjustment: Number(first.price_adjustment) || 0,
      });
    }
  }
  return withFallbacks;
}

export function ItemCustomizeModal({
  item,
  categories,
  onClose,
  onAdd,
  initialModifiers,
  initialQuantity,
  initialNotes,
  submitLabel,
}: Props) {
  const { height: windowHeight } = useWindowDimensions();
  const storeItems = useMenuStore((s) => s.menuItems);

  // Always prefer the catalog copy so modifiers (Size / Flavor / Pieces) are present
  const fullItem = useMemo(() => {
    if (!item) return null;
    const fromStore = storeItems.find((i) => i.id === item.id);
    if (!fromStore) return item;
    const storeMods = fromStore.modifiers?.length ?? 0;
    const passedMods = item.modifiers?.length ?? 0;
    return storeMods >= passedMods
      ? fromStore
      : {
          ...fromStore,
          ...item,
          modifiers: fromStore.modifiers?.length
            ? fromStore.modifiers
            : item.modifiers,
        };
  }, [item, storeItems]);

  const mods = useMemo(
    () => (fullItem ? availableModifiers(fullItem) : []),
    [fullItem]
  );

  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [selectedModifiers, setSelectedModifiers] = useState<CartItemModifier[]>(
    []
  );

  useEffect(() => {
    if (!fullItem) return;
    setQuantity(initialQuantity && initialQuantity > 0 ? initialQuantity : 1);
    setNotes(initialNotes ?? "");
    if (initialModifiers && initialModifiers.length > 0) {
      setSelectedModifiers(
        initialModifiers.map((m) => ({
          id: m.id,
          modifier_name: m.modifier_name,
          price_adjustment: Number(m.price_adjustment) || 0,
        }))
      );
    } else {
      setSelectedModifiers(buildDefaultModifiers(availableModifiers(fullItem)));
    }
  }, [fullItem, initialModifiers, initialQuantity, initialNotes]);

  if (!fullItem) return null;

  const handleSelectModifier = (mod: ItemModifier) => {
    if (isExclusiveGroup(mod.group_name || "")) {
      setSelectedModifiers((prev) => {
        const withoutGroup = prev.filter((m) => {
          const original = mods.find((x) => x.id === m.id);
          return original?.group_name !== mod.group_name;
        });
        return [
          ...withoutGroup,
          {
            id: mod.id,
            modifier_name: mod.name,
            price_adjustment: Number(mod.price_adjustment) || 0,
          },
        ];
      });
      return;
    }

    setSelectedModifiers((prev) => {
      const exists = prev.find((m) => m.id === mod.id);
      if (exists) return prev.filter((m) => m.id !== mod.id);
      return [
        ...prev,
        {
          id: mod.id,
          modifier_name: mod.name,
          price_adjustment: Number(mod.price_adjustment) || 0,
        },
      ];
    });
  };

  const modTotal = selectedModifiers.reduce(
    (acc, m) => acc + m.price_adjustment,
    0
  );
  const total = (fullItem.price + modTotal) * quantity;

  const formatModPrice = (mod: ItemModifier) => {
    const adj = Number(mod.price_adjustment) || 0;
    if (isExclusiveGroup(mod.group_name || "")) {
      return `Rs. ${fullItem.price + adj}`;
    }
    if (adj === 0) return "Included";
    return `+Rs. ${adj}`;
  };

  const scrollMaxHeight = Math.round(windowHeight * 0.55);

  return (
    <Modal
      visible={!!fullItem}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContainer, { maxHeight: windowHeight * 0.9 }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{fullItem.name}</Text>
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <X size={18} color="#806D63" />
            </Pressable>
          </View>

          <ScrollView
            style={[styles.modalBody, { maxHeight: scrollMaxHeight }]}
            contentContainerStyle={styles.modalBodyContent}
            showsVerticalScrollIndicator
            bounces
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
          >
            <Image
              source={{ uri: resolveMenuImageUrl(fullItem, categories) }}
              style={styles.modalImage}
            />
            {!!fullItem.description && (
              <Text style={styles.modalDesc}>{fullItem.description}</Text>
            )}

            {mods.length > 0 ? (
              <View style={styles.modifiersSection}>
                {groupModifiers(mods).map(([groupName, groupMods]) => {
                  const exclusive = isExclusiveGroup(groupName);
                  return (
                    <View key={groupName} style={styles.modGroup}>
                      <Text style={styles.modSectionTitle}>
                        {groupName.toUpperCase()}
                        {exclusive ? " — CHOOSE ONE" : ""}
                      </Text>
                      {groupMods.map((mod) => {
                        const isSelected = selectedModifiers.some(
                          (m) => m.id === mod.id
                        );
                        return (
                          <Pressable
                            key={mod.id}
                            style={[
                              styles.modRow,
                              isSelected && styles.modRowSelected,
                            ]}
                            onPress={() => handleSelectModifier(mod)}
                          >
                            <View style={styles.modLeft}>
                              <View
                                style={[
                                  exclusive ? styles.radio : styles.checkbox,
                                  isSelected &&
                                    (exclusive
                                      ? styles.radioActive
                                      : styles.checkboxActive),
                                ]}
                              >
                                {isSelected &&
                                  (exclusive ? (
                                    <View style={styles.radioDot} />
                                  ) : (
                                    <Check
                                      size={12}
                                      color="#FFFFFF"
                                      strokeWidth={3}
                                    />
                                  ))}
                              </View>
                              <Text style={styles.modName}>{mod.name}</Text>
                            </View>
                            <Text style={styles.modPrice}>
                              {formatModPrice(mod)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  );
                })}
              </View>
            ) : null}

            <View style={styles.instructionsSection}>
              <Text style={styles.instructionsLabel}>
                Special Instructions (Optional)
              </Text>
              <TextInput
                placeholder="e.g. Extra napkins, sauce on the side..."
                placeholderTextColor="#806D63"
                value={notes}
                onChangeText={setNotes}
                style={styles.instructionsInput}
              />
            </View>
          </ScrollView>

          <View style={styles.modalFooter}>
            <View style={styles.quantityPicker}>
              <Pressable
                style={styles.qtyBtn}
                onPress={() => setQuantity(Math.max(1, quantity - 1))}
              >
                <Minus size={14} color="#3A2018" />
              </Pressable>
              <Text style={styles.qtyText}>{quantity}</Text>
              <Pressable
                style={styles.qtyBtn}
                onPress={() => setQuantity(quantity + 1)}
              >
                <Plus size={14} color="#3A2018" />
              </Pressable>
            </View>

            <Pressable
              style={styles.addToCartSubmit}
              onPress={() =>
                onAdd(fullItem, selectedModifiers, quantity, notes)
              }
            >
              <Text style={styles.addToCartSubmitText}>
                {submitLabel
                  ? `${submitLabel} • Rs. ${total}`
                  : `Add to Cart • Rs. ${total}`}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(43, 26, 21, 0.45)",
    justifyContent: "flex-end",
  },
  modalContainer: {
    backgroundColor: "#FFFCF7",
    borderColor: "#E9DED5",
    borderTopWidth: 1,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#3A2018",
    flex: 1,
    paddingRight: 12,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalBodyContent: {
    padding: 16,
    paddingBottom: 8,
  },
  modalImage: {
    width: "100%",
    height: 160,
    borderRadius: 20,
    marginBottom: 12,
  },
  modalDesc: {
    fontSize: 12,
    color: "#806D63",
    lineHeight: 18,
    marginBottom: 16,
  },
  modifiersSection: {
    marginBottom: 16,
    gap: 14,
  },
  modGroup: {
    marginBottom: 4,
  },
  modSectionTitle: {
    fontSize: 11,
    fontWeight: "900",
    color: "#D9A51C",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  modRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    marginBottom: 6,
    borderColor: "#E9DED5",
    borderWidth: 1,
  },
  modRowSelected: {
    borderColor: "#3A2018",
    backgroundColor: "rgba(58, 32, 24, 0.06)",
  },
  modLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    paddingRight: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#806D63",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#806D63",
    alignItems: "center",
    justifyContent: "center",
  },
  radioActive: {
    borderColor: "#3A2018",
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#3A2018",
  },
  modName: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2B1A15",
    flexShrink: 1,
  },
  modPrice: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3A2018",
  },
  instructionsSection: {
    marginBottom: 12,
  },
  instructionsLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#806D63",
    marginBottom: 6,
  },
  instructionsInput: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    fontSize: 12,
    color: "#2B1A15",
  },
  modalFooter: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: "#E9DED5",
  },
  quantityPicker: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 8,
  },
  qtyBtn: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
    minWidth: 18,
    textAlign: "center",
  },
  addToCartSubmit: {
    flex: 1,
    backgroundColor: "#3A2018",
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  addToCartSubmitText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },
});
