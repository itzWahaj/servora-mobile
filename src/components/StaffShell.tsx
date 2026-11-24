import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  fetchActiveOrders,
  fetchMenuCatalog,
  fetchMyWaiterOrders,
  fetchPaymentMethods,
  fetchTables,
  isStaffUser,
  placeWaiterOrder,
  updateOrderStatus,
  updateWaiterPayment,
} from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import type {
  CustomerOrder,
  CustomerProfile,
  MenuItem,
  OrderStatus,
  PaymentMethod,
  RestaurantTable,
} from "@/types";

type Tab = "pos" | "mine" | "orders";

function payLabel(m?: string | null) {
  switch (m) {
    case "cod":
      return "Cash";
    case "jazzcash":
      return "JazzCash";
    case "easypaisa":
      return "EasyPaisa";
    case "jazzcash_transfer":
      return "JC Transfer";
    case "easypaisa_transfer":
      return "EP Transfer";
    default:
      return m || "—";
  }
}

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: "confirmed",
  confirmed: "preparing",
  preparing: "ready",
  ready: "delivered",
};

function StaffHeader({
  customer,
  tab,
  setTab,
  showPos,
  openBills,
}: {
  customer: CustomerProfile;
  tab: Tab;
  setTab: (t: Tab) => void;
  showPos: boolean;
  openBills?: number;
}) {
  const logout = useAuthStore((s) => s.logout);
  return (
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <View>
          <Text style={styles.brand}>Staff</Text>
          <Text style={styles.sub}>
            {customer.name} · {customer.staff_role}
          </Text>
        </View>
        <Pressable onPress={() => void logout()} hitSlop={8}>
          <Text style={styles.logout}>Sign out</Text>
        </Pressable>
      </View>
      <View style={styles.tabs}>
        {showPos ? (
          <Pressable
            style={[styles.tab, tab === "pos" && styles.tabActive]}
            onPress={() => setTab("pos")}
          >
            <Text style={[styles.tabText, tab === "pos" && styles.tabTextActive]}>
              POS
            </Text>
          </Pressable>
        ) : null}
        {showPos ? (
          <Pressable
            style={[styles.tab, tab === "mine" && styles.tabActive]}
            onPress={() => setTab("mine")}
          >
            <Text
              style={[styles.tabText, tab === "mine" && styles.tabTextActive]}
            >
              My orders
              {openBills && openBills > 0 ? ` (${openBills})` : ""}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          style={[styles.tab, tab === "orders" && styles.tabActive]}
          onPress={() => setTab("orders")}
        >
          <Text
            style={[styles.tabText, tab === "orders" && styles.tabTextActive]}
          >
            Live
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function WaiterPosPanel({ onPlaced }: { onPlaced: () => void }) {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [tableId, setTableId] = useState<number | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [stage, setStage] = useState<"table" | "menu">("table");
  const [cart, setCart] = useState<
    { id: number; name: string; price: number; qty: number }[]
  >([]);
  const [guestName, setGuestName] = useState("");
  const [payWhen, setPayWhen] = useState<"now" | "later">("later");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("cod");
  const [tillMethods, setTillMethods] = useState<PaymentMethod[]>(["cod"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    void Promise.all([
      fetchTables(),
      fetchMenuCatalog(),
      fetchPaymentMethods(),
    ])
      .then(([t, catalog, pays]) => {
        setTables(t.filter((x) => x.is_active));
        const list = (
          Array.isArray(catalog.menuItems) ? catalog.menuItems : []
        ) as MenuItem[];
        setItems(list.filter((i) => i.is_available !== false));
        const till = pays.till_methods?.length
          ? pays.till_methods
          : (["cod"] as PaymentMethod[]);
        setTillMethods(till);
        if (!till.includes(payMethod)) setPayMethod(till[0] || "cod");
      })
      .catch(() => {
        setTables([]);
        setItems([]);
        setTillMethods(["cod"]);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  const total = cart.reduce((s, l) => s + l.price * l.qty, 0);

  const add = (item: MenuItem) => {
    setCart((prev) => {
      const ex = prev.find((l) => l.id === item.id);
      if (ex) {
        return prev.map((l) =>
          l.id === item.id ? { ...l, qty: l.qty + 1 } : l
        );
      }
      return [
        ...prev,
        { id: item.id, name: item.name, price: Number(item.price), qty: 1 },
      ];
    });
  };

  const place = async () => {
    if (!cart.length) return;
    setBusy(true);
    setError("");
    try {
      const order = await placeWaiterOrder({
        table_id: tableId,
        guest_name: guestName.trim() || undefined,
        payment_method: payWhen === "now" ? payMethod : "cod",
        settle_now: payWhen === "now",
        items: cart.map((l) => ({
          menu_item_id: l.id,
          quantity: l.qty,
        })),
      });
      setDone(
        `${order.order_number} · ${
          payWhen === "now" ? "Paid" : "Unpaid — settle in My orders"
        }`
      );
      setCart([]);
      setGuestName("");
      setStage("table");
      setTableId(null);
      setSkipped(false);
      setPayWhen("later");
      setPayMethod("cod");
      onPlaced();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Place failed");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <View style={styles.panel}>
        <Text style={styles.doneTitle}>Order sent</Text>
        <Text style={styles.doneSub}>{done}</Text>
        <Pressable
          style={styles.primaryBtn}
          onPress={() => setDone("")}
        >
          <Text style={styles.primaryBtnText}>New order</Text>
        </Pressable>
      </View>
    );
  }

  if (stage === "table") {
    return (
      <ScrollView contentContainerStyle={styles.panel}>
        <Text style={styles.sectionTitle}>Select table</Text>
        <Pressable
          style={styles.skipBtn}
          onPress={() => {
            setTableId(null);
            setSkipped(true);
            setStage("menu");
          }}
        >
          <Text style={styles.skipText}>Skip table</Text>
        </Pressable>
        <View style={styles.tableGrid}>
          {tables.map((t) => (
            <Pressable
              key={t.id}
              style={styles.tableChip}
              onPress={() => {
                setTableId(t.id);
                setSkipped(false);
                setStage("menu");
              }}
            >
              <Text style={styles.tableChipText}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
        {tables.length === 0 ? (
          <Text style={styles.muted}>No tables — use Skip table.</Text>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.panel}>
        <Pressable onPress={() => setStage("table")}>
          <Text style={styles.back}>← Table</Text>
        </Pressable>
        <Text style={styles.badge}>
          {skipped
            ? "No table"
            : tables.find((t) => t.id === tableId)?.label || "Table"}
        </Text>
        <TextInput
          style={styles.input}
          placeholder="Guest name (optional)"
          placeholderTextColor="#806D63"
          value={guestName}
          onChangeText={setGuestName}
        />
        <View style={styles.menuGrid}>
          {items.map((item) => (
            <Pressable
              key={item.id}
              style={styles.menuCard}
              onPress={() => add(item)}
            >
              <Text style={styles.menuName} numberOfLines={2}>
                {item.name}
              </Text>
              <Text style={styles.menuPrice}>
                Rs {Number(item.price).toLocaleString()}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={styles.cartBar}>
        <View style={styles.payWhenRow}>
          <Pressable
            style={[styles.payChip, payWhen === "now" && styles.payChipOn]}
            onPress={() => setPayWhen("now")}
          >
            <Text
              style={[
                styles.payChipText,
                payWhen === "now" && styles.payChipTextOn,
              ]}
            >
              Pay now
            </Text>
          </Pressable>
          <Pressable
            style={[styles.payChip, payWhen === "later" && styles.payChipOn]}
            onPress={() => setPayWhen("later")}
          >
            <Text
              style={[
                styles.payChipText,
                payWhen === "later" && styles.payChipTextOn,
              ]}
            >
              After eating
            </Text>
          </Pressable>
        </View>
        {payWhen === "now" ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.payWhenRow}>
              {tillMethods.map((m) => (
                <Pressable
                  key={m}
                  style={[styles.payChip, payMethod === m && styles.payChipOn]}
                  onPress={() => setPayMethod(m)}
                >
                  <Text
                    style={[
                      styles.payChipText,
                      payMethod === m && styles.payChipTextOn,
                    ]}
                  >
                    {payLabel(m)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        ) : null}
        <Text style={styles.cartTotal}>
          {cart.length} items · Rs {total.toLocaleString()}
          {payWhen === "later" ? " · bill later" : ""}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable
          style={[styles.primaryBtn, (!cart.length || busy) && styles.disabled]}
          disabled={!cart.length || busy}
          onPress={() => void place()}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {payWhen === "now" ? "Pay & send" : "Send to kitchen"}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function MyWaiterOrdersPanel() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [tillMethods, setTillMethods] = useState<PaymentMethod[]>(["cod"]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const [list, pays] = await Promise.all([
        fetchMyWaiterOrders(),
        fetchPaymentMethods(),
      ]);
      setOrders(list);
      setTillMethods(
        pays.till_methods?.length ? pays.till_methods : ["cod"]
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your orders");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 15000);
    return () => clearInterval(id);
  }, [load]);

  const settle = async (order: CustomerOrder, method: PaymentMethod) => {
    setBusyId(order.id);
    setError("");
    try {
      await updateWaiterPayment(order.id, method);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not settle bill");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#3A2018" />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.panel}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
          tintColor="#3A2018"
        />
      }
    >
      <Text style={styles.sectionTitle}>Your dine-in orders</Text>
      <Text style={styles.muted}>
        See unpaid bills, change payment, and settle after they eat.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {orders.length === 0 ? (
        <Text style={styles.muted}>No orders placed by you yet.</Text>
      ) : (
        orders.map((o) => {
          const unpaid = o.payment_status !== "completed";
          return (
            <View key={o.id} style={styles.orderCard}>
              <View style={styles.orderRow}>
                <Text style={styles.orderNum}>{o.order_number}</Text>
                <Text
                  style={[
                    styles.payBadge,
                    unpaid ? styles.payBadgeUnpaid : styles.payBadgePaid,
                  ]}
                >
                  {unpaid ? "Unpaid" : "Paid"}
                </Text>
              </View>
              <Text style={styles.orderMeta}>
                {o.table_label?.trim()
                  ? `Table ${o.table_label}`
                  : "No table"}{" "}
                · {o.status.replace(/_/g, " ")}
              </Text>
              <Text style={styles.orderItems}>
                {o.items.map((i) => `${i.quantity}× ${i.item_name}`).join(", ")}
              </Text>
              <Text style={styles.orderTotal}>
                Rs {Number(o.total).toLocaleString()} · {payLabel(o.payment_method)}
              </Text>
              <Text style={styles.muted}>
                {unpaid
                  ? "Tap a method to settle & update tax"
                  : "Change method to reprint with new tax"}
              </Text>
              <View style={styles.payWhenRow}>
                {tillMethods.map((m) => (
                  <Pressable
                    key={m}
                    style={[
                      styles.payChip,
                      o.payment_method === m &&
                        o.payment_status === "completed" &&
                        styles.payChipOn,
                    ]}
                    disabled={busyId === o.id}
                    onPress={() => void settle(o, m)}
                  >
                    <Text
                      style={[
                        styles.payChipText,
                        o.payment_method === m &&
                          o.payment_status === "completed" &&
                          styles.payChipTextOn,
                      ]}
                    >
                      {payLabel(m)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {busyId === o.id ? (
                <ActivityIndicator color="#3A2018" style={{ marginTop: 8 }} />
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

function KitchenOrdersPanel() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const list = await fetchActiveOrders();
      setOrders(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load orders");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 12000);
    return () => clearInterval(id);
  }, [load]);

  const advance = async (order: CustomerOrder) => {
    const next = NEXT_STATUS[order.status];
    if (!next) return;
    try {
      await updateOrderStatus(order.id, next);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#3A2018" />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.panel}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
          tintColor="#3A2018"
        />
      }
    >
      <Text style={styles.sectionTitle}>Active orders</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {orders.length === 0 ? (
        <Text style={styles.muted}>No active orders.</Text>
      ) : (
        orders.map((o) => (
          <View key={o.id} style={styles.orderCard}>
            <View style={styles.orderRow}>
              <Text style={styles.orderNum}>{o.order_number}</Text>
              <Text style={styles.orderStatus}>{o.status}</Text>
            </View>
            <Text style={styles.orderMeta}>
              {o.order_type === "dine_in"
                ? `Dine-in · ${o.table_label?.trim() || "No table"}`
                : o.order_type}
              {o.placed_by_name ? ` · ${o.placed_by_name}` : ""}
            </Text>
            <Text style={styles.orderItems}>
              {o.items.map((i) => `${i.quantity}× ${i.item_name}`).join(", ")}
            </Text>
            <Text style={styles.orderTotal}>
              Rs {Number(o.total).toLocaleString()}
            </Text>
            {NEXT_STATUS[o.status] ? (
              <Pressable
                style={styles.advanceBtn}
                onPress={() => void advance(o)}
              >
                <Text style={styles.advanceText}>
                  Mark {NEXT_STATUS[o.status]?.replace(/_/g, " ")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

export function StaffShell() {
  const customer = useAuthStore((s) => s.customer);
  const role = customer?.staff_role;
  const showPos = role === "waiter" || role === "owner" || role === "admin";
  const [tab, setTab] = useState<Tab>(showPos ? "pos" : "orders");
  const [openBills, setOpenBills] = useState(0);

  const titleRole = useMemo(() => role || "staff", [role]);

  useEffect(() => {
    if (!showPos) return;
    const tick = () => {
      void fetchMyWaiterOrders()
        .then((list) =>
          setOpenBills(list.filter((o) => o.payment_status !== "completed").length)
        )
        .catch(() => setOpenBills(0));
    };
    tick();
    const id = setInterval(tick, 20000);
    return () => clearInterval(id);
  }, [showPos, tab]);

  if (!customer || !isStaffUser(customer)) return null;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <StaffHeader
        customer={{ ...customer, staff_role: titleRole as CustomerProfile["staff_role"] }}
        tab={tab}
        setTab={setTab}
        showPos={showPos}
        openBills={openBills}
      />
      {tab === "pos" && showPos ? (
        <WaiterPosPanel onPlaced={() => setTab("mine")} />
      ) : tab === "mine" && showPos ? (
        <MyWaiterOrdersPanel />
      ) : (
        <KitchenOrdersPanel />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFCF7" },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
    gap: 10,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  brand: { fontSize: 22, fontWeight: "900", color: "#2B1A15" },
  sub: { fontSize: 13, color: "#806D63", fontWeight: "600", textTransform: "capitalize" },
  logout: { fontSize: 13, fontWeight: "700", color: "#D9362B", marginTop: 4 },
  tabs: { flexDirection: "row", gap: 8 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
  },
  tabActive: { backgroundColor: "#3A2018" },
  tabText: { fontSize: 13, fontWeight: "700", color: "#806D63" },
  tabTextActive: { color: "#FFF8EC" },
  panel: { padding: 16, gap: 12, paddingBottom: 40 },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#2B1A15" },
  skipBtn: {
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    backgroundColor: "#fff",
  },
  skipText: { fontWeight: "800", color: "#3A2018" },
  tableGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tableChip: {
    width: "30%",
    minWidth: 90,
    paddingVertical: 18,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E9DED5",
    alignItems: "center",
  },
  tableChipText: { fontWeight: "900", color: "#2B1A15", fontSize: 16 },
  muted: { color: "#806D63", fontSize: 13 },
  back: { fontWeight: "700", color: "#806D63", marginBottom: 4 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    fontWeight: "800",
    color: "#3A2018",
    overflow: "hidden",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#fff",
    color: "#2B1A15",
  },
  menuGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  menuCard: {
    width: "47%",
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 12,
    minHeight: 84,
  },
  menuName: { fontWeight: "700", color: "#2B1A15", fontSize: 13 },
  menuPrice: { marginTop: 8, fontWeight: "900", color: "#3A2018" },
  cartBar: {
    borderTopWidth: 1,
    borderTopColor: "#E9DED5",
    padding: 16,
    backgroundColor: "#fff",
    gap: 8,
  },
  cartTotal: { fontWeight: "800", color: "#2B1A15" },
  payWhenRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  payChip: {
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#FFFCF7",
  },
  payChipOn: { backgroundColor: "#3A2018", borderColor: "#3A2018" },
  payChipText: { fontSize: 12, fontWeight: "700", color: "#3A2018" },
  payChipTextOn: { color: "#FFF8EC" },
  payBadge: {
    fontSize: 10,
    fontWeight: "800",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    textTransform: "uppercase",
  },
  payBadgeUnpaid: {
    backgroundColor: "rgba(217,54,43,0.12)",
    color: "#D9362B",
  },
  payBadgePaid: {
    backgroundColor: "rgba(77,138,53,0.15)",
    color: "#4D8A35",
  },
  primaryBtn: {
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "800" },
  disabled: { opacity: 0.5 },
  error: { color: "#D9362B", fontWeight: "600", fontSize: 13 },
  doneTitle: { fontSize: 20, fontWeight: "900", color: "#2B1A15", textAlign: "center" },
  doneSub: { color: "#806D63", textAlign: "center", marginBottom: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  orderCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 14,
    gap: 6,
  },
  orderRow: { flexDirection: "row", justifyContent: "space-between" },
  orderNum: { fontWeight: "900", color: "#2B1A15" },
  orderStatus: {
    textTransform: "uppercase",
    fontSize: 11,
    fontWeight: "800",
    color: "#806D63",
  },
  orderMeta: { fontSize: 12, color: "#806D63", fontWeight: "600" },
  orderItems: { fontSize: 13, color: "#2B1A15" },
  orderTotal: { fontWeight: "900", color: "#3A2018", marginTop: 4 },
  advanceBtn: {
    marginTop: 8,
    backgroundColor: "#F5EDE4",
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  advanceText: { fontWeight: "800", color: "#3A2018", textTransform: "capitalize" },
});
