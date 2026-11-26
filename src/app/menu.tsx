import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  Pressable,
  Image,
  StyleSheet,
  RefreshControl,
  Modal,
  type GestureResponderEvent,
  type ListRenderItemInfo,
} from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Plus,
  Sparkles,
  ShoppingBag,
  Clock,
  Heart,
  Flame,
  X,
  SlidersHorizontal,
  Check,
} from "lucide-react-native";
import { useMenuStore } from "@/stores/useMenuStore";
import { useCartStore } from "@/stores/useCartStore";
import { useFavoritesStore } from "@/stores/useFavoritesStore";
import { usePrefsStore, type MenuFilter } from "@/stores/usePrefsStore";
import { resolveMenuImageUrl, resolveCategoryImageUrl } from "@/lib/menuImages";
import { StoreStatusBanner } from "@/components/StoreStatusBanner";
import { FavoriteButton } from "@/components/FavoriteButton";
import { HomeSearch, HomeSearchButton } from "@/components/HomeSearch";
import { MenuSkeletonList } from "@/components/Skeleton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenTransition } from "@/components/ScreenTransition";
import { ItemCustomizeModal } from "@/components/ItemCustomizeModal";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
  AddToCartFlyOverlay,
  measureCenter,
  type CartFly,
} from "@/components/AddToCartFly";
import { CartItemModifier, Category, MenuItem } from "@/types";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type MenuItemRowProps = {
  item: MenuItem;
  index: number;
  /** Bumps when filter/category/search changes so the list re-enters. */
  animKey: string;
  categories: Category[];
  onOpen: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem, event?: GestureResponderEvent) => void;
};

function MenuItemRow({
  item,
  index,
  animKey,
  categories,
  onOpen,
  onQuickAdd,
}: MenuItemRowProps) {
  const progress = useSharedValue(0);
  const press = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    // First screenful staggers; items revealed while scrolling pop in immediately.
    const delay = index < 10 ? index * 55 : 0;
    progress.value = withDelay(
      delay,
      withSpring(1, { damping: 16, stiffness: 150, mass: 0.85 })
    );
  }, [item.id, animKey, index, progress]);

  const enterStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: interpolate(p, [0, 1], [0, 1]),
      transform: [
        { translateY: interpolate(p, [0, 1], [28, 0]) },
        { scale: interpolate(p, [0, 1], [0.94, 1]) },
      ],
    };
  });

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(press.value, [0, 1], [1, 0.972]) }],
  }));

  return (
    <Animated.View style={[styles.itemCardWrap, enterStyle]}>
      <AnimatedPressable
        style={[styles.itemCard, pressStyle]}
        onPress={() => onOpen(item)}
        onPressIn={() => {
          press.value = withTiming(1, {
            duration: 110,
            easing: Easing.out(Easing.quad),
          });
        }}
        onPressOut={() => {
          press.value = withSpring(0, { damping: 16, stiffness: 220 });
        }}
      >
        <View style={styles.itemImageWrap}>
          <Image
            source={{
              uri: resolveMenuImageUrl(item, categories ?? []),
            }}
            style={styles.itemImage}
          />
          <View style={styles.favAbsolute}>
            <FavoriteButton itemId={item.id} size={16} />
          </View>
          <View style={styles.prepBadge}>
            <Clock size={10} color="#3A2018" />
            <Text style={styles.prepBadgeText}>{item.prep_time_minutes}m</Text>
          </View>
        </View>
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
              onPress={(e) => onQuickAdd(item, e)}
            >
              <Plus size={14} color="#FFFFFF" strokeWidth={3} />
              <Text style={styles.customizeBtnText}>Add</Text>
            </Pressable>
          </View>
        </View>
      </AnimatedPressable>
    </Animated.View>
  );
}

const FILTERS: {
  id: MenuFilter;
  label: string;
  hint: string;
  icon?: typeof Sparkles;
}[] = [
  { id: "all", label: "All", hint: "Full menu" },
  {
    id: "featured",
    label: "Chef picks",
    hint: "House specials",
    icon: Sparkles,
  },
  { id: "favorites", label: "Saved", hint: "Your favourites", icon: Heart },
  { id: "fast", label: "Under 20m", hint: "Quick prep", icon: Clock },
  { id: "under500", label: "Under 500", hint: "Budget bites" },
  { id: "spicy", label: "Spicy", hint: "Heat lovers", icon: Flame },
];

export default function MenuScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { itemId: itemIdParam } = useLocalSearchParams<{ itemId?: string }>();
  const [selectedCatId, setSelectedCatId] = useState<number | "all">("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MenuFilter>("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [flights, setFlights] = useState<CartFly[]>([]);
  const cartRef = useRef<View>(null);
  const categoryScrollRef = useRef<ScrollView>(null);
  const categoryOffsets = useRef<Record<string, number>>({});

  const categories = useMenuStore((s) => s.categories);
  const menuItems = useMenuStore((s) => s.menuItems);
  const isLoading = useMenuStore((s) => s.isLoading);
  const hydrated = useMenuStore((s) => s.hydrated);
  const error = useMenuStore((s) => s.error);
  const fetchMenu = useMenuStore((s) => s.fetchMenu);
  const pendingCategoryId = useMenuStore((s) => s.pendingCategoryId);
  const setPendingCategoryId = useMenuStore((s) => s.setPendingCategoryId);

  const addItem = useCartStore((s) => s.addItem);
  const itemCount = useCartStore((s) => s.getItemCount());
  const favoriteIds = useFavoritesStore((s) => s.ids);
  const syncFavorites = useFavoritesStore((s) => s.syncFromServer);
  const addRecentSearch = usePrefsStore((s) => s.addRecentSearch);

  useEffect(() => {
    // Warm from cache immediately; network refresh is silent when cached.
    void fetchMenu();
  }, [fetchMenu]);

  const onPullRefresh = useCallback(async () => {
    await Promise.all([fetchMenu({ force: true }), syncFavorites()]);
  }, [fetchMenu, syncFavorites]);
  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  const listAnimKey = `${selectedCatId}-${filter}-${menuItems.length}`;

  const filteredItems = useMemo(() => {
    return (menuItems ?? []).filter((item) => {
      const matchesCat =
        selectedCatId === "all" || item.category_id === selectedCatId;

      let matchesFilter = true;
      if (filter === "featured") matchesFilter = item.is_featured;
      if (filter === "favorites") matchesFilter = favoriteIds.includes(item.id);
      if (filter === "under500") matchesFilter = item.price <= 500;
      if (filter === "fast") matchesFilter = item.prep_time_minutes <= 20;
      if (filter === "spicy") {
        matchesFilter =
          (item.tags || []).some((t) => /spicy|hot|chilli|chili/i.test(t)) ||
          /spicy|hot|chilli/i.test(item.name) ||
          /spicy|hot|chilli/i.test(item.description || "");
      }

      return matchesCat && matchesFilter;
    });
  }, [menuItems, selectedCatId, filter, favoriteIds]);

  const searchQuery = search.trim().toLowerCase();
  const searchResults =
    searchQuery.length >= 2
      ? (menuItems ?? []).filter(
          (i) =>
            i.name.toLowerCase().includes(searchQuery) ||
            (i.description || "").toLowerCase().includes(searchQuery) ||
            (i.tags || []).some((t) => t.toLowerCase().includes(searchQuery))
        )
      : [];

  const closeSearch = useCallback(() => {
    if (search.trim()) addRecentSearch(search);
    setSearchOpen(false);
    setSearch("");
  }, [addRecentSearch, search]);

  const handleOpenCustomize = useCallback((item: MenuItem) => {
    setCustomizingItem(item);
  }, []);

  const handleSearchSelect = useCallback(
    (item: MenuItem) => {
      closeSearch();
      handleOpenCustomize(item);
    },
    [closeSearch, handleOpenCustomize]
  );

  const scrollToCategory = useCallback((id: number | "all") => {
    const key = String(id);
    const x = categoryOffsets.current[key];
    if (typeof x !== "number") return;
    categoryScrollRef.current?.scrollTo({
      x: Math.max(0, x - 16),
      animated: true,
    });
  }, []);

  // Apply + highlight category when arriving from home category tap
  useEffect(() => {
    if (pendingCategoryId == null) return;
    const id = pendingCategoryId;
    const exists =
      (categories ?? []).length === 0 ||
      (categories ?? []).some((c) => c.id === id);
    if (!exists) return;
    setSelectedCatId(id);
    setFilter("all");
    setPendingCategoryId(null);
    // Wait a tick so layouts/offsets exist, then scroll chip into view
    const t = setTimeout(() => scrollToCategory(id), 80);
    return () => clearTimeout(t);
  }, [
    pendingCategoryId,
    categories,
    setPendingCategoryId,
    scrollToCategory,
  ]);

  // Open item customizer when arriving from home search (or deep link)
  useEffect(() => {
    const raw = Array.isArray(itemIdParam) ? itemIdParam[0] : itemIdParam;
    if (!raw || menuItems.length === 0) return;
    const id = Number(raw);
    if (!Number.isFinite(id)) return;
    const item = menuItems.find((i) => i.id === id);
    if (!item) return;
    handleOpenCustomize(item);
    router.setParams({ itemId: undefined });
  }, [itemIdParam, menuItems, router, handleOpenCustomize]);

  const launchFly = useCallback(
    async (item: MenuItem, fromX: number, fromY: number) => {
      const target = await measureCenter(cartRef);
      if (!target) return;
      setFlights((prev) => [
        ...prev,
        {
          id: `${item.id}-${Date.now()}`,
          imageUri: resolveMenuImageUrl(item, categories ?? []),
          fromX,
          fromY,
          toX: target.x,
          toY: target.y,
        },
      ]);
    },
    [categories]
  );

  const handleQuickAdd = useCallback(
    (item: MenuItem, event?: GestureResponderEvent) => {
      const { pageX, pageY } = event?.nativeEvent ?? {};
      // Items with modifiers open the sheet; plain items fly straight into cart
      if (item.modifiers && item.modifiers.length > 0) {
        handleOpenCustomize(item);
        return;
      }
      addItem(item, [], 1);
      if (typeof pageX === "number" && typeof pageY === "number") {
        void launchFly(item, pageX, pageY);
      }
    },
    [addItem, handleOpenCustomize, launchFly]
  );

  const handleCustomizeAdd = (
    item: MenuItem,
    modifiers: CartItemModifier[],
    quantity: number,
    notes: string
  ) => {
    addItem(item, modifiers, quantity, notes);
    setCustomizingItem(null);
    void (async () => {
      const target = await measureCenter(cartRef);
      if (!target) return;
      setFlights((prev) => [
        ...prev,
        {
          id: `${item.id}-${Date.now()}`,
          imageUri: resolveMenuImageUrl(item, categories ?? []),
          fromX: target.x,
          fromY: target.y + 160,
          toX: target.x,
          toY: target.y,
        },
      ]);
    })();
  };

  const showSkeleton =
    (!hydrated || isLoading) && menuItems.length === 0;

  const renderMenuItem = useCallback(
    ({ item, index }: ListRenderItemInfo<MenuItem>) => (
      <MenuItemRow
        item={item}
        index={index}
        animKey={listAnimKey}
        categories={categories ?? []}
        onOpen={handleOpenCustomize}
        onQuickAdd={handleQuickAdd}
      />
    ),
    [categories, handleOpenCustomize, handleQuickAdd, listAnimKey]
  );

  const listKeyExtractor = useCallback(
    (item: MenuItem) => String(item.id),
    []
  );

  const listEmpty = useMemo(() => {
    if (showSkeleton) return <MenuSkeletonList />;
    if (error && menuItems.length === 0) {
      return (
        <View style={styles.statusBox}>
          <Text style={styles.statusError}>{error}</Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => void fetchMenu({ force: true })}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.statusBox}>
        <Text style={styles.statusText}>
          {menuItems.length === 0
            ? "Menu is empty. Publish items from the admin panel."
            : filter === "favorites"
              ? "No saved dishes yet — tap the heart on any item."
              : "No items match your filters."}
        </Text>
      </View>
    );
  }, [showSkeleton, error, menuItems.length, filter, fetchMenu]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenTransition route="/menu">
      <ScreenHeader
        title="Menu"
        subtitle="Pizza, fries, rolls & more"
        showBack
        right={
          <View style={styles.headerActions}>
            <HomeSearchButton onPress={() => setSearchOpen(true)} />
            <Pressable
              style={[
                styles.filterButton,
                filter !== "all" && styles.filterButtonActive,
              ]}
              onPress={() => setFiltersOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Open filters"
            >
              <SlidersHorizontal
                size={16}
                color={filter !== "all" ? "#FFFFFF" : "#3A2018"}
              />
              {filter !== "all" && <View style={styles.filterButtonDot} />}
            </Pressable>
            <View ref={cartRef} collapsable={false}>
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
          </View>
        }
      />

      <StoreStatusBanner compact />

      {filter !== "all" && (
        <View style={styles.activeFilterBar}>
          <Text style={styles.activeFilterLabel}>
            {FILTERS.find((f) => f.id === filter)?.label ?? "Filtered"}
          </Text>
          <Pressable
            onPress={() => setFilter("all")}
            hitSlop={8}
            style={styles.activeFilterClear}
          >
            <Text style={styles.activeFilterClearText}>Clear</Text>
          </Pressable>
        </View>
      )}

      {/* Categories — image + label style */}
      <View style={styles.categoriesContainer}>
        <ScrollView
          ref={categoryScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesRow}
        >
          <Pressable
            style={styles.categoryCard}
            onLayout={(e) => {
              categoryOffsets.current.all = e.nativeEvent.layout.x;
            }}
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
                onLayout={(e) => {
                  categoryOffsets.current[String(cat.id)] =
                    e.nativeEvent.layout.x;
                }}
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
      <FlatList
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        data={
          showSkeleton || (error && menuItems.length === 0)
            ? []
            : filteredItems
        }
        extraData={listAnimKey}
        keyExtractor={listKeyExtractor}
        renderItem={renderMenuItem}
        ListEmptyComponent={listEmpty}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
        initialNumToRender={10}
        maxToRenderPerBatch={6}
        windowSize={9}
        // Keep rows mounted so enter animations play as you scroll.
        removeClippedSubviews={false}
        ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
      />

      <Modal
        visible={filtersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <View style={styles.filterModalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFiltersOpen(false)}
          />
          <View
            style={[
              styles.filterModalSheet,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}
          >
            <View style={styles.filterModalHandleWrap}>
              <View style={styles.filterModalHandle} />
            </View>

            <View style={styles.filterModalHeader}>
              <View style={styles.filterModalHeaderText}>
                <View style={styles.filterModalEyebrow}>
                  <SlidersHorizontal size={12} color="#D9A51C" />
                  <Text style={styles.filterModalEyebrowText}>Refine menu</Text>
                </View>
                <Text style={styles.filterModalTitle}>Filters</Text>
                <Text style={styles.filterModalSubtitle}>
                  Pick how you want to browse dishes
                </Text>
              </View>
              <Pressable
                style={styles.filterModalClose}
                onPress={() => setFiltersOpen(false)}
              >
                <X size={18} color="#806D63" />
              </Pressable>
            </View>

            <View style={styles.filterModalGrid}>
              {FILTERS.map((f) => {
                const active = filter === f.id;
                const Icon = f.icon;
                return (
                  <Pressable
                    key={f.id}
                    style={[
                      styles.filterModalCard,
                      active && styles.filterModalCardActive,
                    ]}
                    onPress={() => setFilter(f.id)}
                  >
                    <View
                      style={[
                        styles.filterModalIconWrap,
                        active && styles.filterModalIconWrapActive,
                      ]}
                    >
                      {Icon ? (
                        <Icon
                          size={20}
                          color={active ? "#FFFFFF" : "#3A2018"}
                          fill={
                            f.id === "favorites" && active
                              ? "#FFFFFF"
                              : "transparent"
                          }
                        />
                      ) : (
                        <Text
                          style={[
                            styles.filterThumbText,
                            active && styles.filterThumbTextActive,
                          ]}
                        >
                          {f.id === "under500" ? "Rs" : "All"}
                        </Text>
                      )}
                    </View>
                    <View style={styles.filterModalCardCopy}>
                      <Text
                        style={[
                          styles.filterModalCardTitle,
                          active && styles.filterModalCardTitleActive,
                        ]}
                        numberOfLines={1}
                      >
                        {f.label}
                      </Text>
                      <Text
                        style={[
                          styles.filterModalCardHint,
                          active && styles.filterModalCardHintActive,
                        ]}
                        numberOfLines={1}
                      >
                        {f.hint}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.filterModalCheck,
                        active && styles.filterModalCheckActive,
                      ]}
                    >
                      {active ? (
                        <Check size={12} color="#3A2018" strokeWidth={3} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.filterModalFooter}>
              <Pressable
                style={styles.filterModalSecondary}
                onPress={() => setFilter("all")}
              >
                <Text style={styles.filterModalSecondaryText}>Clear</Text>
              </Pressable>
              <Pressable
                style={styles.filterModalPrimary}
                onPress={() => setFiltersOpen(false)}
              >
                <Text style={styles.filterModalPrimaryText}>
                  {filter === "all"
                    ? "Show all dishes"
                    : `Apply · ${FILTERS.find((f) => f.id === filter)?.label}`}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <HomeSearch
        visible={searchOpen}
        query={search}
        onQueryChange={setSearch}
        onClose={closeSearch}
        results={searchResults}
        categories={categories ?? []}
        onAdd={(item, e) => handleQuickAdd(item, e)}
        onSelect={handleSearchSelect}
      />

      <ItemCustomizeModal
        item={customizingItem}
        categories={categories ?? []}
        onClose={() => setCustomizingItem(null)}
        onAdd={handleCustomizeAdd}
      />

      <AddToCartFlyOverlay
        flights={flights}
        onFlightEnd={(id) =>
          setFlights((prev) => prev.filter((f) => f.id !== id))
        }
      />
      </ScreenTransition>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFCF7",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cartBtn: {
    width: 40,
    height: 40,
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
  filterButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterButtonActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  filterButtonDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#D9A51C",
    borderWidth: 1.5,
    borderColor: "#3A2018",
  },
  activeFilterBar: {
    marginHorizontal: 16,
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(58, 32, 24, 0.06)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  activeFilterLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#3A2018",
  },
  activeFilterClear: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  activeFilterClearText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#D9A51C",
  },
  filterModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(43, 26, 21, 0.5)",
    justifyContent: "flex-end",
  },
  filterModalSheet: {
    backgroundColor: "#FFFCF7",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    borderColor: "#E9DED5",
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 18,
  },
  filterModalHandleWrap: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 4,
  },
  filterModalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E0D2C6",
  },
  filterModalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 14,
  },
  filterModalHeaderText: {
    flex: 1,
    paddingRight: 12,
    gap: 4,
  },
  filterModalEyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 2,
  },
  filterModalEyebrowText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#D9A51C",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  filterModalTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#3A2018",
    letterSpacing: -0.4,
  },
  filterModalSubtitle: {
    fontSize: 12,
    color: "#806D63",
    lineHeight: 16,
  },
  filterModalClose: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
    alignItems: "center",
    justifyContent: "center",
  },
  filterModalGrid: {
    paddingHorizontal: 16,
    gap: 10,
  },
  filterModalCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  filterModalCardActive: {
    backgroundColor: "rgba(58, 32, 24, 0.06)",
    borderColor: "#3A2018",
  },
  filterModalIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  filterModalIconWrapActive: {
    backgroundColor: "#3A2018",
  },
  filterModalCardCopy: {
    flex: 1,
    gap: 2,
  },
  filterModalCardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
  },
  filterModalCardTitleActive: {
    color: "#3A2018",
  },
  filterModalCardHint: {
    fontSize: 11,
    fontWeight: "500",
    color: "#806D63",
  },
  filterModalCardHintActive: {
    color: "#806D63",
  },
  filterModalCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#E0D2C6",
    alignItems: "center",
    justifyContent: "center",
  },
  filterModalCheckActive: {
    backgroundColor: "#D9A51C",
    borderColor: "#D9A51C",
  },
  filterModalFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  filterModalSecondary: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  filterModalSecondaryText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  filterModalPrimary: {
    flex: 1,
    backgroundColor: "#3A2018",
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  filterModalPrimaryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "900",
  },
  categoriesContainer: {
    marginTop: 8,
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
    paddingBottom: 100,
    paddingRight: 16,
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
  itemCardWrap: {
    width: "100%",
  },
  itemSeparator: {
    height: 12,
  },
  recentWrap: {
    paddingHorizontal: 16,
    marginTop: 4,
    marginBottom: 2,
  },
  recentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  recentLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#806D63",
  },
  recentClear: {
    fontSize: 10,
    fontWeight: "700",
    color: "#D9A51C",
  },
  recentRow: {
    gap: 6,
  },
  recentChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  recentChipText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#2B1A15",
  },
  filterThumb: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5EDE4",
  },
  filterThumbActive: {
    backgroundColor: "#3A2018",
  },
  filterThumbText: {
    color: "#3A2018",
    fontSize: 13,
    fontWeight: "800",
  },
  filterThumbTextActive: {
    color: "#FFFFFF",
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
  itemImageWrap: {
    position: "relative",
    width: 90,
    height: 90,
  },
  itemImage: {
    width: 90,
    height: 90,
    borderRadius: 20,
    backgroundColor: "#F5EDE4",
  },
  favAbsolute: {
    position: "absolute",
    top: 4,
    right: 4,
  },
  prepBadge: {
    position: "absolute",
    bottom: 4,
    left: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(255,252,247,0.95)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  prepBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#3A2018",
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
});
