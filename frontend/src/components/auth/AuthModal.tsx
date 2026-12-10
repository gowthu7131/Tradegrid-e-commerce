import { AnimatePresence, motion } from "framer-motion";
import { Building2, KeyRound, ShieldCheck, Sparkles, UserCheck, X } from "lucide-react";
import { useState } from "react";
import { useAppDispatch, useAppSelector } from "../../store";
import { useLoginMutation, useRegisterMutation } from "../../store/api/authApi";
import { closeAuthModal, setAuthModalTab } from "../../store/slices/uiSlice";
import { extractApiError } from "../../utils/format";

const DEMO_CREDENTIALS = [
  {
    label: "Demo Buyer",
    role: "CUSTOMER",
    email: "buyer@tradegrid.io",
    password: "DemoPass@123",
  },
  {
    label: "Verified Vendor",
    role: "VENDOR",
    email: "vendor@tradegrid.io",
    password: "DemoPass@123",
  },
  {
    label: "Ops Admin",
    role: "ADMIN",
    email: "admin@tradegrid.io",
    password: "DemoPass@123",
  },
] as const;

export function AuthModal() {
  const dispatch = useAppDispatch();
  const { isAuthModalOpen, authModalTab } = useAppSelector((s) => s.ui);

  const [login, { isLoading: isLoggingIn }] = useLoginMutation();
  const [register, { isLoading: isRegistering }] = useRegisterMutation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"CUSTOMER" | "VENDOR">("CUSTOMER");
  const [storeName, setStoreName] = useState("");
  const [gstin, setGstin] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (authModalTab === "login") {
        await login({ email, password }).unwrap();
      } else {
        await register({
          email,
          password,
          full_name: fullName,
          phone,
          role,
          ...(role === "VENDOR"
            ? {
                vendor_profile: {
                  store_name: storeName,
                  gstin: gstin.toUpperCase(),
                  city,
                  state: stateName,
                },
              }
            : {}),
        }).unwrap();
      }
      dispatch(closeAuthModal());
    } catch (err) {
      setErrorMsg(extractApiError(err));
    }
  };

  const applyDemoAndLogin = async (cred: (typeof DEMO_CREDENTIALS)[number]) => {
    setEmail(cred.email);
    setPassword(cred.password);
    setErrorMsg(null);
    try {
      await login({ email: cred.email, password: cred.password }).unwrap();
      dispatch(closeAuthModal());
    } catch (err) {
      setErrorMsg(extractApiError(err));
    }
  };

  return (
    <AnimatePresence>
      {isAuthModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-sm"
          onClick={() => dispatch(closeAuthModal())}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-hairline bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-hairline px-6 py-4">
              <div>
                <h2 className="text-lg font-bold tracking-display text-ink">
                  {authModalTab === "login" ? "Sign in to TradeGrid" : "Create TradeGrid Account"}
                </h2>
                <p className="font-data text-[11px] text-ink-muted">
                  JWT ROTATION · GUEST CART AUTO-MERGE
                </p>
              </div>
              <button
                type="button"
                onClick={() => dispatch(closeAuthModal())}
                className="rounded-lg border border-hairline p-1.5 text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tab Switcher */}
            <div className="grid grid-cols-2 border-b border-hairline bg-canvas p-1.5">
              {(["login", "register"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    dispatch(setAuthModalTab(tab));
                    setErrorMsg(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
                    authModalTab === tab
                      ? "border border-hairline bg-surface text-ink shadow-sm"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {tab === "login" ? "Sign In" : "Register Account"}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-4 overflow-y-auto p-6">
              {authModalTab === "login" && (
                <div className="rounded-xl border border-hairline bg-canvas p-3">
                  <div className="mb-2 flex items-center gap-1.5 font-data text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    <Sparkles className="h-3 w-3 text-signal" />
                    1-Click Demo Credentials
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DEMO_CREDENTIALS.map((cred) => (
                      <button
                        key={cred.email}
                        type="button"
                        disabled={isLoggingIn}
                        onClick={() => applyDemoAndLogin(cred)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink transition-colors hover:border-ink"
                      >
                        {cred.role === "VENDOR" ? (
                          <Building2 className="h-3 w-3 text-verified" />
                        ) : cred.role === "ADMIN" ? (
                          <ShieldCheck className="h-3 w-3 text-signal" />
                        ) : (
                          <UserCheck className="h-3 w-3 text-ink-muted" />
                        )}
                        {cred.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-lg border border-signal/30 bg-signal/5 px-3 py-2 text-xs font-medium text-signal">
                  {errorMsg}
                </div>
              )}

              {authModalTab === "register" && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    {(["CUSTOMER", "VENDOR"] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        className={`flex items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition-colors ${
                          role === r
                            ? "border-ink bg-ink text-white"
                            : "border-hairline bg-canvas text-ink-muted hover:text-ink"
                        }`}
                      >
                        {r === "VENDOR" ? (
                          <Building2 className="h-3.5 w-3.5" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5" />
                        )}
                        {r === "CUSTOMER" ? "Buyer / Retail" : "B2B Vendor"}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block font-data text-[11px] uppercase text-ink-muted">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Aarav Deshmukh"
                        className="w-full rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-data text-[11px] uppercase text-ink-muted">
                        Phone
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="9820112233"
                        className="w-full rounded-lg border border-hairline bg-canvas px-3 py-2 font-data text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block font-data text-[11px] uppercase text-ink-muted">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="buyer@tradegrid.io"
                  className="w-full rounded-lg border border-hairline bg-canvas px-3 py-2 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-data text-[11px] uppercase text-ink-muted">
                  Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-hairline bg-canvas px-3 py-2 pr-9 text-sm text-ink focus:border-ink focus:bg-surface focus:outline-none"
                  />
                  <KeyRound className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-ink-muted" />
                </div>
              </div>

              {authModalTab === "register" && role === "VENDOR" && (
                <div className="space-y-3 rounded-xl border border-hairline bg-canvas p-3.5">
                  <p className="font-data text-[10px] font-semibold uppercase tracking-wider text-verified">
                    Vendor KYC Details
                  </p>
                  <div>
                    <label className="mb-1 block font-data text-[11px] uppercase text-ink-muted">
                      Store / Legal Name
                    </label>
                    <input
                      type="text"
                      required
                      value={storeName}
                      onChange={(e) => setStoreName(e.target.value)}
                      placeholder="Kinetix Industrial Supply"
                      className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-data text-[11px] uppercase text-ink-muted">
                      15-Char Indian GSTIN
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={15}
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="27AABCU9603R1ZM"
                      className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 font-data text-sm uppercase text-ink focus:border-ink focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City (e.g. Pune)"
                      className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                    />
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="State"
                      className="w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-xs text-ink focus:border-ink focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoggingIn || isRegistering}
                className="w-full rounded-xl bg-signal px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-hover disabled:opacity-60"
              >
                {isLoggingIn || isRegistering
                  ? "Authenticating..."
                  : authModalTab === "login"
                  ? "Sign In & Sync Cart"
                  : "Create TradeGrid Account"}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
