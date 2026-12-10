import type {
  PaginatedResponse,
  Product,
  ProductVariant,
  SubOrder,
  SubOrderStatus,
  VendorAnalyticsResponse,
} from "../../types/api";
import { baseApi } from "./baseApi";

export interface VendorCreateProductPayload {
  title: string;
  description: string;
  category_id: string;
  gst_rate: string;
  variants: Array<{
    sku: string;
    attributes: Record<string, string>;
    retail_price: string;
    bulk_price: string;
    min_bulk_qty: number;
    stock_quantity: number;
    is_default: boolean;
  }>;
  images?: Array<{
    image_url: string;
    alt_text?: string;
    display_order?: number;
  }>;
}

export const vendorApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getVendorAnalytics: builder.query<VendorAnalyticsResponse, void>({
      query: () => "/orders/vendor/analytics/",
      providesTags: ["VendorAnalytics"],
    }),
    getVendorSubOrders: builder.query<PaginatedResponse<SubOrder>, { status?: string } | void>({
      query: (params) =>
        params && params.status
          ? `/orders/vendor/sub-orders/?status=${encodeURIComponent(params.status)}`
          : "/orders/vendor/sub-orders/",
      providesTags: ["Orders"],
    }),
    updateSubOrderStatus: builder.mutation<
      SubOrder,
      { sub_order_id: string; status: SubOrderStatus; tracking_id?: string }
    >({
      query: ({ sub_order_id, status, tracking_id }) => ({
        url: `/orders/vendor/sub-orders/${sub_order_id}/status/`,
        method: "PATCH",
        body: { status, ...(tracking_id !== undefined ? { tracking_id } : {}) },
      }),
      invalidatesTags: ["Orders", "VendorAnalytics", "Products"],
    }),
    getVendorProducts: builder.query<PaginatedResponse<Product>, void>({
      query: () => "/products/vendor/products/",
      providesTags: ["Products"],
    }),
    createVendorProduct: builder.mutation<Product, VendorCreateProductPayload>({
      query: (body) => ({
        url: "/products/vendor/products/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Products", "VendorAnalytics"],
    }),
    quickUpdateVariant: builder.mutation<
      ProductVariant,
      {
        variant_id: string;
        stock_quantity?: number;
        retail_price?: string;
        bulk_price?: string;
        min_bulk_qty?: number;
      }
    >({
      query: ({ variant_id, ...body }) => ({
        url: `/products/vendor/variants/${variant_id}/quick-update/`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Products", "VendorAnalytics"],
    }),
  }),
});

export const {
  useGetVendorAnalyticsQuery,
  useGetVendorSubOrdersQuery,
  useUpdateSubOrderStatusMutation,
  useGetVendorProductsQuery,
  useCreateVendorProductMutation,
  useQuickUpdateVariantMutation,
} = vendorApi;
