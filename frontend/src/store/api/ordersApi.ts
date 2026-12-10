import type {
  CreateRazorpayOrderResponse,
  MasterOrder,
  PaginatedResponse,
  ShippingAddress,
  SimulatePaymentResponse,
} from "../../types/api";
import { setStoredGuestToken } from "../slices/authSlice";
import { baseApi } from "./baseApi";

export const ordersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    checkout: builder.mutation<
      MasterOrder,
      { shipping_address: ShippingAddress; guest_token?: string | null }
    >({
      query: (body) => ({
        url: "/orders/checkout/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Cart", "Orders", "Products", "VendorAnalytics"],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          await queryFulfilled;
          setStoredGuestToken(null);
        } catch {
          // Handled by caller
        }
      },
    }),
    getCustomerOrders: builder.query<PaginatedResponse<MasterOrder>, void>({
      query: () => "/orders/",
      providesTags: ["Orders"],
    }),
    getCustomerOrderDetail: builder.query<MasterOrder, string>({
      query: (id) => `/orders/${id}/`,
      providesTags: (_res, _err, id) => [{ type: "Orders", id }],
    }),
    createPaymentOrder: builder.mutation<CreateRazorpayOrderResponse, { master_order_id: string }>({
      query: (body) => ({
        url: "/payments/create-order/",
        method: "POST",
        body,
      }),
    }),
    simulatePaymentSuccess: builder.mutation<SimulatePaymentResponse, { master_order_id: string }>({
      query: (body) => ({
        url: "/payments/simulate-success/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Orders", "VendorAnalytics"],
    }),
  }),
});

export const {
  useCheckoutMutation,
  useGetCustomerOrdersQuery,
  useGetCustomerOrderDetailQuery,
  useCreatePaymentOrderMutation,
  useSimulatePaymentSuccessMutation,
} = ordersApi;
