import type { CartPayload } from "../../types/api";
import { clearStoredCartData, setStoredGuestToken } from "../slices/authSlice";
import { baseApi } from "./baseApi";

function syncGuestTokenFromCart(data: CartPayload) {
  if (data.guest_token) {
    setStoredGuestToken(data.guest_token);
  }
}

export const cartApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCart: builder.query<CartPayload, void>({
      query: () => "/cart/",
      providesTags: ["Cart"],
      async onQueryStarted(_arg, { queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          syncGuestTokenFromCart(data);
        } catch {
          // Ignore
        }
      },
    }),
    addToCart: builder.mutation<CartPayload, { variant_id: string; quantity: number }>({
      query: (body) => ({
        url: "/cart/items/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Cart"],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        syncGuestTokenFromCart(data);
        dispatch(cartApi.util.updateQueryData("getCart", undefined, () => data));
      },
    }),
    updateCartItem: builder.mutation<CartPayload, { item_id: string; quantity: number }>({
      query: ({ item_id, quantity }) => ({
        url: `/cart/items/${item_id}/`,
        method: "PATCH",
        body: { quantity },
      }),
      invalidatesTags: ["Cart"],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(cartApi.util.updateQueryData("getCart", undefined, () => data));
      },
    }),
    removeCartItem: builder.mutation<CartPayload, string>({
      query: (item_id) => ({
        url: `/cart/items/${item_id}/`,
        method: "DELETE",
      }),
      invalidatesTags: ["Cart"],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        if (data.guest_token) {
          syncGuestTokenFromCart(data);
        } else {
          setStoredGuestToken(null);
        }
        dispatch(cartApi.util.updateQueryData("getCart", undefined, () => data));
      },
    }),
    clearCart: builder.mutation<CartPayload, void>({
      query: () => ({
        url: "/cart/",
        method: "DELETE",
      }),
      invalidatesTags: ["Cart"],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        clearStoredCartData();
        dispatch(cartApi.util.updateQueryData("getCart", undefined, () => data));
      },
    }),
  }),
});

export const {
  useGetCartQuery,
  useAddToCartMutation,
  useUpdateCartItemMutation,
  useRemoveCartItemMutation,
  useClearCartMutation,
} = cartApi;
