import type {
  CategoryNode,
  PaginatedResponse,
  Product,
  SpotlightResponse,
  VendorSummary,
} from "../../types/api";
import { baseApi } from "./baseApi";

export interface ProductQueryParams {
  category?: string;
  vendor?: string;
  search?: string;
  min_price?: string;
  max_price?: string;
  verified_only?: boolean;
  in_stock?: boolean;
  sort?: "newest" | "price_asc" | "price_desc";
  page?: number;
}

export const catalogApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCategories: builder.query<CategoryNode[], void>({
      query: () => "/products/categories/",
      providesTags: ["Categories"],
    }),
    getProducts: builder.query<PaginatedResponse<Product>, ProductQueryParams>({
      query: (params) => {
        const searchParams = new URLSearchParams();
        if (params.category) searchParams.set("category", params.category);
        if (params.vendor) searchParams.set("vendor", params.vendor);
        if (params.search) searchParams.set("search", params.search);
        if (params.min_price) searchParams.set("min_price", params.min_price);
        if (params.max_price) searchParams.set("max_price", params.max_price);
        if (params.verified_only !== undefined) {
          searchParams.set("verified_only", String(params.verified_only));
        }
        if (params.in_stock) searchParams.set("in_stock", "true");
        if (params.sort) searchParams.set("sort", params.sort);
        if (params.page) searchParams.set("page", String(params.page));
        const qs = searchParams.toString();
        return qs ? `/products/?${qs}` : "/products/";
      },
      providesTags: ["Products"],
    }),
    getProductDetail: builder.query<Product, string>({
      query: (slug) => `/products/${slug}/`,
      providesTags: (_res, _err, slug) => [{ type: "Products", id: slug }],
    }),
    spotlightSearch: builder.query<SpotlightResponse, string>({
      query: (q) => `/products/spotlight/?q=${encodeURIComponent(q)}`,
    }),
    getVerifiedVendors: builder.query<PaginatedResponse<VendorSummary>, void>({
      query: () => "/accounts/vendors/",
      providesTags: ["Vendors"],
    }),
  }),
});

export const {
  useGetCategoriesQuery,
  useGetProductsQuery,
  useGetProductDetailQuery,
  useSpotlightSearchQuery,
  useGetVerifiedVendorsQuery,
} = catalogApi;
