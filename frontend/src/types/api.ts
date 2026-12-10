export type UserRole = "CUSTOMER" | "VENDOR" | "ADMIN";

export interface VendorSummary {
  id: string;
  store_name: string;
  slug: string;
  gstin: string;
  is_verified: boolean;
  verified_at: string | null;
  rating: string;
  city?: string;
  state?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  role: UserRole;
  is_verified_vendor: boolean;
  vendor_profile: VendorSummary | null;
  date_joined: string;
}

export interface AuthResponse {
  user: UserProfile;
  access: string;
  refresh: string;
}

export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  icon_name: string;
  is_active: boolean;
  children: CategoryNode[];
}

export interface CategoryFlat {
  id: string;
  name: string;
  slug: string;
  icon_name: string;
  parent: string | null;
  parent_slug: string | null;
  is_active: boolean;
}

export interface ProductVariant {
  id: string;
  sku: string;
  attributes: Record<string, string>;
  retail_price: string;
  bulk_price: string;
  min_bulk_qty: number;
  stock_quantity: number;
  is_default: boolean;
  updated_at: string;
}

export interface ProductImage {
  id: string;
  image_url: string;
  alt_text: string;
  display_order: number;
}

export interface Product {
  id: string;
  title: string;
  slug: string;
  description: string;
  gst_rate: string;
  is_active: boolean;
  vendor: VendorSummary;
  category: CategoryFlat;
  variants: ProductVariant[];
  images: ProductImage[];
  starting_retail_price?: string;
  created_at: string;
  updated_at: string;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface SpotlightResponse {
  query: string;
  products: Array<{
    id: string;
    title: string;
    slug: string;
    vendor_name: string;
    category_name: string;
    starting_price: string | null;
    gst_rate: string;
    thumbnail_url: string | null;
  }>;
  skus: Array<{
    id: string;
    sku: string;
    product_title: string;
    product_slug: string;
    vendor_name: string;
    retail_price: string;
    bulk_price: string;
    min_bulk_qty: number;
    stock_quantity: number;
  }>;
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    icon_name: string;
    parent_name: string | null;
  }>;
  vendors: Array<{
    id: string;
    store_name: string;
    slug: string;
    gstin: string;
    city: string;
    rating: string;
  }>;
}

export interface CartItemPayload {
  id: string;
  variant_id: string;
  product_id: string;
  product_title: string;
  product_slug: string;
  thumbnail_url: string | null;
  sku: string;
  attributes: Record<string, string>;
  quantity: number;
  stock_quantity: number;
  retail_price: string;
  bulk_price: string;
  min_bulk_qty: number;
  unit_price_applied: string;
  tier_applied: "RETAIL" | "BULK";
  gst_rate: string;
  line_subtotal: string;
  line_gst: string;
  line_total: string;
  savings_vs_retail: string;
  units_to_bulk_tier: number;
}

export interface CartVendorGroup {
  vendor: {
    id: string;
    store_name: string;
    slug: string;
    gstin: string;
    is_verified: boolean;
  };
  items: CartItemPayload[];
  subtotal_amount: string;
  gst_amount: string;
  total_amount: string;
}

export interface CartPayload {
  id: string | null;
  guest_token: string | null;
  vendor_groups: CartVendorGroup[];
  summary: {
    vendor_count: number;
    item_count: number;
    total_units: number;
    subtotal_amount: string;
    gst_amount: string;
    total_amount: string;
    bulk_savings: string;
  };
}

export interface ShippingAddress {
  full_name: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export type SubOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PACKED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderItemSnapshot {
  id: string;
  variant: string | null;
  product_title_snapshot: string;
  sku_snapshot: string;
  attributes_snapshot: Record<string, string>;
  quantity: number;
  unit_price_applied: string;
  tier_applied: "RETAIL" | "BULK";
  gst_rate_applied: string;
  line_subtotal: string;
  line_gst: string;
  line_total: string;
}

export interface SubOrder {
  id: string;
  sub_order_number: string;
  master_order_number: string;
  payment_status: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  customer_email: string;
  shipping_address: ShippingAddress;
  vendor: VendorSummary;
  subtotal_amount: string;
  gst_amount: string;
  total_amount: string;
  status: SubOrderStatus;
  tracking_id: string;
  items: OrderItemSnapshot[];
  created_at: string;
  updated_at: string;
}

export interface MasterOrder {
  id: string;
  order_number: string;
  customer_email: string;
  shipping_address: ShippingAddress;
  subtotal_amount: string;
  gst_amount: string;
  total_amount: string;
  payment_status: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  sub_orders: SubOrder[];
  created_at: string;
  updated_at: string;
}

export interface CreateRazorpayOrderResponse {
  payment_transaction_id: string;
  master_order_id: string;
  order_number: string;
  razorpay_order_id: string;
  amount_paise: number;
  currency: string;
  key_id: string;
}

export interface SimulatePaymentResponse {
  status: string;
  master_order_id: string;
  order_number: string;
  payment_status: "PAID";
  razorpay_order_id: string;
  razorpay_payment_id: string;
}

export interface VendorAnalyticsResponse {
  total_revenue: string;
  total_orders: number;
  pending_orders: number;
  active_products: number;
  low_stock_count: number;
  daily_revenue: Array<{
    date: string;
    revenue: string;
    orders: number;
  }>;
  low_stock_variants: Array<{
    id: string;
    sku: string;
    product_id: string;
    product_title: string;
    stock_quantity: number;
    retail_price: string;
    bulk_price: string;
  }>;
}

