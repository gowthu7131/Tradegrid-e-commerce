import {
  Activity,
  ChevronDown,
  Command,
  LayoutDashboard,
  LogOut,
  Package,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  User as UserIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../store";
import { useLoginMutation, useLogoutMutation } from "../../store/api/authApi";
import { useGetCartQuery } from "../../store/api/cartApi";
import {
  openAuthModal,
  pushToast,
  resetCatalogFilters,
  setCartDrawerOpen,
  setSpotlightOpen,
} from "../../store/slices/uiSlice";
import { extractApiError } from "../../utils/format";

const DEMO_ROLES = [
  {
    key: "BUYER",
    email: "buyer@tradegrid.io",
    password: "DemoPass@123",
    redirectTo: "/",
  },
  {
    key: "VENDOR",
    email: "vendor@tradegrid.io",
    password: "DemoPass@123",
    redirectTo: "/vendor/dashboard",
  },
  {
    key: "ADMIN",
    email: "admin@tradegrid.io",
    password: "DemoPass@123",
    redirectTo: "/admin/vendors",
  },
] as const;

export function Navbar() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, refreshToken } = useAppSelector((s) => s.auth);

  const { data: cart } = useGetCartQuery();
  const [login, { isLoading: isSwitching }] = useLoginMutation();
  const [logout] = useLogoutMutation();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean>(true);

  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api/v1";
    const healthUrl = apiBase.replace(/\/api\/v1\/?$/, "") + "/api/health/";
    fetch(healthUrl)
      .then((res) => setBackendOnline(res.ok))
      .catch(() => setBackendOnline(false));
  }, []);

  const totalUnits = cart?.summary.total_units ?? 0;

  const handleDemoSwitch = async (demo: (typeof DEMO_ROLES)[number]) => {
    try {
      await login({ email: demo.email, password: demo.password }).unwrap();
      dispatch(
        pushToast({
          title: `Demo Mode: ${demo.key} Active`,
          description: demo.email,
          tone: "success",
        })
      );
      navigate(demo.redirectTo);
    } catch (err) {
      dispatch(
        pushToast({
          title: "Demo Login Failed",
          description: extractApiError(err, "Ensure Django API is running & seeded."),
          tone: "error",
        })
      );
    }
  };

  const activeDemoKey =
    user?.email === "buyer@tradegrid.io"
      ? "BUYER"
      : user?.email === "vendor@tradegrid.io"
      ? "VENDOR"
      : user?.email === "admin@tradegrid.io"
      ? "ADMIN"
      : null;

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Wordmark + Live Telemetry Pill + Nav Links */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              dispatch(resetCatalogFilters());
              navigate("/");
            }}
            className="group flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-ink bg-ink text-white transition-transform group-hover:-translate-y-0.5">
              <span className="font-data text-xs font-bold tracking-tighter">TG</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-data text-sm font-bold tracking-tight text-ink">
                  TRADEGRID <span className="text-signal">//</span> OS
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-data text-[10px] uppercase tracking-wider text-ink-muted">
                <span className="relative flex h-1.5 w-1.5">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      backendOnline ? "animate-ping bg-verified" : "bg-signal"
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                      backendOnline ? "bg-verified" : "bg-signal"
                    }`}
                  />
                </span>
                <span>{backendOnline ? "LIVE API" : "API OFFLINE"}</span>
              </div>
            </div>
          </button>

          <div className="hidden items-center gap-1.5 rounded-full border border-hairline bg-surface px-2.5 py-1 font-data text-[10px] font-semibold text-ink-muted xl:flex">
            <Activity className="h-3 w-3 text-verified" />
            <span>ATOMIC LOCKING: ACTIVE</span>
          </div>

          <nav className="hidden items-center gap-1 md:flex">
            <Link
              to="/"
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                location.pathname === "/"
                  ? "bg-ink text-white"
                  : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              Grid
            </Link>
            <Link
              to="/orders"
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                location.pathname.startsWith("/orders")
                  ? "bg-ink text-white"
                  : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              Orders
            </Link>
            {(user?.role === "VENDOR" || !user) && (
              <Link
                to="/vendor/dashboard"
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  location.pathname.startsWith("/vendor")
                    ? "bg-ink text-white"
                    : "text-ink-muted hover:bg-surface hover:text-ink"
                }`}
              >
                Vendor OS
              </Link>
            )}
            {user?.role === "ADMIN" && (
              <Link
                to="/admin/vendors"
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  location.pathname.startsWith("/admin")
                    ? "bg-ink text-white"
                    : "text-ink-muted hover:bg-surface hover:text-ink"
                }`}
              >
                Admin KYC
              </Link>
            )}
          </nav>
        </div>

        {/* Right: Recruiter Demo Switcher + Spotlight + Cart + Account */}
        <div className="flex items-center gap-2">
          {/* 1-Click Recruiter Demo Role Switcher */}
          <div className="hidden items-center gap-1 rounded-lg border border-[#262624] bg-ink p-1 lg:flex">
            <span className="px-1.5 font-data text-[10px] font-semibold uppercase tracking-wider text-white/60">
              DEMO:
            </span>
            {DEMO_ROLES.map((demo) => {
              const isCurrent = activeDemoKey === demo.key;
              return (
                <button
                  key={demo.key}
                  type="button"
                  disabled={isSwitching}
                  onClick={() => handleDemoSwitch(demo)}
                  className={`rounded px-2 py-0.5 font-data text-[10px] font-bold transition-colors ${
                    isCurrent
                      ? "bg-signal text-white"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {demo.key}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => dispatch(setSpotlightOpen(true))}
            className="flex items-center gap-2 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs text-ink-muted transition-colors hover:border-ink/40 hover:text-ink"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Search SKUs...</span>
            <kbd className="hidden items-center gap-0.5 rounded border border-hairline bg-canvas px-1.5 py-0.5 font-data text-[10px] font-medium text-ink sm:inline-flex">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => dispatch(setCartDrawerOpen(true))}
            className="flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-ink/40"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-signal" />
            <span className="hidden sm:inline">Cart</span>
            <span className="rounded bg-ink px-1.5 py-0.5 font-data text-[11px] font-semibold text-white">
              {totalUnits}
            </span>
          </button>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-ink/40"
              >
                {user.is_verified_vendor ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-verified" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-ink-muted" />
                )}
                <span className="hidden max-w-[110px] truncate xl:inline">
                  {user.full_name || user.email}
                </span>
                <span className="rounded bg-canvas px-1.5 py-0.5 font-data text-[10px] uppercase text-ink-muted">
                  {user.role}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
              </button>

              {accountMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAccountMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-hairline bg-surface p-2 shadow-lg">
                    <div className="border-b border-hairline px-3 py-2">
                      <p className="truncate text-xs font-bold text-ink">
                        {user.full_name || "TradeGrid Member"}
                      </p>
                      <p className="truncate font-data text-[11px] text-ink-muted">{user.email}</p>
                      {user.vendor_profile && (
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded bg-verified-soft px-1.5 py-0.5 font-data text-[10px] font-medium text-verified">
                            <ShieldCheck className="h-3 w-3" />
                            {user.vendor_profile.is_verified ? "KYC VERIFIED" : "KYC PENDING"}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="py-1">
                      <Link
                        to="/orders"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas"
                      >
                        <Package className="h-3.5 w-3.5 text-ink-muted" />
                        Subway-Map Order Timeline
                      </Link>
                      {user.role === "VENDOR" && (
                        <Link
                          to="/vendor/dashboard"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas"
                        >
                          <LayoutDashboard className="h-3.5 w-3.5 text-verified" />
                          Vendor Command Center
                        </Link>
                      )}
                      {user.role === "ADMIN" && (
                        <Link
                          to="/admin/vendors"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 text-signal" />
                          Admin KYC Verification
                        </Link>
                      )}
                    </div>

                    <div className="border-t border-hairline pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          logout({ refresh: refreshToken });
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-signal hover:bg-canvas"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => dispatch(openAuthModal("login"))}
              className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-signal"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
