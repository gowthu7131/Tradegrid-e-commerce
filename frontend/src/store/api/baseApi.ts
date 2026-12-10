import {
  BaseQueryFn,
  createApi,
  FetchArgs,
  fetchBaseQuery,
  FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import {
  AuthState,
  clearCredentials,
  getStoredGuestToken,
  setCredentials,
} from "../slices/authSlice";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/v1";

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers, { getState }) => {
    const state = getState() as { auth: AuthState };
    const token = state.auth?.accessToken;
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const guestToken = getStoredGuestToken();
    if (guestToken) {
      headers.set("X-Guest-Cart-Token", guestToken);
    }
    return headers;
  },
});

let refreshPromise: Promise<boolean> | null = null;

const baseQueryWithReauth: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  let result = await rawBaseQuery(args, api, extraOptions);

  const requestUrl = typeof args === "string" ? args : args.url;
  const isAuthEndpoint =
    requestUrl.includes("/accounts/login/") ||
    requestUrl.includes("/accounts/token/refresh/") ||
    requestUrl.includes("/accounts/register/");

  if (result.error && result.error.status === 401 && !isAuthEndpoint) {
    const state = api.getState() as { auth: AuthState };
    const refreshToken = state.auth?.refreshToken;

    if (!refreshToken) {
      api.dispatch(clearCredentials());
      return result;
    }

    if (!refreshPromise) {
      refreshPromise = (async () => {
        const refreshResult = await rawBaseQuery(
          {
            url: "/accounts/token/refresh/",
            method: "POST",
            body: { refresh: refreshToken },
          },
          api,
          extraOptions
        );

        if (refreshResult.data && typeof refreshResult.data === "object") {
          const tokens = refreshResult.data as { access: string; refresh?: string };
          api.dispatch(
            setCredentials({
              access: tokens.access,
              refresh: tokens.refresh ?? refreshToken,
            })
          );
          return true;
        }
        api.dispatch(clearCredentials());
        return false;
      })().finally(() => {
        refreshPromise = null;
      });
    }

    const refreshed = await refreshPromise;
    if (refreshed) {
      result = await rawBaseQuery(args, api, extraOptions);
    }
  }

  return result;
};

export const baseApi = createApi({
  reducerPath: "tradegridApi",
  baseQuery: baseQueryWithReauth,
  tagTypes: ["Auth", "Products", "Categories", "Vendors", "Cart", "Orders", "VendorAnalytics"],
  endpoints: () => ({}),
});
