import { AnimatePresence, motion } from "framer-motion";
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

function getRoleBadgeMeta(role: string | undefined) {
  switch (role) {
    case "VENDOR":
      return {
        label: "Vendor",
        cls: "border-verified-bright/30 bg-verified/15 text-verified-bright",
      };
    case "ADMIN":
      return {
        label: "Admin",
        cls: "border-amberalert-bright/35 bg-amberalert/15 text-amberalert-bright",
      };
    default:
      return {
        label: "Buyer",
        cls: "border-royal-light/35 bg-royal/20 text-indigo-200",
      };
  }
}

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

  const roleBadge = getRoleBadgeMeta(user?.role);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/90 text-white shadow-[0_12px_32px_-16px_rgba(9,13,22,0.85)] backdrop-blur-md">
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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-gradient-to-br from-royal to-royal-light text-white shadow-royal-glow transition-transform duration-200 group-hover:-translate-y-0.5">
              <span className="font-data text-xs font-bold tracking-tighter">TG</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-data text-sm font-bold tracking-tight text-white">
                  TRADEGRID <span className="text-amberalert-bright">//</span> OS
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-data text-[10px] uppercase tracking-wider text-slate-400">
                <span className="relative flex h-1.5 w-1.5">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      backendOnline ? "animate-ping bg-verified-bright" : "bg-signal"
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                      backendOnline ? "bg-verified-bright" : "bg-signal"
                    }`}
                  />
                </span>
                <span>{backendOnline ? "LIVE API" : "API OFFLINE"}</span>
              </div>
            </div>
          </button>

          <div className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-data text-[10px] font-semibold text-slate-300 xl:flex">
            <Activity className="h-3 w-3 text-verified-bright" />
            <span>ATOMIC LOCKING: ACTIVE</span>
          </div>

          <nav className="hidden items-center gap-1 md:flex">
            <Link
              to="/"
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                location.pathname === "/"
                  ? "bg-white/15 text-white shadow-inner"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              Grid
            </Link>
            <Link
              to="/orders"
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                location.pathname.startsWith("/orders")
                  ? "bg-white/15 text-white shadow-inner"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              Orders
            </Link>
            {(user?.role === "VENDOR" || !user) && (
              <Link
                to="/vendor/dashboard"
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  location.pathname.startsWith("/vendor")
                    ? "bg-white/15 text-white shadow-inner"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                Vendor OS
              </Link>
            )}
            {user?.role === "ADMIN" && (
              <Link
                to="/admin/vendors"
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  location.pathname.startsWith("/admin")
                    ? "bg-white/15 text-white shadow-inner"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                Admin KYC
              </Link>
            )}
          </nav>
        </div>

        {/* Right: Recruiter Demo Switcher + Glowing Spotlight + Animated Cart + Account */}
        <div className="flex items-center gap-2.5">
          {/* 1-Click Recruiter Demo Role Switcher */}
          <div className="hidden items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 lg:flex">
            <span className="px-1.5 font-data text-[10px] font-semibold uppercase tracking-wider text-slate-400">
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
                  className={`rounded-lg px-2 py-0.5 font-data text-[10px] font-bold transition-all ${
                    isCurrent
                      ? "bg-gradient-to-r from-royal to-royal-light text-white shadow-sm"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {demo.key}
                </button>
              );
            })}
          </div>

          {/* Glowing Cmd+K Spotlight Trigger Pill */}
          <button
            type="button"
            onClick={() => dispatch(setSpotlightOpen(true))}
            className="group relative flex items-center gap-2 rounded-full border border-indigo-400/30 bg-slate-900/90 px-3 py-1.5 text-xs text-slate-200 shadow-[0_0_20px_-6px_rgba(99,102,241,0.55)] transition-all hover:border-indigo-400/60 hover:bg-slate-900 hover:text-white hover:shadow-[0_0_24px_-4px_rgba(99,102,241,0.75)]"
          >
            <Search className="h-3.5 w-3.5 text-indigo-300 transition-colors group-hover:text-indigo-200" />
            <span className="hidden xl:inline">Search SKUs...</span>
            <kbd className="hidden items-center gap-0.5 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 font-data text-[10px] font-semibold text-indigo-200 sm:inline-flex">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>

          {/* Animated Cart Trigger */}
          <button
            type="button"
            onClick={() => dispatch(setCartDrawerOpen(true))}
            className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white transition-all hover:border-white/30 hover:bg-white/10"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-amberalert-bright" />
            <span className="hidden sm:inline">Cart</span>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={totalUnits}
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.7, opacity: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 24 }}
                className="inline-flex min-w-[1.35rem] items-center justify-center rounded-md bg-gradient-to-r from-royal to-royal-light px-1.5 py-0.5 font-data text-[11px] font-bold tabular-nums text-white"
              >
                {totalUnits}
              </motion.span>
            </AnimatePresence>
          </button>

          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-white transition-all hover:border-white/30 hover:bg-white/10"
              >
                {user.is_verified_vendor ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-verified-bright" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 text-slate-300" />
                )}
                <span className="hidden max-w-[110px] truncate xl:inline">
                  {user.full_name || user.email}
                </span>
                <span
                  className={`rounded-md border px-1.5 py-0.5 font-data text-[10px] font-bold uppercase tracking-wide ${roleBadge.cls}`}
                >
                  {roleBadge.label}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {accountMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setAccountMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-40 mt-2 w-68 rounded-2xl border border-hairline bg-surface p-2 text-ink shadow-executive">
                    <div className="border-b border-hairline px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-bold text-ink">
                          {user.full_name || "TradeGrid Member"}
                        </p>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-data text-[9px] font-bold uppercase text-ink-muted">
                          {roleBadge.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-data text-[11px] text-ink-muted">
                        {user.email}
                      </p>
                      {user.vendor_profile && (
                        <div className="mt-2 flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-md bg-verified-soft px-2 py-0.5 font-data text-[10px] font-semibold text-verified">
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
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-canvas"
                      >
                        <Package className="h-3.5 w-3.5 text-royal" />
                        Subway-Map Order Timeline
                      </Link>
                      {user.role === "VENDOR" && (
                        <Link
                          to="/vendor/dashboard"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-canvas"
                        >
                          <LayoutDashboard className="h-3.5 w-3.5 text-verified" />
                          Vendor Command Center
                        </Link>
                      )}
                      {user.role === "ADMIN" && (
                        <Link
                          to="/admin/vendors"
                          onClick={() => setAccountMenuOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-canvas"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 text-amberalert" />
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
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-signal transition-colors hover:bg-signal-soft"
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
              className="btn-royal rounded-xl px-3.5 py-1.5 text-xs font-semibold"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
