import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  Image,
  StyleSheet,
  Modal,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Search,
  Plus,
  Minus,
  X,
  Sparkles,
  ShoppingBag,
  Check,
} from "lucide-react-native";
import { useMenuStore } from "@/stores/useMenuStore";
import { useCartStore } from "@/stores/useCartStore";
import { resolveMenuImageUrl, resolveCategoryImageUrl } from "@/lib/menuImages";
import { StoreStatusBanner } from "@/components/StoreStatusBanner";
import { MenuItem, ItemModifier, CartItemModifier } from "@/types";

export default function MenuScreen() {
  const router = useRouter();
  const [selectedCatId, setSelectedCatId] = useState<number | "all">("all");
  const [search, setSearch] = useState("");
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedModifiers, setSelectedModifiers] = useState<CartItemModifier[]>([]);
  const [notes, setNotes] = useState("");

  const categories = useMenuStore((s) => s.categories);
  const menuItems = useMenuStore((s) => s.menuItems);
  const isLoading = useMenuStore((s) => s.isLoading);
  const error = useMenuStore((s) => s.error);
  const fetchMenu = useMenuStore((s) => s.fetchMenu);

  const addItem = useCartStore((s) => s.addItem);
  const itemCount = useCartStore((s) => s.getItemCount());

  useEffect(() => {
    void fetchMenu();
  }, [fetchMenu]);

  const filteredItems = (menuItems ?? []).filter((item) => {
    const matchesCat =
      selectedCatId === "all" || item.category_id === selectedCatId;
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase()) ||
      item.description.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesSearch;
  });

  /** Size / Pieces / Flavor are single-choice; extras stay multi-select */
  const isExclusiveGroup = (groupName: string) => {
    const g = groupName.toLowerCase();
    return (
      g === "size" ||
      g === "pieces" ||
      g === "flavor" ||
      g === "crust"
    );
  };

  const groupModifiers = (mods: ItemModifier[]) => {
    const groups = new Map<string, ItemModifier[]>();
    for (const mod of mods) {
      const list = groups.get(mod.group_name) ?? [];
      list.push(mod);
      groups.set(mod.group_name, list);
    }
    return Array.from(groups.entries());
  };

  const handleOpenCustomize = (item: MenuItem) => {
    setCustomizingItem(item);
    setQuantity(1);
    setNotes("");

    // Pre-select defaults (e.g. Medium / Regular) so one size is always chosen
    const defaults = (item.modifiers ?? [])
      .filter((m) => m.is_default)
      .map((m) => ({
        id: m.id,
        modifier_name: m.name,
        price_adjustment: m.price_adjustment,
      }));

    // If an exclusive group has no default, pick the first option
    const grouped = groupModifiers(item.modifiers ?? []);
    const withFallbacks = [...defaults];
    for (const [groupName, mods] of grouped) {
      if (!isExclusiveGroup(groupName)) continue;
      const hasPick = withFallbacks.some((s) =>
        mods.some((m) => m.id === s.id)
      );
      if (!hasPick && mods.length > 0) {
        const first = mods[0];
        withFallbacks.push({
          id: first.id,
          modifier_name: first.name,
          price_adjustment: first.price_adjustment,
        });
      }
    }
    setSelectedModifiers(withFallbacks);
  };

  const handleSelectModifier = (mod: ItemModifier) => {
    if (isExclusiveGroup(mod.group_name)) {
      // Radio: replace any other option from the same group
      setSelectedModifiers((prev) => {
        const withoutGroup = prev.filter((m) => {
          const original = customizingItem?.modifiers?.find((x) => x.id === m.id);
          return original?.group_name !== mod.group_name;
        });
        return [
          ...withoutGroup,
          {
            id: mod.id,
            modifier_name: mod.name,
            price_adjustment: mod.price_adjustment,
          },
        ];
      });
      return;
    }

    // Checkbox: toggle extras
    setSelectedModifiers((prev) => {
      const exists = prev.find((m) => m.id === mod.id);
      if (exists) return prev.filter((m) => m.id !== mod.id);
      return [
        ...prev,
        {
          id: mod.id,
          modifier_name: mod.name,
          price_adjustment: mod.price_adjustment,
        },
      ];
    });
  };

  const calculateCustomTotal = () => {
    if (!customizingItem) return 0;
    const modTotal = selectedModifiers.reduce(
      (acc, m) => acc + m.price_adjustment,
      0
    );
    return (customizingItem.price + modTotal) * quantity;
  };

  const formatModPrice = (mod: ItemModifier) => {
    if (!customizingItem) return "";
    if (isExclusiveGroup(mod.group_name)) {
      const total = customizingItem.price + mod.price_adjustment;
      return `Rs. ${total}`;
    }
    if (mod.price_adjustment === 0) return "Included";
    return `+Rs. ${mod.price_adjustment}`;
  };

  const handleAddToCart = () => {
    if (!customizingItem) return;
    addItem(customizingItem, selectedModifiers, quantity, notes);
    setCustomizingItem(null);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Menu & Gourmet Recipes</Text>
          <Text style={styles.subtitle}>Foodie's Lounge pizza, fries & rolls</Text>
        </View>
        <Pressable
          style={styles.cartBtn}
          onPress={() => router.push("/cart")}
        >
          <ShoppingBag size={18} color="#3A2018" />
          {itemCount > 0 && (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{itemCount}</Text>
            </View>
          )}
        </Pressable>
      </View>

      <StoreStatusBanner compact />

      {/* Search Input */}
      <View style={styles.searchBar}>
        <Search size={16} color="#806D63" />
        <TextInput
          placeholder="Search items, ingredients, toppings..."
          placeholderTextColor="#806D63"
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
        />
      </View>

      {/* Categories — same image + label style as Home */}
      <View style={styles.categoriesContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesRow}
        >
          <Pressable
            style={styles.categoryCard}
            onPress={() => setSelectedCatId("all")}
          >
            <View
              style={[
                styles.categoryImage,
                styles.categoryAllThumb,
                selectedCatId === "all" && styles.categoryImageSelected,
              ]}
            >
              <Text style={styles.categoryAllText}>All</Text>
            </View>
            <Text
              style={[
                styles.categoryName,
                selectedCatId === "all" && styles.categoryNameSelected,
              ]}
              numberOfLines={1}
            >
              All ({menuItems.length})
            </Text>
          </Pressable>

          {(categories ?? []).map((cat) => {
            const isSelected = selectedCatId === cat.id;
            const uri = resolveCategoryImageUrl(cat);
            return (
              <Pressable
                key={cat.id}
                style={styles.categoryCard}
                onPress={() => setSelectedCatId(cat.id)}
              >
                <Image
                  source={{ uri }}
                  style={[
                    styles.categoryImage,
                    isSelected && styles.categoryImageSelected,
                  ]}
                  resizeMode="cover"
                />
                <Text
                  style={[
                    styles.categoryName,
                    isSelected && styles.categoryNameSelected,
                  ]}
                  numberOfLines={1}
                >
                  {cat.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Menu Items List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {isLoading && menuItems.length === 0 ? (
          <View style={styles.statusBox}>
            <ActivityIndicator color="#3A2018" />
            <Text style={styles.statusText}>Loading menu…</Text>
          </View>
        ) : error && menuItems.length === 0 ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusError}>{error}</Text>
            <Pressable
              style={styles.retryButton}
              onPress={() => void fetchMenu({ force: true })}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        ) : filteredItems.length === 0 ? (
          <View style={styles.statusBox}>
            <Text style={styles.statusText}>
              {menuItems.length === 0
                ? "Menu is empty. Publish items from the admin panel."
                : "No items match your search."}
            </Text>
          </View>
        ) : (
          <View style={styles.itemsGrid}>
            {filteredItems.map((item) => (
              <Pressable
                key={item.id}
                style={styles.itemCard}
                onPress={() => handleOpenCustomize(item)}
              >
                <Image
                  source={{
                    uri: resolveMenuImageUrl(item, categories ?? []),
                  }}
                  style={styles.itemImage}
                />
                <View style={styles.itemDetails}>
                  <View style={styles.itemHeader}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.is_featured && (
                      <View style={styles.featuredTag}>
                        <Sparkles size={10} color="#D9A51C" />
                        <Text style={styles.featuredTagText}>Chef Choice</Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.itemDesc} numberOfLines={2}>
                    {item.description}
                  </Text>

                  <View style={styles.itemFooter}>
                    <Text style={styles.itemPrice}>Rs. {item.price}</Text>

                    <Pressable
                      style={styles.customizeBtn}
                      onPress={() => handleOpenCustomize(item)}
                    >
                      <Plus size={14} color="#FFFFFF" strokeWidth={3} />
                      <Text style={styles.customizeBtnText}>Add</Text>
                    </Pressable>
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Item Customizer Modal */}
      {customizingItem && (
        <Modal
          visible={!!customizingItem}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setCustomizingItem(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              {/* Modal Header */}
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{customizingItem.name}</Text>
                <Pressable
                  style={styles.closeBtn}
                  onPress={() => setCustomizingItem(null)}
                >
                  <X size={18} color="#806D63" />
                </Pressable>
              </View>

              <ScrollView
                style={styles.modalBody}
                showsVerticalScrollIndicator={false}
              >
                <Image
                  source={{
                    uri: resolveMenuImageUrl(
                      customizingItem,
                      categories ?? []
                    ),
                  }}
                  style={styles.modalImage}
                />
                <Text style={styles.modalDesc}>
                  {customizingItem.description}
                </Text>

                {/* Modifiers Builder — grouped; Size/Pieces/Flavor are single-select */}
                {customizingItem.modifiers &&
                  customizingItem.modifiers.length > 0 && (
                    <View style={styles.modifiersSection}>
                      {groupModifiers(customizingItem.modifiers).map(
                        ([groupName, mods]) => {
                          const exclusive = isExclusiveGroup(groupName);
                          return (
                            <View key={groupName} style={styles.modGroup}>
                              <Text style={styles.modSectionTitle}>
                                {groupName.toUpperCase()}
                                {exclusive ? " — CHOOSE ONE" : ""}
                              </Text>
                              {mods.map((mod) => {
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
                                          exclusive
                                            ? styles.radio
                                            : styles.checkbox,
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
                                      <Text style={styles.modName}>
                                        {mod.name}
                                      </Text>
                                    </View>
                                    <Text style={styles.modPrice}>
                                      {formatModPrice(mod)}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          );
                        }
                      )}
                    </View>
                  )}

                {/* Special Instructions Note */}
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

              {/* Modal Footer / Add Button */}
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
                  onPress={handleAddToCart}
                >
                  <Text style={styles.addToCartSubmitText}>
                    Add to Cart • Rs. {calculateCustomTotal()}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFCF7",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 18,
    fontWeight: "900",
    color: "#3A2018",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 2,
  },
  cartBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  cartBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: "#D9362B",
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  cartBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
  },
  searchBar: {
    marginHorizontal: 16,
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: "#2B1A15",
    fontSize: 12,
  },
  categoriesContainer: {
    marginTop: 12,
  },
  categoriesRow: {
    paddingHorizontal: 16,
    gap: 12,
  },
  categoryCard: {
    width: 84,
    alignItems: "center",
  },
  categoryImage: {
    width: 68,
    height: 68,
    borderRadius: 18,
    marginBottom: 6,
    backgroundColor: "#F5EDE4",
    resizeMode: "cover",
  },
  categoryImageSelected: {
    borderWidth: 2,
    borderColor: "#3A2018",
  },
  categoryAllThumb: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#3A2018",
  },
  categoryAllText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  categoryName: {
    fontSize: 11,
    fontWeight: "600",
    color: "#806D63",
    textAlign: "center",
    width: 84,
    lineHeight: 14,
  },
  categoryNameSelected: {
    color: "#3A2018",
    fontWeight: "800",
  },
  scroll: {
    flex: 1,
    marginTop: 12,
  },
  scrollContent: {
    paddingBottom: 110,
    paddingHorizontal: 16,
  },
  statusBox: {
    paddingVertical: 40,
    paddingHorizontal: 20,
    alignItems: "center",
    gap: 12,
  },
  statusText: {
    fontSize: 12,
    color: "#806D63",
    textAlign: "center",
  },
  statusError: {
    fontSize: 12,
    color: "#D9362B",
    textAlign: "center",
    fontWeight: "600",
  },
  retryButton: {
    backgroundColor: "#3A2018",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  retryButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  itemsGrid: {
    gap: 12,
  },
  itemCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 22,
    padding: 10,
    gap: 12,
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  itemImage: {
    width: 90,
    height: 90,
    borderRadius: 20,
    backgroundColor: "#F5EDE4",
  },
  itemDetails: {
    flex: 1,
    justifyContent: "space-between",
  },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  itemName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
    flex: 1,
  },
  featuredTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(217, 165, 28, 0.15)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  featuredTagText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#D9A51C",
  },
  itemDesc: {
    fontSize: 11,
    color: "#806D63",
    lineHeight: 14,
    marginVertical: 4,
  },
  itemFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  itemPrice: {
    fontSize: 14,
    fontWeight: "800",
    color: "#3A2018",
  },
  customizeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#3A2018",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  customizeBtnText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#FFFFFF",
  },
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
    maxHeight: "85%",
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
    padding: 16,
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
  },
  modPrice: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3A2018",
  },
  instructionsSection: {
    marginBottom: 20,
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
    gap: 12,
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
