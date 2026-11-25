import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  StyleSheet,
  Linking,
  RefreshControl,
  type GestureResponderEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Clock,
  Sparkles,
  Plus,
  ShoppingBag,
  Star,
  ChevronRight,
  Globe,
  RotateCcw,
} from "lucide-react-native";
import { useMenuStore } from "@/stores/useMenuStore";
import { useCartStore } from "@/stores/useCartStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { useFavoritesStore } from "@/stores/useFavoritesStore";
import { useOrderStore } from "@/stores/useOrderStore";
import { TENANT } from "@/constants/tenant";
import { resolveMenuImageUrl, resolveCategoryImageUrl } from "@/lib/menuImages";
import {
  cityFromAddress,
  formatOperatingHours,
  shortRestaurantName,
} from "@/lib/restaurantDisplay";
import { StoreStatusBanner } from "@/components/StoreStatusBanner";
import { FavoriteButton } from "@/components/FavoriteButton";
import { FulfillmentBar } from "@/components/FulfillmentBar";
import { LiveVoucherBanner } from "@/components/LiveVoucherBanner";
import { HomeSearch, HomeSearchButton } from "@/components/HomeSearch";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenTransition } from "@/components/ScreenTransition";
import { HomeSkeleton } from "@/components/Skeleton";
import { ItemCustomizeModal } from "@/components/ItemCustomizeModal";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
  AddToCartFlyOverlay,
  measureCenter,
  type CartFly,
} from "@/components/AddToCartFly";
import { CartItemModifier, MenuItem } from "@/types";

import { getTenantLogo } from "@/constants/tenantLogo";

export default function HomeScreen() {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [voucherRefreshKey, setVoucherRefreshKey] = useState(0);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [flights, setFlights] = useState<CartFly[]>([]);
  const headerCartRef = useRef<View>(null);
  const floatingCartRef = useRef<View>(null);
  const addItem = useCartStore((s) => s.addItem);
  const itemCount = useCartStore((s) => s.getItemCount());
  const cartTotal = useCartStore((s) => s.getTotal());
  // Subscribe so cart totals recompute when delivery_fee / tax_rate arrive
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const logo = getTenantLogo(restaurant?.logo_url);
  const favoriteIds = useFavoritesStore((s) => s.ids);
  const pastOrders = useOrderStore((s) => s.pastOrders);
  const reorderToCart = useOrderStore((s) => s.reorderToCart);

  const categories = useMenuStore((s) => s.categories);
  const menuItems = useMenuStore((s) => s.menuItems);
  const isLoading = useMenuStore((s) => s.isLoading);
  const error = useMenuStore((s) => s.error);
  const fetchMenu = useMenuStore((s) => s.fetchMenu);
  const setPendingCategoryId = useMenuStore((s) => s.setPendingCategoryId);

  const customer = useAuthStore((s) => s.customer);
  const fetchMyOrders = useOrderStore((s) => s.fetchMyOrders);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);
  const syncFavorites = useFavoritesStore((s) => s.syncFromServer);

  useEffect(() => {
    void fetchMenu();
  }, [fetchMenu]);

  useEffect(() => {
    if (customer) void fetchMyOrders();
  }, [customer, fetchMyOrders]);

  const onPullRefresh = useCallback(async () => {
    await Promise.all([
      fetchMenu({ force: true }),
      fetchStatus({ force: true }),
      customer ? fetchMyOrders({ force: true }) : Promise.resolve(),
      syncFavorites(),
    ]);
    setVoucherRefreshKey((k) => k + 1);
  }, [customer, fetchMenu, fetchMyOrders, fetchStatus, syncFavorites]);

  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  const restaurantCity = cityFromAddress(restaurant?.address);
  const restaurantHours = formatOperatingHours(restaurant?.operating_hours);
  const restaurantShortName = shortRestaurantName(
    restaurant?.name || TENANT.displayName
  );
  const socialUrl = restaurant?.facebook_url || restaurant?.website;

  const featuredItems = (menuItems ?? []).filter((i) => i.is_featured);
  const favoriteItems = (menuItems ?? [])
    .filter((i) => favoriteIds.includes(i.id))
    .slice(0, 8);
  const popularItems = (menuItems ?? []).slice(0, 4);
  const lastOrder = pastOrders[0];

  const searchQuery = search.trim().toLowerCase();
  const searchResults =
    searchQuery.length >= 2
      ? (menuItems ?? []).filter(
          (i) =>
            i.name.toLowerCase().includes(searchQuery) ||
            (i.description || "").toLowerCase().includes(searchQuery)
        )
      : [];

  const resolveCartTarget = useCallback(async () => {
    const floating = await measureCenter(floatingCartRef);
    if (floating) return floating;
    return measureCenter(headerCartRef);
  }, []);

  const launchFly = useCallback(
    async (item: MenuItem, fromX: number, fromY: number) => {
      const target = await resolveCartTarget();
      if (!target) return;
      const id = `${item.id}-${Date.now()}`;
      setFlights((prev) => [
        ...prev,
        {
          id,
          imageUri: resolveMenuImageUrl(item, categories ?? []),
          fromX,
          fromY,
          toX: target.x,
          toY: target.y,
        },
      ]);
    },
    [categories, resolveCartTarget]
  );

  const handleQuickAdd = (
    item: MenuItem,
    event?: GestureResponderEvent
  ) => {
    const { pageX, pageY } = event?.nativeEvent ?? {};
    addItem(item, [], 1);
    if (typeof pageX === "number" && typeof pageY === "number") {
      void launchFly(item, pageX, pageY);
    }
  };

  const handleOpenCustomize = (item: MenuItem) => {
    // Prefer catalog row so Size / Flavor / Pieces modifiers are attached
    const full = (menuItems ?? []).find((i) => i.id === item.id) ?? item;
    setCustomizingItem(full);
  };

  const handleCustomizeAdd = (
    item: MenuItem,
    modifiers: CartItemModifier[],
    quantity: number,
    notes: string
  ) => {
    addItem(item, modifiers, quantity, notes);
    setCustomizingItem(null);
    void (async () => {
      const target = await resolveCartTarget();
      if (!target) return;
      setFlights((prev) => [
        ...prev,
        {
          id: `${item.id}-${Date.now()}`,
          imageUri: resolveMenuImageUrl(item, categories ?? []),
          fromX: target.x,
          fromY: target.y + 120,
          toX: target.x,
          toY: target.y,
        },
      ]);
    })();
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearch("");
  };

  const handleSearchSelect = (item: MenuItem) => {
    closeSearch();
    setCustomizingItem(item);
  };

  const menuBooting = isLoading && menuItems.length === 0;
  const showMenuStatus =
    !!error || (!isLoading && menuItems.length === 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenTransition route="/">
      <ScreenHeader
        style={styles.headerNoDivider}
        right={
          <View style={styles.headerActions}>
            <HomeSearchButton onPress={() => setSearchOpen(true)} />
            <View ref={headerCartRef} collapsable={false}>
              <Pressable
                style={styles.cartIconButton}
                onPress={() => router.push("/cart")}
              >
                <ShoppingBag size={20} color="#3A2018" />
                {itemCount > 0 && (
                  <View style={styles.headerCartBadge}>
                    <Text style={styles.headerCartBadgeText}>{itemCount}</Text>
                  </View>
                )}
              </Pressable>
            </View>
          </View>
        }
      >
        <View style={styles.locationContainer}>
          <Image source={logo} style={styles.brandLogo} resizeMode="contain" />
          <Text style={styles.brandTitle} numberOfLines={1}>
            {restaurant?.name || TENANT.displayName}
          </Text>
        </View>
      </ScreenHeader>

      <View style={styles.fulfillmentPad}>
        <FulfillmentBar />
      </View>

      <StoreStatusBanner />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
      >
        {/* Brand hero */}
        <View style={styles.promoBanner}>
          <View style={styles.promoContent}>
            {restaurantCity ? (
              <View style={styles.promoTag}>
                <Sparkles size={12} color="#D9A51C" />
                <Text style={styles.promoTagText}>
                  {restaurantCity.toUpperCase()} FAVOURITE
                </Text>
              </View>
            ) : null}
            <Text style={styles.promoTitle}>{restaurantShortName}</Text>
            <Text style={styles.promoSubtitle}>
              {restaurant?.description?.trim() ||
                (restaurantHours
                  ? `Open ${restaurantHours}`
                  : "Fresh meals, ready when you are")}
            </Text>
            <Pressable
              style={styles.promoButton}
              onPress={() => router.push("/menu")}
            >
              <Text style={styles.promoButtonText}>Explore Menu →</Text>
            </Pressable>
          </View>
          <Image
            source={logo}
            style={styles.promoImage}
            resizeMode="cover"
            accessibilityLabel={`${restaurantShortName} hero`}
          />
        </View>

        <LiveVoucherBanner
          refreshKey={voucherRefreshKey}
          onSelectCode={() => router.push("/cart")}
        />

        {menuBooting ? (
          <HomeSkeleton />
        ) : (
          <>
        {showMenuStatus && (
          <View style={styles.menuStatusBox}>
            {error ? (
              <>
                <Text style={styles.menuStatusError}>{error}</Text>
                <Pressable
                  style={styles.retryButton}
                  onPress={() => void fetchMenu({ force: true })}
                >
                  <Text style={styles.retryButtonText}>Retry</Text>
                </Pressable>
              </>
            ) : (
              <Text style={styles.menuStatusText}>
                Menu is empty. Open the admin panel to publish items.
              </Text>
            )}
          </View>
        )}

        {/* Categories Horizontal Carousel */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Categories</Text>
          <Pressable onPress={() => router.push("/menu")}>
            <Text style={styles.seeAllText}>See all</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesRow}
        >
          {(categories ?? []).map((cat) => (
            <Pressable
              key={cat.id}
              style={styles.categoryCard}
              onPress={() => {
                setPendingCategoryId(cat.id);
                router.push("/menu");
              }}
            >
              <Image
                source={{ uri: resolveCategoryImageUrl(cat) }}
                style={styles.categoryImage}
                resizeMode="cover"
              />
              <Text style={styles.categoryName} numberOfLines={1}>
                {cat.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {lastOrder && lastOrder.status === "delivered" && (
          <Pressable
            style={styles.reorderBanner}
            onPress={() => {
              const n = reorderToCart(lastOrder);
              if (n > 0) router.push("/cart");
              else router.push("/menu");
            }}
          >
            <View style={styles.reorderBannerLeft}>
              <RotateCcw size={16} color="#3A2018" />
              <View>
                <Text style={styles.reorderBannerTitle}>Order again</Text>
                <Text style={styles.reorderBannerSub} numberOfLines={1}>
                  {lastOrder.items
                    .map((i) => i.item_name)
                    .slice(0, 2)
                    .join(", ")}
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color="#3A2018" />
          </Pressable>
        )}

        {favoriteItems.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Your favourites</Text>
              <Pressable onPress={() => router.push("/menu")}>
                <Text style={styles.seeAllText}>See all</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.featuredRow}
            >
              {favoriteItems.map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.featuredCard}
                  onPress={() => handleOpenCustomize(item)}
                >
                  <View style={styles.featuredImageContainer}>
                    <Image
                      source={{
                        uri: resolveMenuImageUrl(item, categories ?? []),
                      }}
                      style={styles.featuredImage}
                    />
                    <View style={styles.favOnCard}>
                      <FavoriteButton itemId={item.id} size={14} />
                    </View>
                  </View>
                  <View style={styles.featuredInfo}>
                    <Text style={styles.featuredTitle} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <View style={styles.cardBottom}>
                      <Text style={styles.priceText}>Rs. {item.price}</Text>
                      <Pressable
                        style={styles.addSmallButton}
                        onPress={(e) => handleQuickAdd(item, e)}
                      >
                        <Plus size={16} color="#FFFFFF" strokeWidth={3} />
                      </Pressable>
                    </View>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        {/* Featured Chef Specials Carousel */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Featured Specials</Text>
          <Pressable onPress={() => router.push("/menu")}>
            <Text style={styles.seeAllText}>Full Menu</Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.featuredRow}
        >
          {featuredItems.map((item) => (
            <Pressable
              key={item.id}
              style={styles.featuredCard}
              onPress={() => handleOpenCustomize(item)}
            >
              <View style={styles.featuredImageContainer}>
                <Image
                  source={{ uri: resolveMenuImageUrl(item, categories ?? []) }}
                  style={styles.featuredImage}
                />
                <View style={styles.ratingBadge}>
                  <Star size={11} color="#D9A51C" fill="#D9A51C" />
                  <Text style={styles.ratingText}>4.9</Text>
                </View>
              </View>

              <View style={styles.featuredInfo}>
                <Text style={styles.featuredTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.featuredDesc} numberOfLines={2}>
                  {item.description}
                </Text>

                <View style={styles.cardBottom}>
                  <Text style={styles.priceText}>Rs. {item.price}</Text>
                  <Pressable
                    style={styles.addSmallButton}
                    onPress={(e) => handleQuickAdd(item, e)}
                  >
                    <Plus size={16} color="#FFFFFF" strokeWidth={3} />
                  </Pressable>
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>

        {/* Popular Near You List */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {restaurantCity ? `Popular in ${restaurantCity}` : "Popular near you"}
          </Text>
        </View>

        <View style={styles.popularList}>
          {popularItems.map((item) => (
            <Pressable
              key={item.id}
              style={styles.popularItemCard}
              onPress={() => handleOpenCustomize(item)}
            >
              <Image
                source={{ uri: resolveMenuImageUrl(item, categories ?? []) }}
                style={styles.popularItemImage}
              />
              <View style={styles.popularItemDetails}>
                <Text style={styles.popularItemName}>{item.name}</Text>
                <Text style={styles.popularItemDesc} numberOfLines={2}>
                  {item.description}
                </Text>
                <View style={styles.popularItemMeta}>
                  <View style={styles.prepRow}>
                    <Clock size={12} color="#D9A51C" />
                    <Text style={styles.prepText}>{item.prep_time_minutes} mins</Text>
                  </View>
                  <Text style={styles.priceText}>Rs. {item.price}</Text>
                </View>
              </View>
              <Pressable
                style={styles.popularAddButton}
                onPress={(e) => handleQuickAdd(item, e)}
              >
                <Plus size={18} color="#FFFFFF" strokeWidth={3} />
              </Pressable>
            </Pressable>
          ))}
        </View>

        {/* Official Facebook page */}
        {socialUrl ? (
          <Pressable
            style={styles.facebookBanner}
            onPress={() => Linking.openURL(socialUrl)}
          >
            <View style={styles.facebookBannerLeft}>
              <Globe size={18} color="#3A2018" />
              <View>
                <Text style={styles.facebookBannerTitle}>Follow us online</Text>
                <Text style={styles.facebookBannerSub}>
                  Menus, offers and updates
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color="#3A2018" />
          </Pressable>
        ) : null}
          </>
        )}
      </ScrollView>

      {/* Floating Cart CTA (appears when items in cart) */}
      {itemCount > 0 && (
        <View style={styles.floatingCartContainer} ref={floatingCartRef} collapsable={false}>
          <Pressable
            style={styles.floatingCart}
            onPress={() => router.push("/cart")}
          >
            <View style={styles.floatingCartLeft}>
              <View style={styles.floatingCountBadge}>
                <Text style={styles.floatingCountText}>{itemCount}</Text>
              </View>
              <View>
                <Text style={styles.floatingCartTitle}>View Your Cart</Text>
                <Text style={styles.floatingCartSub}>
                  Total: Rs. {cartTotal.toLocaleString()}
                </Text>
              </View>
            </View>
            <View style={styles.floatingCartRight}>
              <Text style={styles.checkoutText}>Checkout</Text>
              <ChevronRight size={18} color="#FFFFFF" strokeWidth={3} />
            </View>
          </Pressable>
        </View>
      )}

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
  locationContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  brandLogo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
    flexShrink: 0,
  },
  brandTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    fontWeight: "800",
    color: "#2B1A15",
    letterSpacing: -0.3,
  },
  headerNoDivider: {
    borderBottomWidth: 0,
    paddingBottom: 4,
  },
  fulfillmentPad: {
    paddingHorizontal: 16,
    paddingTop: 2,
    paddingBottom: 12,
    backgroundColor: "#FFFCF7",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E9DED5",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cartIconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  headerCartBadge: {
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
  headerCartBadgeText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
    paddingRight: 16,
  },
  promoBanner: {
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 24,
    backgroundColor: "#F5EDE4",
    borderColor: "#E9DED5",
    borderWidth: 1,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  promoContent: {
    flex: 1,
    paddingRight: 10,
  },
  promoTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 6,
  },
  promoTagText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#D9A51C",
    letterSpacing: 0.5,
  },
  promoTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#3A2018",
    lineHeight: 20,
    marginBottom: 4,
  },
  promoSubtitle: {
    fontSize: 11,
    color: "#806D63",
    marginBottom: 10,
  },
  promoCode: {
    fontWeight: "800",
    color: "#D9362B",
  },
  promoButton: {
    alignSelf: "flex-start",
    backgroundColor: "#3A2018",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  promoButtonText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  promoImage: {
    width: 90,
    height: 90,
    borderRadius: 20,
  },
  menuStatusBox: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 16,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    alignItems: "center",
    gap: 10,
  },
  menuStatusText: {
    fontSize: 12,
    color: "#806D63",
    textAlign: "center",
  },
  menuStatusError: {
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
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginTop: 24,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#3A2018",
  },
  seeAllText: {
    fontSize: 12,
    color: "#D9A51C",
    fontWeight: "700",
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
  categoryName: {
    fontSize: 11,
    fontWeight: "600",
    color: "#806D63",
    textAlign: "center",
    width: 84,
    lineHeight: 14,
  },
  featuredRow: {
    paddingHorizontal: 16,
    gap: 14,
  },
  featuredCard: {
    width: 240,
    borderRadius: 24,
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  reorderBanner: {
    marginHorizontal: 16,
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 18,
    padding: 14,
  },
  reorderBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  reorderBannerTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  reorderBannerSub: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 2,
  },
  favOnCard: {
    position: "absolute",
    top: 8,
    right: 8,
  },
  featuredImageContainer: {
    height: 130,
    width: "100%",
    position: "relative",
  },
  featuredImage: {
    width: "100%",
    height: "100%",
  },
  ratingBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(58, 32, 24, 0.85)",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
  },
  ratingText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#fff",
  },
  featuredInfo: {
    padding: 12,
  },
  featuredTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
    marginBottom: 4,
  },
  featuredDesc: {
    fontSize: 11,
    color: "#806D63",
    lineHeight: 15,
    marginBottom: 10,
  },
  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  priceText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#3A2018",
  },
  addSmallButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: "#3A2018",
    alignItems: "center",
    justifyContent: "center",
  },
  popularList: {
    paddingHorizontal: 16,
    gap: 12,
  },
  popularItemCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 20,
    padding: 10,
    gap: 12,
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
  },
  popularItemImage: {
    width: 76,
    height: 76,
    borderRadius: 20,
    backgroundColor: "#F5EDE4",
  },
  popularItemDetails: {
    flex: 1,
  },
  popularItemName: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
    marginBottom: 2,
  },
  popularItemDesc: {
    fontSize: 11,
    color: "#806D63",
    lineHeight: 14,
    marginBottom: 6,
  },
  popularItemMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  prepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  prepText: {
    fontSize: 11,
    color: "#806D63",
  },
  popularAddButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#3A2018",
    alignItems: "center",
    justifyContent: "center",
  },
  facebookBanner: {
    marginHorizontal: 16,
    marginTop: 24,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  facebookBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  facebookBannerTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  facebookBannerSub: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 2,
  },
  floatingCartContainer: {
    position: "absolute",
    bottom: 96,
    left: 16,
    right: 16,
    zIndex: 40,
  },
  floatingCart: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#3A2018",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
  },
  floatingCartLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  floatingCountBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: "#D9A51C",
    alignItems: "center",
    justifyContent: "center",
  },
  floatingCountText: {
    color: "#3A2018",
    fontWeight: "900",
    fontSize: 13,
  },
  floatingCartTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  floatingCartSub: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255,255,255,0.8)",
  },
  floatingCartRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  checkoutText: {
    fontSize: 13,
    fontWeight: "900",
    color: "#FFFFFF",
  },
});
