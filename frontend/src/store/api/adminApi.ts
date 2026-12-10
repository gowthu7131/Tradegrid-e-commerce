import type { PaginatedResponse, VendorSummary } from "../../types/api";
import { baseApi } from "./baseApi";

export interface AdminVendorRecord extends VendorSummary {
  owner_email: string;
  owner_name: string;
  business_address: string;
  pincode: string;
  created_at: string;
}

export const adminApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAdminVendors: builder.query<PaginatedResponse<AdminVendorRecord>, void>({
      query: () => "/accounts/admin/vendors/",
      providesTags: ["Vendors"],
    }),
    verifyAdminVendor: builder.mutation<
      AdminVendorRecord,
      { vendor_id: string; is_verified: boolean }
    >({
      query: ({ vendor_id, is_verified }) => ({
        url: `/accounts/admin/vendors/${vendor_id}/verify/`,
        method: "POST",
        body: { is_verified },
      }),
      invalidatesTags: ["Vendors", "Products"],
    }),
  }),
});

export const { useGetAdminVendorsQuery, useVerifyAdminVendorMutation } = adminApi;
