import type { AuthResponse, UserProfile } from "../../types/api";
import {
  clearCredentials,
  getStoredGuestToken,
  setCredentials,
  setStoredGuestToken,
  setUserProfile,
} from "../slices/authSlice";
import { baseApi } from "./baseApi";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  role: "CUSTOMER" | "VENDOR";
  vendor_profile?: {
    store_name: string;
    gstin: string;
    city?: string;
    state?: string;
    pincode?: string;
    business_address?: string;
  };
}

async function mergeGuestCartIfPresent(dispatch: (action: unknown) => unknown) {
  const guestToken = getStoredGuestToken();
  if (!guestToken) return;
  try {
    const mergeThunk = authApi.endpoints.mergeGuestCartOnAuth.initiate({ guest_token: guestToken });
    const outcome = await (dispatch(mergeThunk as unknown) as Promise<{ error?: unknown }>);
    if (!outcome?.error) {
      setStoredGuestToken(null);
    }
  } catch {
    // Non-blocking fallback
  }
}

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation<AuthResponse, LoginPayload>({
      query: (body) => ({
        url: "/accounts/login/",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(
          setCredentials({
            user: data.user,
            access: data.access,
            refresh: data.refresh,
          })
        );
        await mergeGuestCartIfPresent(dispatch);
        dispatch(
          baseApi.util.invalidateTags(["Auth", "Cart", "Orders", "VendorAnalytics", "Vendors"])
        );
      },
    }),
    register: builder.mutation<AuthResponse, RegisterPayload>({
      query: (body) => ({
        url: "/accounts/register/",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        const { data } = await queryFulfilled;
        dispatch(
          setCredentials({
            user: data.user,
            access: data.access,
            refresh: data.refresh,
          })
        );
        await mergeGuestCartIfPresent(dispatch);
        dispatch(baseApi.util.invalidateTags(["Auth", "Cart"]));
      },
    }),
    mergeGuestCartOnAuth: builder.mutation<unknown, { guest_token: string }>({
      query: (body) => ({
        url: "/cart/merge/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Cart"],
    }),
    getMe: builder.query<UserProfile, void>({
      query: () => "/accounts/me/",
      providesTags: ["Auth"],
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setUserProfile(data));
        } catch {
          // Handled by baseQuery
        }
      },
    }),
    logout: builder.mutation<void, { refresh: string | null }>({
      query: ({ refresh }) => ({
        url: "/accounts/logout/",
        method: "POST",
        body: { refresh: refresh ?? "" },
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          // Always clear local credentials on sign out
        } finally {
          dispatch(clearCredentials());
          dispatch(baseApi.util.invalidateTags(["Auth", "Cart", "Orders", "VendorAnalytics"]));
        }
      },
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useGetMeQuery,
  useLogoutMutation,
} = authApi;
