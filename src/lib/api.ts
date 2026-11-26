/**
 * API client — Django backend (Postgres + JWT).
 * Set EXPO_PUBLIC_MENU_API_URL to the backend origin
 * (default: live VPS matching admin DJANGO_ORIGIN).
 */

import type {
  Address,
  CartItem,
  CustomerOrder,
  CustomerProfile,
  LoyaltySummary,
  OrderStatus,
  PaymentMethod,
  RestaurantTable,
} from "@/types";
import { TENANT, restaurantIdHeader } from "@/constants/tenant";
import { tokenDelete, tokenGet, tokenSet } from "./tokenStorage";

const API_BASE = TENANT.apiBaseUrl;

const ACCESS_KEY = "fl_access_token";
const REFRESH_KEY = "fl_refresh_token";

/** Fired when refresh fails — AuthStore clears the zombie “signed in” UI. */
let onSessionInvalidated: (() => void) | null = null;

export function setSessionInvalidatedHandler(handler: (() => void) | null) {
  onSessionInvalidated = handler;
}

async function invalidateSession(): Promise<void> {
  await clearTokens();
  try {
    onSessionInvalidated?.();
  } catch {
    /* store clear must not break the API caller */
  }
}

export class PaymentInitiateError extends Error {
  orderId: number;
  constructor(orderId: number, cause: string) {
    super(
      `Order #${orderId} was created, but payment could not be started: ${cause}`
    );
    this.name = "PaymentInitiateError";
    this.orderId = orderId;
  }
}

/** Structured API failure — keeps Django field errors for form UIs. */
export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;

  constructor(
    message: string,
    status = 400,
    fields: Record<string, string> = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export type CreateOrderResult = {
  order: CustomerOrder;
  paymentRedirectUrl: string | null;
};

function pickPaymentRedirect(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  for (const key of [
    "redirect_url",
    "payment_url",
    "checkout_url",
    "deep_link",
    "url",
  ]) {
    const v = row[key];
    if (typeof v === "string" && /^https?:\/\//i.test(v.trim())) {
      return v.trim();
    }
  }
  return null;
}

/** Backend Address.latitude/longitude are Decimal(9, 6). */
function roundCoord(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.round(value * 1e6) / 1e6;
}

export async function getAccessToken(): Promise<string | null> {
  return tokenGet(ACCESS_KEY);
}

export async function saveTokens(
  access: string,
  refresh?: string | null
): Promise<void> {
  await tokenSet(ACCESS_KEY, access);
  if (refresh) await tokenSet(REFRESH_KEY, refresh);
}

export async function clearTokens(): Promise<void> {
  await tokenDelete(ACCESS_KEY);
  await tokenDelete(REFRESH_KEY);
}

async function tryRefreshAccessToken(): Promise<string | null> {
  const refresh = await tokenGet(REFRESH_KEY);
  if (!refresh) return null;
  try {
    const res = await fetch(`${API_BASE}/api/auth/jwt/refresh/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...restaurantIdHeader(),
      },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access?: string; refresh?: string };
    if (!data.access) return null;
    await saveTokens(data.access, data.refresh);
    return data.access;
  } catch {
    return null;
  }
}

const FIELD_LABELS: Record<string, string> = {
  special_instructions: "Kitchen notes",
  notes: "Item notes",
  address_line_1: "Street address",
  address_line_2: "Address line 2",
  full_name: "Name",
  phone: "Phone",
  city: "City",
  delivery_address_id: "Delivery address",
  restaurant_id: "Restaurant",
  items: "Cart items",
  label: "Address label",
};

/** Walk Django-style nested validation errors until a human-readable string. */
function extractErrorMessage(
  value: unknown,
  depth = 0,
  fieldKey?: string
): string | null {
  if (depth > 6 || value == null) return null;
  if (typeof value === "string") {
    const t = value.trim();
    if (!t) return null;
    if (fieldKey && FIELD_LABELS[fieldKey]) {
      return `${FIELD_LABELS[fieldKey]}: ${t}`;
    }
    if (fieldKey && !["detail", "message", "error", "non_field_errors"].includes(fieldKey)) {
      return `${fieldKey.replace(/_/g, " ")}: ${t}`;
    }
    return t;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const msg = extractErrorMessage(item, depth + 1, fieldKey);
      if (msg) return msg;
    }
    return null;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["detail", "message", "error", "non_field_errors"]) {
      if (key in record) {
        const msg = extractErrorMessage(record[key], depth + 1, key);
        if (msg) return msg;
      }
    }
    for (const [key, nested] of Object.entries(record)) {
      const msg = extractErrorMessage(nested, depth + 1, key);
      if (msg) return msg;
    }
  }
  return null;
}

function extractFieldErrors(body: unknown): Record<string, string> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    if (
      ["detail", "message", "error", "non_field_errors"].includes(key) &&
      key !== "detail"
    ) {
      continue;
    }
    const msg = extractErrorMessage(value, 0);
    if (msg) {
      // Prefer bare message for known form fields (UI already labels them).
      const bare =
        key === "detail"
          ? msg
          : msg.replace(new RegExp(`^${key.replace(/_/g, " ")}:\\s*`, "i"), "");
      fields[key] = bare || msg;
    }
  }
  return fields;
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = await res.json();
    const fields = extractFieldErrors(body);
    const msg = extractErrorMessage(body);
    if (msg && msg !== "[object Object]") {
      return new ApiError(msg, res.status, fields);
    }
  } catch {
    /* ignore */
  }
  return new ApiError(`API error (${res.status})`, res.status);
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  auth = false
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...restaurantIdHeader(),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = headers["Content-Type"] || "application/json";
  }

  // Tenant lock: never allow callers to override the baked restaurant id.
  headers["X-Restaurant-Id"] = String(TENANT.restaurantId);

  if (auth) {
    const token = await getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

    if (res.status === 401) {
      const next = await tryRefreshAccessToken();
      if (next) {
        headers.Authorization = `Bearer ${next}`;
        res = await fetch(`${API_BASE}${path}`, { ...options, headers });
      } else {
        await invalidateSession();
      }
    }

    if (!res.ok) throw await parseError(res);
    if (res.status === 204) return null as T;
    return (await res.json()) as T;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return null as T;
  return (await res.json()) as T;
}

function unwrapList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as { results?: T[] }).results)) {
    return (data as { results: T[] }).results;
  }
  return [];
}

// ── Types (API shapes) ──────────────────────────────────────────────

export type MenuCatalogResponse = {
  categories: import("@/types").Category[];
  menuItems: import("@/types").MenuItem[];
  updatedAt: string;
};

export type OperatingHoursDay = {
  open?: string;
  close?: string;
  is_closed?: boolean;
};

export type OperatingHours = Record<string, OperatingHoursDay>;

export type RestaurantStatus = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
  website?: string;
  facebook_url?: string;
  instagram_url?: string;
  maps_url?: string;
  logo_url?: string;
  operating_hours?: OperatingHours;
  is_accepting_orders: boolean;
  delivery_fee: number;
  min_order_amount: number;
  estimated_delivery_minutes: number;
  tax_rate: number;
  digital_tax_rate: number;
};

type ApiMembership = {
  restaurant_id?: number;
  role?: string;
  slug?: string;
  name?: string;
};

type ApiUser = {
  id: number;
  email: string;
  phone?: string | null;
  role?: string;
  has_usable_password?: boolean;
  customer_profile?: {
    full_name?: string;
    avatar_url?: string;
    loyalty_points?: number;
    loyalty_tier?: CustomerProfile["tier"];
    orders_count?: number;
    lifetime_spend?: number;
    favorites_count?: number;
  } | null;
  staff_profile?: { full_name?: string; staff_role?: string } | null;
  memberships?: ApiMembership[];
  active_restaurant?: ApiMembership | null;
};

type ApiAddress = {
  id: number;
  label: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  is_default?: boolean;
  latitude?: number | string | null;
  longitude?: number | string | null;
};

type ApiOrderItem = {
  id?: number;
  menu_item?: number;
  menu_item_id?: number;
  item_name: string;
  unit_price: number | string;
  quantity: number;
  total_price: number | string;
  notes?: string;
  modifiers?: { modifier_name: string; price_adjustment?: number | string }[];
};

export type ApiOrder = {
  id: number;
  order_number: string;
  restaurant_name?: string;
  status: OrderStatus;
  order_type?: string;
  table_label?: string;
  placed_by_name?: string | null;
  subtotal?: number | string;
  delivery_fee?: number | string;
  tax_amount?: number | string;
  discount_amount?: number | string;
  tip_amount?: number | string;
  total: number | string;
  special_instructions?: string;
  estimated_delivery?: string | null;
  placed_at: string;
  items?: ApiOrderItem[];
  items_count?: number;
  delivery_address?: ApiAddress | null;
  payment_method?: PaymentMethod | null;
  payment_status?: string | null;
  loyalty_points_awarded?: number;
  rating?: { score: number; comment?: string } | null;
  customer?: { id: number; name?: string; phone?: string; email?: string };
  rider?: { name?: string; full_name?: string; phone?: string } | null;
  rider_name?: string | null;
  rider_phone?: string | null;
};

// ── Mappers ─────────────────────────────────────────────────────────

const LABEL_TO_UI: Record<string, Address["label"]> = {
  home: "Home",
  work: "Work",
  other: "Other",
  Home: "Home",
  Work: "Work",
  Other: "Other",
};

const LABEL_TO_API: Record<Address["label"], string> = {
  Home: "home",
  Work: "work",
  Other: "other",
};

export function mapAddress(raw: ApiAddress): Address {
  const lat =
    raw.latitude === null || raw.latitude === undefined || raw.latitude === ""
      ? null
      : Number(raw.latitude);
  const lng =
    raw.longitude === null || raw.longitude === undefined || raw.longitude === ""
      ? null
      : Number(raw.longitude);
  return {
    id: Number(raw.id),
    label: LABEL_TO_UI[raw.label] || "Home",
    address_line_1: String(raw.address_line_1 ?? ""),
    address_line_2: raw.address_line_2 ? String(raw.address_line_2) : undefined,
    city: String(raw.city ?? ""),
    is_default: Boolean(raw.is_default),
    latitude: Number.isFinite(lat as number) ? (lat as number) : null,
    longitude: Number.isFinite(lng as number) ? (lng as number) : null,
  };
}

const STAFF_ROLES = new Set([
  "owner",
  "admin",
  "kitchen",
  "waiter",
  "delivery",
]);

function resolveStaffRole(raw: ApiUser): CustomerProfile["staff_role"] {
  const memberships = raw.memberships || [];
  const tenantId = TENANT.restaurantId;
  const forTenant =
    memberships.find(
      (m) =>
        STAFF_ROLES.has(String(m.role || "").toLowerCase()) &&
        (tenantId <= 0 || Number(m.restaurant_id) === tenantId)
    ) ||
    memberships.find((m) =>
      STAFF_ROLES.has(String(m.role || "").toLowerCase())
    ) ||
    raw.active_restaurant;

  const fromMembership = String(forTenant?.role || "").toLowerCase();
  if (STAFF_ROLES.has(fromMembership)) {
    return fromMembership as NonNullable<CustomerProfile["staff_role"]>;
  }
  const fromProfile = String(raw.staff_profile?.staff_role || "").toLowerCase();
  if (STAFF_ROLES.has(fromProfile)) {
    return fromProfile as NonNullable<CustomerProfile["staff_role"]>;
  }
  return null;
}

export function mapUserToCustomer(raw: ApiUser): CustomerProfile {
  const profile = raw.customer_profile;
  const name =
    profile?.full_name ||
    raw.staff_profile?.full_name ||
    raw.email?.split("@")[0] ||
    "Customer";
  const tier = (profile?.loyalty_tier || "Member") as CustomerProfile["tier"];
  const staff_role = resolveStaffRole(raw);
  return {
    id: Number(raw.id),
    name,
    email: String(raw.email ?? ""),
    phone: String(raw.phone ?? ""),
    tier,
    loyalty_points: Number(profile?.loyalty_points ?? 0),
    orders_count: Number(profile?.orders_count ?? 0),
    lifetime_spend: Number(profile?.lifetime_spend ?? 0),
    favorites_count: Number(profile?.favorites_count ?? 0),
    has_usable_password: raw.has_usable_password !== false,
    staff_role,
    membership_role: staff_role,
  };
}

export function isStaffUser(profile: CustomerProfile | null | undefined): boolean {
  return Boolean(profile?.staff_role);
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function mapOrder(
  raw: ApiOrder,
  fallbackPayment?: PaymentMethod
): CustomerOrder {
  const address = raw.delivery_address
    ? mapAddress(raw.delivery_address)
    : {
        id: 0,
        label: "Home" as const,
        address_line_1: "",
        city: "",
      };

  const eta = raw.estimated_delivery
    ? new Date(raw.estimated_delivery).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  return {
    id: Number(raw.id),
    order_number: String(raw.order_number),
    restaurant_name: String(raw.restaurant_name || TENANT.displayName),
    placed_at: String(raw.placed_at),
    estimated_delivery: eta,
    status: raw.status,
    order_type: (raw.order_type as CustomerOrder["order_type"]) || "delivery",
    table_label: raw.table_label ? String(raw.table_label) : "",
    placed_by_name: raw.placed_by_name ? String(raw.placed_by_name) : null,
    items: (raw.items || []).map((item) => ({
      menu_item_id: item.menu_item_id ?? item.menu_item,
      item_name: item.item_name,
      quantity: item.quantity,
      unit_price: num(item.unit_price),
      total_price: num(item.total_price),
      modifiers: (item.modifiers || []).map((m) => m.modifier_name),
    })),
    subtotal: num(raw.subtotal),
    delivery_fee: num(raw.delivery_fee),
    tax_amount: num(raw.tax_amount),
    tip_amount: num(raw.tip_amount),
    total: num(raw.total),
    delivery_address: address,
    payment_method:
      (raw.payment_method as PaymentMethod) || fallbackPayment || "cod",
    payment_status: (raw.payment_status as CustomerOrder["payment_status"]) || null,
    loyalty_points_awarded: Number(raw.loyalty_points_awarded ?? 0),
    rating: raw.rating
      ? { score: Number(raw.rating.score), comment: raw.rating.comment }
      : null,
    rider:
      raw.rider && typeof raw.rider === "object"
        ? {
            name: String(
              (raw.rider as { name?: string; full_name?: string }).name ||
                (raw.rider as { full_name?: string }).full_name ||
                ""
            ),
            phone: String(
              (raw.rider as { phone?: string }).phone || ""
            ),
          }
        : raw.rider_name
          ? {
              name: String(raw.rider_name),
              phone: String(raw.rider_phone || ""),
            }
          : undefined,
  };
}

// ── Public / menu / restaurant ──────────────────────────────────────

export async function fetchMenuCatalog(): Promise<MenuCatalogResponse> {
  return apiFetch<MenuCatalogResponse>("/api/menu/categories/catalog/");
}

function mapRestaurantStatus(raw: Record<string, unknown>): RestaurantStatus {
  const tax = Number(raw.tax_rate ?? 0.16);
  const digital = Number(raw.digital_tax_rate ?? 0.08);
  const hoursRaw = raw.operating_hours;
  const operating_hours =
    hoursRaw && typeof hoursRaw === "object" && !Array.isArray(hoursRaw)
      ? (hoursRaw as OperatingHours)
      : undefined;
  return {
    id: Number(raw.id),
    name: String(raw.name ?? TENANT.displayName),
    slug: String(raw.slug ?? TENANT.restaurantSlug),
    description: raw.description ? String(raw.description) : undefined,
    phone: raw.phone ? String(raw.phone) : undefined,
    email: raw.email ? String(raw.email) : undefined,
    address: raw.address ? String(raw.address) : undefined,
    website: raw.website ? String(raw.website) : undefined,
    facebook_url: raw.facebook_url ? String(raw.facebook_url) : undefined,
    instagram_url: raw.instagram_url ? String(raw.instagram_url) : undefined,
    maps_url: raw.maps_url ? String(raw.maps_url) : undefined,
    logo_url: raw.logo_url ? String(raw.logo_url) : undefined,
    operating_hours,
    is_accepting_orders: Boolean(raw.is_accepting_orders),
    delivery_fee: Number(raw.delivery_fee ?? 0),
    min_order_amount: Number(raw.min_order_amount ?? 0),
    estimated_delivery_minutes: Number(raw.estimated_delivery_minutes ?? 25),
    tax_rate: tax > 0 && tax < 1 ? tax : tax / 100,
    digital_tax_rate: digital > 0 && digital < 1 ? digital : digital / 100,
  };
}

/**
 * Live open / paused status for the baked tenant only.
 * Uses slug (or id) — never picks an arbitrary restaurant from a list.
 */
export type PaymentMethodsPayload = {
  methods: import("@/types").PaymentMethod[];
  /** Admin-enabled till options (Cash always included). */
  till_methods: import("@/types").PaymentMethod[];
  details: Partial<
    Record<
      import("@/types").PaymentMethod,
      import("@/types").PaymentMethodDetails
    >
  >;
};

const ALLOWED_PAYMENT_METHODS = new Set([
  "cod",
  "jazzcash",
  "easypaisa",
  "jazzcash_transfer",
  "easypaisa_transfer",
]);

export async function fetchPaymentMethods(): Promise<PaymentMethodsPayload> {
  const slug = encodeURIComponent(TENANT.restaurantSlug);
  try {
    const data = await apiFetch<{
      methods?: string[];
      till_methods?: string[];
      details?: Record<string, import("@/types").PaymentMethodDetails>;
    }>(`/api/restaurant/${slug}/payment-methods/`);
    const filterMethods = (list: string[] | undefined) =>
      (list || [])
        .map(String)
        .filter((m): m is import("@/types").PaymentMethod =>
          ALLOWED_PAYMENT_METHODS.has(m)
        );
    const methods = filterMethods(data.methods);
    const till_methods = filterMethods(data.till_methods);
    const details: PaymentMethodsPayload["details"] = {};
    const rawDetails = data.details || {};
    for (const method of [...methods, ...till_methods]) {
      const row = rawDetails[method];
      if (row?.account_number) {
        details[method] = {
          account_number: String(row.account_number),
          account_title: String(row.account_title || ""),
          label: String(row.label || method),
        };
      }
    }
    return {
      methods: methods.length ? methods : ["cod"],
      till_methods: till_methods.length ? till_methods : ["cod"],
      details,
    };
  } catch {
    return { methods: ["cod"], till_methods: ["cod"], details: {} };
  }
}

export async function fetchRestaurantStatus(): Promise<RestaurantStatus | null> {
  const slug = encodeURIComponent(TENANT.restaurantSlug);
  try {
    const raw = await apiFetch<Record<string, unknown>>(
      `/api/restaurant/${slug}/?_=${Date.now()}`,
      {
        headers: { "Cache-Control": "no-cache" },
        cache: "no-store",
      }
    );
    const status = mapRestaurantStatus(raw);
    if (status.id !== TENANT.restaurantId) {
      throw new Error(
        `Tenant mismatch: baked id ${TENANT.restaurantId} vs API id ${status.id}`
      );
    }
    return status;
  } catch (primary) {
    // Fallback by primary key if slug route fails (legacy proxies)
    try {
      const raw = await apiFetch<Record<string, unknown>>(
        `/api/restaurant/${TENANT.restaurantId}/?_=${Date.now()}`,
        {
          headers: { "Cache-Control": "no-cache" },
          cache: "no-store",
        }
      );
      return mapRestaurantStatus(raw);
    } catch {
      throw primary;
    }
  }
}

// ── Auth ────────────────────────────────────────────────────────────

export async function login(
  email: string,
  password: string
): Promise<{ access: string; refresh: string }> {
  const data = await apiFetch<{ access: string; refresh: string }>(
    "/api/auth/jwt/create/",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }
  );
  await saveTokens(data.access, data.refresh);
  return data;
}

/** Exchange a Google ID token for app JWTs. */
export async function loginWithGoogle(
  idToken: string
): Promise<{ access: string; refresh: string }> {
  const data = await apiFetch<{ access: string; refresh: string }>(
    "/api/auth/google/",
    {
      method: "POST",
      body: JSON.stringify({
        id_token: idToken,
        restaurant_id: TENANT.restaurantId,
      }),
    }
  );
  await saveTokens(data.access, data.refresh);
  return data;
}

export async function register(input: {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
}): Promise<void> {
  const body: Record<string, string> = {
    email: input.email.trim(),
    password: input.password,
    re_password: input.password,
    full_name: input.full_name.trim(),
    role: "customer",
  };
  const phone = input.phone?.trim();
  if (phone) body.phone = phone;

  await apiFetch("/api/auth/users/", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Update signed-in user's phone (legacy / admin). Prefer OTP confirm. */
export async function updateMyPhone(phone: string): Promise<CustomerProfile> {
  const normalized = phone.trim();
  await apiFetch(
    "/api/auth/users/me/",
    {
      method: "PATCH",
      body: JSON.stringify({ phone: normalized || null }),
    },
    true
  );
  return fetchMe();
}

/** Request email OTP before adding/changing phone (auth required). */
export async function requestPhoneChange(phone: string): Promise<{
  detail?: string;
  email_hint?: string;
  expires_in?: number;
  resend_in?: number;
}> {
  return apiFetch(
    "/api/auth/phone-change/request/",
    {
      method: "POST",
      body: JSON.stringify({ phone: phone.trim() }),
    },
    true
  );
}

/** Best-effort cancel when the customer leaves the phone OTP flow. */
export async function cancelPhoneChange(): Promise<void> {
  try {
    await apiFetch(
      "/api/auth/phone-change/cancel/",
      { method: "POST", body: JSON.stringify({}) },
      true
    );
  } catch {
    /* ignore */
  }
}

/** Verify OTP and save the new phone number. */
export async function confirmPhoneChange(input: {
  phone: string;
  otp: string;
}): Promise<CustomerProfile> {
  await apiFetch(
    "/api/auth/phone-change/confirm/",
    {
      method: "POST",
      body: JSON.stringify({
        phone: input.phone.trim(),
        otp: input.otp.trim(),
      }),
    },
    true
  );
  return fetchMe();
}

export async function fetchMe(): Promise<CustomerProfile> {
  try {
    const raw = await apiFetch<ApiUser>("/api/accounts/me/", {}, true);
    return mapUserToCustomer(raw);
  } catch {
    const raw = await apiFetch<ApiUser>("/api/auth/users/me/", {}, true);
    return mapUserToCustomer(raw);
  }
}

export async function logout(): Promise<void> {
  await clearTokens();
  try {
    const { signOutGoogle } = await import("./googleAuth");
    await signOutGoogle();
  } catch {
    /* Google may be unconfigured */
  }
}

// ── Addresses ───────────────────────────────────────────────────────

export async function fetchAddresses(): Promise<Address[]> {
  const data = await apiFetch<unknown>("/api/accounts/addresses/", {}, true);
  return unwrapList<ApiAddress>(data).map(mapAddress);
}

export async function createAddress(input: {
  label: Address["label"];
  address_line_1: string;
  address_line_2?: string;
  city: string;
  is_default?: boolean;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<Address> {
  const raw = await apiFetch<ApiAddress>(
    "/api/accounts/addresses/",
    {
      method: "POST",
      body: JSON.stringify({
        label: LABEL_TO_API[input.label],
        address_line_1: input.address_line_1.trim(),
        ...(input.address_line_2?.trim()
          ? { address_line_2: input.address_line_2.trim() }
          : {}),
        city: input.city.trim() || "City",
        is_default: input.is_default ?? true,
        latitude: roundCoord(input.latitude),
        longitude: roundCoord(input.longitude),
      }),
    },
    true
  );
  return mapAddress(raw);
}

export async function guestCheckout(input: {
  full_name: string;
  phone: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
  label?: Address["label"];
}): Promise<{ access: string; refresh: string; address: Address }> {
  const data = await apiFetch<{
    access: string;
    refresh: string;
    address: ApiAddress;
  }>("/api/accounts/guest-checkout/", {
    method: "POST",
    body: JSON.stringify({
      full_name: input.full_name.trim(),
      phone: input.phone.trim(),
      address_line_1: input.address_line_1.trim(),
      ...(input.address_line_2?.trim()
        ? { address_line_2: input.address_line_2.trim() }
        : {}),
      city: input.city.trim() || "City",
      latitude: roundCoord(input.latitude),
      longitude: roundCoord(input.longitude),
      label: LABEL_TO_API[input.label || "Other"],
    }),
  });
  await saveTokens(data.access, data.refresh);
  return {
    access: data.access,
    refresh: data.refresh,
    address: mapAddress(data.address),
  };
}

export async function setDefaultAddress(id: number): Promise<Address> {
  const raw = await apiFetch<ApiAddress>(
    `/api/accounts/addresses/${id}/set_default/`,
    { method: "POST", body: JSON.stringify({}) },
    true
  );
  return mapAddress(raw);
}

// ── Orders & payments ───────────────────────────────────────────────

export async function createOrder(input: {
  /** Ignored — always uses baked TENANT.restaurantId */
  restaurantId?: number;
  deliveryAddressId: number | null;
  orderType: "delivery" | "pickup";
  specialInstructions?: string;
  tipAmount?: number;
  voucherCode?: string;
  items: CartItem[];
  paymentMethod: PaymentMethod;
  transferReference?: string;
  proofImageUri?: string | null;
}): Promise<CreateOrderResult> {
  // Omit blank optional strings — DRF CharField rejects "" unless allow_blank=True.
  const kitchenNotes = input.specialInstructions?.trim() || "";
  const voucherCode = input.voucherCode?.trim() || "";
  const payload: Record<string, unknown> = {
    restaurant_id: TENANT.restaurantId,
    order_type: input.orderType,
    tip_amount: input.orderType === "delivery" ? input.tipAmount || 0 : 0,
    items: input.items.map((item) => {
      const notes = item.notes?.trim() || "";
      const isReward = item.loyalty_reward_id != null;
      const row: Record<string, unknown> = {
        menu_item_id: item.menu_item.id,
        quantity: isReward ? 1 : item.quantity,
        modifiers: isReward
          ? []
          : item.selected_modifiers.map((m) => ({
              modifier_id: m.id,
            })),
      };
      if (notes) row.notes = notes;
      if (isReward) row.loyalty_reward_id = item.loyalty_reward_id;
      return row;
    }),
  };
  if (input.orderType === "delivery" && input.deliveryAddressId != null) {
    payload.delivery_address_id = input.deliveryAddressId;
  }
  if (kitchenNotes) {
    payload.special_instructions = kitchenNotes;
  }
  if (voucherCode) {
    payload.voucher_code = voucherCode;
  }

  const order = await apiFetch<ApiOrder>(
    "/api/orders/",
    { method: "POST", body: JSON.stringify(payload) },
    true
  );

  let paymentRedirectUrl: string | null = null;
  try {
    const isTransfer =
      input.paymentMethod === "jazzcash_transfer" ||
      input.paymentMethod === "easypaisa_transfer";
    if (isTransfer && input.proofImageUri) {
      const form = new FormData();
      form.append("order_id", String(order.id));
      form.append("method", input.paymentMethod);
      if (input.transferReference?.trim()) {
        form.append("transfer_reference", input.transferReference.trim());
      }
      const uri = input.proofImageUri;
      const name = uri.split("/").pop() || "payment-proof.jpg";
      const lower = name.toLowerCase();
      const type = lower.endsWith(".png")
        ? "image/png"
        : lower.endsWith(".webp")
          ? "image/webp"
          : "image/jpeg";
      form.append("proof_image", {
        uri,
        name,
        type,
      } as unknown as Blob);
      const pay = await apiFetch<unknown>(
        "/api/payments/initiate/",
        { method: "POST", body: form },
        true
      );
      paymentRedirectUrl = pickPaymentRedirect(pay);
    } else {
      const body: Record<string, unknown> = {
        order_id: order.id,
        method: input.paymentMethod,
      };
      if (isTransfer && input.transferReference?.trim()) {
        body.transfer_reference = input.transferReference.trim();
      }
      const pay = await apiFetch<unknown>(
        "/api/payments/initiate/",
        { method: "POST", body: JSON.stringify(body) },
        true
      );
      paymentRedirectUrl = pickPaymentRedirect(pay);
    }
  } catch (e) {
    const cause = e instanceof Error ? e.message : "Payment request failed";
    throw new PaymentInitiateError(order.id, cause);
  }

  // Prefer full detail (includes nested items after create)
  try {
    const detail = await apiFetch<ApiOrder>(`/api/orders/${order.id}/`, {}, true);
    return {
      order: mapOrder(detail, input.paymentMethod),
      paymentRedirectUrl,
    };
  } catch {
    return {
      order: mapOrder(order, input.paymentMethod),
      paymentRedirectUrl,
    };
  }
}

export async function fetchOrders(): Promise<CustomerOrder[]> {
  const data = await apiFetch<unknown>("/api/orders/", {}, true);
  return unwrapList<ApiOrder>(data).map((o) => mapOrder(o));
}

export async function fetchOrderDetail(id: number): Promise<CustomerOrder> {
  const raw = await apiFetch<ApiOrder>(`/api/orders/${id}/`, {}, true);
  return mapOrder(raw);
}

export async function fetchActiveOrders(): Promise<CustomerOrder[]> {
  const data = await apiFetch<unknown>("/api/orders/active/", {}, true);
  const list = unwrapList<ApiOrder>(data);
  // Active list may be slim — hydrate detail when items missing
  const hydrated = await Promise.all(
    list.map(async (o) => {
      if (o.items && o.items.length > 0) return mapOrder(o);
      try {
        return await fetchOrderDetail(o.id);
      } catch {
        return mapOrder(o);
      }
    })
  );
  return hydrated;
}

export async function rateOrder(
  orderId: number,
  score: number,
  comment = ""
): Promise<{ score: number; comment: string }> {
  return apiFetch(
    `/api/orders/${orderId}/rate/`,
    {
      method: "POST",
      body: JSON.stringify({ score, comment }),
    },
    true
  );
}

// ── Favorites & loyalty ─────────────────────────────────────────────

export async function fetchFavoriteIds(): Promise<number[]> {
  const data = await apiFetch<{ ids: number[] }>(
    "/api/accounts/favorites/ids/",
    {},
    true
  );
  return Array.isArray(data?.ids) ? data.ids.map(Number) : [];
}

export async function toggleFavorite(
  menuItemId: number
): Promise<{ favorited: boolean; menu_item_id: number }> {
  return apiFetch(
    "/api/accounts/favorites/toggle/",
    {
      method: "POST",
      body: JSON.stringify({ menu_item_id: menuItemId }),
    },
    true
  );
}

export async function fetchLoyalty(): Promise<LoyaltySummary> {
  const raw = await apiFetch<LoyaltySummary>(
    "/api/accounts/profile/loyalty/",
    {},
    true
  );
  return {
    loyalty_points: Number(raw.loyalty_points ?? 0),
    loyalty_tier: (raw.loyalty_tier || "Member") as LoyaltySummary["loyalty_tier"],
    orders_count: Number(raw.orders_count ?? 0),
    lifetime_spend: Number(raw.lifetime_spend ?? 0),
    favorites_count: Number(raw.favorites_count ?? 0),
    points_per_rupees: Number(raw.points_per_rupees ?? 100),
  };
}

export type LoyaltyReward = {
  id: number;
  restaurant_id: number;
  title: string;
  description: string;
  points_cost: number;
  image_url: string;
  menu_item_id: number | null;
  menu_item_name: string | null;
  menu_item_price: number | string | null;
};

export async function fetchLoyaltyRewards(): Promise<LoyaltyReward[]> {
  const data = await apiFetch<unknown>("/api/accounts/rewards/", {}, true);
  return unwrapList<LoyaltyReward>(data).map((r) => ({
    id: Number(r.id),
    restaurant_id: Number(r.restaurant_id),
    title: String(r.title ?? ""),
    description: String(r.description ?? ""),
    points_cost: Number(r.points_cost ?? 0),
    image_url: String(r.image_url ?? ""),
    menu_item_id: r.menu_item_id != null ? Number(r.menu_item_id) : null,
    menu_item_name: r.menu_item_name ? String(r.menu_item_name) : null,
    menu_item_price:
      r.menu_item_price != null ? Number(r.menu_item_price) : null,
  }));
}

export async function redeemLoyaltyReward(rewardId: number): Promise<{
  id: number;
  points_spent: number;
  loyalty_points: number;
  order_id: number | null;
  order_number: string | null;
  message?: string;
}> {
  const raw = await apiFetch<{
    id: number;
    points_spent: number;
    loyalty_points: number;
    order_id?: number | null;
    order_number?: string | null;
    message?: string;
  }>(
    `/api/accounts/rewards/${rewardId}/redeem/`,
    { method: "POST", body: JSON.stringify({}) },
    true
  );
  return {
    id: Number(raw.id),
    points_spent: Number(raw.points_spent ?? 0),
    loyalty_points: Number(raw.loyalty_points ?? 0),
    order_id: raw.order_id != null ? Number(raw.order_id) : null,
    order_number: raw.order_number ? String(raw.order_number) : null,
    message: raw.message,
  };
}

// ── Staff / Waiter ───────────────────────────────────────────────────

export async function fetchTables(): Promise<RestaurantTable[]> {
  const data = await apiFetch<unknown>("/api/restaurant/tables/", {}, true);
  return unwrapList<{
    id: number;
    label: string;
    is_active: boolean;
    sort_order?: number;
  }>(data).map((t) => ({
    id: Number(t.id),
    label: String(t.label),
    is_active: Boolean(t.is_active),
    sort_order: Number(t.sort_order ?? 0),
  }));
}

export async function placeWaiterOrder(input: {
  table_id?: number | null;
  guest_name?: string;
  special_instructions?: string;
  payment_method?: string;
  settle_now?: boolean;
  items: Array<{ menu_item_id: number; quantity: number; notes?: string }>;
}): Promise<CustomerOrder> {
  const raw = await apiFetch<ApiOrder>(
    "/api/orders/waiter/",
    {
      method: "POST",
      body: JSON.stringify({
        table_id: input.table_id ?? null,
        guest_name: input.guest_name || "",
        special_instructions: input.special_instructions || "",
        payment_method: input.payment_method || "cod",
        settle_now: Boolean(input.settle_now),
        items: input.items,
      }),
    },
    true
  );
  return mapOrder(raw);
}

export async function fetchMyWaiterOrders(): Promise<CustomerOrder[]> {
  const data = await apiFetch<unknown>("/api/orders/waiter/", {}, true);
  return unwrapList<ApiOrder>(data).map((raw) => mapOrder(raw));
}

export async function updateWaiterPayment(
  orderId: number,
  payment_method: string
): Promise<CustomerOrder> {
  const raw = await apiFetch<ApiOrder>(
    `/api/orders/waiter/${orderId}/payment/`,
    {
      method: "PATCH",
      body: JSON.stringify({ payment_method }),
    },
    true
  );
  return mapOrder(raw);
}

export async function updateOrderStatus(
  orderId: number,
  status: OrderStatus
): Promise<CustomerOrder> {
  const raw = await apiFetch<ApiOrder>(
    `/api/orders/${orderId}/update_status/`,
    {
      method: "PATCH",
      body: JSON.stringify({ status }),
    },
    true
  );
  return mapOrder(raw);
}

/** Request a 6-digit email OTP to reset password. */
export async function requestPasswordReset(email: string): Promise<{
  expires_in?: number;
  resend_in?: number;
}> {
  return apiFetch<{
    expires_in?: number;
    resend_in?: number;
    detail?: string;
  }>(
    "/api/auth/password-reset/request/",
    {
      method: "POST",
      body: JSON.stringify({ email: email.trim() }),
    },
    false
  );
}

/** Invalidate an outstanding OTP when the customer leaves the reset flow. */
export async function cancelPasswordReset(email: string): Promise<void> {
  try {
    await apiFetch(
      "/api/auth/password-reset/cancel/",
      {
        method: "POST",
        body: JSON.stringify({ email: email.trim() }),
      },
      false
    );
  } catch {
    // Best-effort — UI should still clear local timer state.
  }
}

/** Validate the email OTP before showing the new-password form. */
export async function verifyPasswordResetOtp(input: {
  email: string;
  otp: string;
}): Promise<void> {
  await apiFetch(
    "/api/auth/password-reset/verify/",
    {
      method: "POST",
      body: JSON.stringify({
        email: input.email.trim(),
        otp: input.otp.trim(),
      }),
    },
    false
  );
}

/** After OTP is verified, set a new password. */
export async function confirmPasswordReset(input: {
  email: string;
  otp: string;
  new_password: string;
}): Promise<void> {
  await apiFetch(
    "/api/auth/password-reset/confirm/",
    {
      method: "POST",
      body: JSON.stringify({
        email: input.email.trim(),
        otp: input.otp.trim(),
        new_password: input.new_password,
      }),
    },
    false
  );
}

/**
 * Delete the signed-in account.
 * Password accounts: pass currentPassword.
 * Google / no-password accounts: pass { confirm: true }.
 */
export async function deleteAccount(
  input: string | { confirm: true }
): Promise<void> {
  const body =
    typeof input === "string"
      ? { current_password: input }
      : { confirm: true };
  try {
    await apiFetch(
      "/api/accounts/me/",
      {
        method: "DELETE",
        body: JSON.stringify(body),
      },
      true
    );
  } catch (e) {
    // Fallback for older backends that only expose Djoser delete.
    if (typeof input === "string") {
      await apiFetch(
        "/api/auth/users/me/",
        {
          method: "DELETE",
          body: JSON.stringify({ current_password: input }),
        },
        true
      );
    } else {
      throw e;
    }
  }
  await clearTokens();
}

/** Retry / resume payment for an existing order (wallet redirect when available). */
export async function initiatePaymentForOrder(input: {
  orderId: number;
  paymentMethod: PaymentMethod;
  transferReference?: string;
}): Promise<{ redirectUrl: string | null }> {
  const body: Record<string, unknown> = {
    order_id: input.orderId,
    method: input.paymentMethod,
  };
  if (input.transferReference?.trim()) {
    body.transfer_reference = input.transferReference.trim();
  }
  const pay = await apiFetch<unknown>(
    "/api/payments/initiate/",
    { method: "POST", body: JSON.stringify(body) },
    true
  );
  return { redirectUrl: pickPaymentRedirect(pay) };
}

export type VoucherValidation = {
  code: string;
  discount_amount: number;
  discount_percent?: number | null;
  message?: string;
};

export type LiveVoucher = {
  id: number;
  code: string;
  description: string;
  discount_type: "fixed" | "percent" | string;
  discount_value: number;
  max_discount: number | null;
  min_subtotal: number;
  allow_guests: boolean;
  allow_customers: boolean;
  valid_until: string | null;
};

/** Active promo codes published by the restaurant for this tenant. */
export async function fetchLiveVouchers(
  audience: "guest" | "customer" = "guest"
): Promise<LiveVoucher[]> {
  try {
    const data = await apiFetch<unknown>(
      `/api/vouchers/?restaurant_id=${TENANT.restaurantId}&audience=${audience}`,
      {},
      false
    );
    return unwrapList<Record<string, unknown>>(data).map((raw) => ({
      id: Number(raw.id),
      code: String(raw.code ?? "").toUpperCase(),
      description: String(raw.description ?? ""),
      discount_type: String(raw.discount_type ?? "fixed"),
      discount_value: Number(raw.discount_value ?? 0),
      max_discount:
        raw.max_discount != null && raw.max_discount !== ""
          ? Number(raw.max_discount)
          : null,
      min_subtotal: Number(raw.min_subtotal ?? 0),
      allow_guests: raw.allow_guests !== false,
      allow_customers: raw.allow_customers !== false,
      valid_until: raw.valid_until ? String(raw.valid_until) : null,
    }));
  } catch {
    return [];
  }
}

export function formatVoucherOffer(v: LiveVoucher): string {
  if (v.discount_type === "percent") {
    const cap =
      v.max_discount != null && Number.isFinite(v.max_discount)
        ? ` (up to Rs. ${v.max_discount})`
        : "";
    return `${v.discount_value}% off${cap}`;
  }
  return `Rs. ${v.discount_value} off`;
}

/** Register an Expo/FCM device token for order push (best-effort paths). */
export async function registerDevicePushToken(input: {
  token: string;
  platform: string;
  provider?: string;
}): Promise<void> {
  const paths = [
    "/api/accounts/devices/",
    "/api/devices/register/",
    "/api/notifications/register/",
  ];
  let lastErr: unknown = null;
  for (const path of paths) {
    try {
      await apiFetch(
        path,
        {
          method: "POST",
          body: JSON.stringify({
            token: input.token,
            platform: input.platform,
            provider: input.provider || "expo",
          }),
        },
        true
      );
      return;
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : "";
      if (/not found|404/i.test(msg)) continue;
      throw e;
    }
  }
  if (lastErr) throw lastErr;
}

/** Best-effort voucher validate — returns null if restaurant has no voucher API. */
export async function validateVoucher(input: {
  code: string;
  subtotal: number;
}): Promise<VoucherValidation | null> {
  const code = input.code.trim();
  if (!code) return null;
  const paths = [
    "/api/vouchers/validate/",
    "/api/orders/validate-voucher/",
    "/api/promotions/validate/",
  ];
  let lastErr: unknown = null;
  for (const path of paths) {
    try {
      const data = await apiFetch<Record<string, unknown>>(
        path,
        {
          method: "POST",
          body: JSON.stringify({
            code,
            subtotal: input.subtotal,
            restaurant_id: TENANT.restaurantId,
          }),
        },
        true
      );
      const discount = Number(
        data.discount_amount ?? data.discount ?? data.amount ?? 0
      );
      return {
        code: String(data.code || code),
        discount_amount: Number.isFinite(discount) ? discount : 0,
        discount_percent:
          data.discount_percent != null
            ? Number(data.discount_percent)
            : null,
        message:
          typeof data.message === "string" ? data.message : undefined,
      };
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : "";
      // Try next path on 404-ish responses
      if (/not found|404|no such/i.test(msg)) continue;
      throw e;
    }
  }
  if (lastErr) throw lastErr;
  return null;
}

export { API_BASE };
