import {
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  GitBranch,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store";
import { baseApi } from "../store/api/baseApi";
import { getStoredGuestToken, setStoredGuestToken } from "../store/slices/authSlice";
import { useGetCartQuery } from "../store/api/cartApi";
import {
  useCheckoutMutation,
  useCreatePaymentOrderMutation,
  useSimulatePaymentSuccessMutation,
} from "../store/api/ordersApi";
import { openAuthModal, pushToast } from "../store/slices/uiSlice";
import type { CreateRazorpayOrderResponse, MasterOrder, ShippingAddress } from "../types/api";
import { extractApiError, formatINR } from "../utils/format";

export function CheckoutPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user);
  const { data: cart, isLoading: isCartLoading } = useGetCartQuery();

  const [checkout, { isLoading: isCheckingOut }] = useCheckoutMutation();
  const [createPaymentOrder, { isLoading: isCreatingRzp }] = useCreatePaymentOrderMutation();
  const [simulateSuccess, { isLoading: isSimulating }] = useSimulatePaymentSuccessMutation();

  const [address, setAddress] = useState<ShippingAddress>({
    full_name: user?.full_name || "Aarav Deshmukh",
    phone: user?.phone || "9820112233",
    line1: "Unit 14, Chakan MIDC Phase II",
    line2: "B-Wing Logistics Park",
    city: "Pune",
    state: "Maharashtra",
    pincode: "410501",
  });

  const [createdOrder, setCreatedOrder] = useState<MasterOrder | null>(null);
  const [rzpOrder, setRzpOrder] = useState<CreateRazorpayOrderResponse | null>(null);
  const [paidDone, setPaidDone] = useState(false);

  const vendorGroups = cart?.vendor_groups ?? [];
  const summary = cart?.summary;

  if (!user) {
    return (
      <main className="mx-auto max-w-[820px] px-4 py-12 sm:px-6">
        <div className="bento-card p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-royal-soft text-royal">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-ink">Authenticate to Lock Inventory</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Sign in or use the top-bar 1-Click Demo Switcher. Your guest cart items merge
            automatically on sign-in.
          </p>
          <button
            type="button"
            onClick={() => dispatch(openAuthModal("login"))}
            className="btn-royal mt-5 rounded-xl px-5 py-2.5 text-xs font-semibold"
          >
            Sign In &amp; Continue Checkout
          </button>
        </div>
      </main>
    );
  }

  const handlePlaceAtomicOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const guestToken = getStoredGuestToken();
      const order = await checkout({
        shipping_address: address,
        ...(guestToken ? { guest_token: guestToken } : {}),
      }).unwrap();
      setStoredGuestToken(null);
      dispatch(baseApi.util.invalidateTags(["Cart", "Orders", "Products", "VendorAnalytics"]));
      setCreatedOrder(order);

      const rzp = await createPaymentOrder({ master_order_id: order.id }).unwrap();
      setRzpOrder(rzp);

      dispatch(
        pushToast({
          title: `Stock Locked: ${order.order_number}`,
          description: `Split into ${order.sub_orders.length} vendor SubOrders.`,
          tone: "success",
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          title: "Atomic Checkout Blocked",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  const handleSimulatePayment = async () => {
    if (!createdOrder) return;
    try {
      await simulateSuccess({ master_order_id: createdOrder.id }).unwrap();
      setPaidDone(true);
      dispatch(baseApi.util.invalidateTags(["Orders", "VendorAnalytics"]));
      dispatch(
        pushToast({
          title: "Razorpay Payment Captured",
          description: `${createdOrder.order_number} confirmed across all vendors.`,
          tone: "success",
        })
      );
      navigate("/orders");
    } catch (err) {
      dispatch(
        pushToast({
          title: "Payment Simulation Failed",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  if (createdOrder) {
    return (
      <main className="mx-auto max-w-[960px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="hero-mesh-obsidian p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-verified-bright/30 bg-verified/15 px-3 py-1 font-data text-[11px] font-bold text-verified-bright">
                <Lock className="h-3 w-3" />
                STOCK LOCKED &amp; SPLIT ATOMICALLY
              </span>
              <h1 className="mt-3 font-data text-2xl font-bold text-white sm:text-3xl">
                {createdOrder.order_number}
              </h1>
              <p className="mt-1 font-data text-xs tabular-nums text-slate-300">
                1 MasterOrder → {createdOrder.sub_orders.length} Independent Vendor SubOrders
              </p>
            </div>
            <div className="text-right font-data">
              <span className="block text-[11px] uppercase text-slate-400">SETTLEMENT TOTAL</span>
              <span className="text-2xl font-bold tabular-nums text-white">
                {formatINR(createdOrder.total_amount)}
              </span>
            </div>
          </div>

          {/* Vendor Split Preview */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {createdOrder.sub_orders.map((sub) => (
              <div
                key={sub.id}
                className="rounded-xl border border-white/15 bg-white/5 p-4 font-data text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{sub.sub_order_number}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                      paidDone
                        ? "bg-verified/20 text-verified-bright"
                        : "bg-amberalert/20 text-amberalert-bright"
                    }`}
                  >
                    {paidDone ? "CONFIRMED" : sub.status}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">{sub.vendor.store_name}</p>
                <p className="mt-2 font-bold tabular-nums text-white">
                  {formatINR(sub.total_amount)}
                </p>
              </div>
            ))}
          </div>

          {/* Razorpay Settlement Control */}
          <div className="mt-6 flex flex-col items-start justify-between gap-4 border-t border-white/15 pt-5 sm:flex-row sm:items-center">
            <div className="font-data text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-indigo-400" />
                <span>
                  Razorpay Order:{" "}
                  <strong className="text-white">
                    {rzpOrder?.razorpay_order_id ?? (isCreatingRzp ? "Generating..." : "Ready")}
                  </strong>
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Test-mode payment simulation invokes POST /api/v1/payments/simulate-success/
              </p>
            </div>

            {paidDone ? (
              <button
                type="button"
                onClick={() => navigate("/orders")}
                className="inline-flex items-center gap-2 rounded-xl bg-verified px-5 py-3 text-xs font-bold text-white hover:opacity-95"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>View Subway-Map Order Timeline</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSimulating || isCreatingRzp}
                onClick={handleSimulatePayment}
                className="btn-royal inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-bold disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {isSimulating
                    ? "Capturing Payment..."
                    : "Simulate Razorpay Payment Success"}
                </span>
              </button>
            )}
          </div>
        </div>
      </main>
    );
  }

  if (!isCartLoading && vendorGroups.length === 0) {
    return (
      <main className="mx-auto max-w-[820px] px-4 py-12 sm:px-6">
        <div className="bento-card p-8 text-center">
          <h1 className="text-lg font-bold text-ink">No items staged for checkout</h1>
          <p className="mt-1 text-xs text-ink-muted">
            Add retail or bulk SKUs from the storefront grid first.
          </p>
          <Link
            to="/"
            className="btn-royal mt-4 inline-flex rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Browse TradeGrid Catalog
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-data text-[11px] font-bold uppercase tracking-wider text-verified">
            ATOMIC MULTI-VENDOR CHECKOUT
          </span>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tightest text-ink">
            Dispatch Split &amp; Inventory Lock
          </h1>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-hairline bg-surface px-3.5 py-2 font-data text-[11px] font-semibold text-ink shadow-sm">
          <Lock
            className={`h-3.5 w-3.5 ${
              isCheckingOut ? "animate-pulse text-amberalert" : "text-verified"
            }`}
          />
          <span>
            {isCheckingOut
              ? "EXECUTING SELECT FOR UPDATE..."
              : "POSTGRESQL SELECT FOR UPDATE LOCK READY"}
          </span>
        </div>
      </div>

      <form onSubmit={handlePlaceAtomicOrder} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 Cols: Shipping Address + Vendor Split Previews */}
        <div className="space-y-5 lg:col-span-7">
          <div className="bento-card p-5 sm:p-6">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
              1. Delivery Destination
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-data text-[10px] uppercase text-ink-muted">
                  Recipient / Buyer Name
                </label>
                <input
                  required
                  value={address.full_name}
                  onChange={(e) => setAddress({ ...address, full_name: e.target.value })}
                  className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-royal focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-data text-[10px] uppercase text-ink-muted">
                  Contact Phone
                </label>
                <input
                  required
                  value={address.phone}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                  className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-data text-xs tabular-nums text-ink focus:border-royal focus:bg-surface focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block font-data text-[10px] uppercase text-ink-muted">
                  Facility / Street Address
                </label>
                <input
                  required
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                  className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-royal focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-data text-[10px] uppercase text-ink-muted">
                  City
                </label>
                <input
                  required
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-royal focus:bg-surface focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-data text-[10px] uppercase text-ink-muted">
                    State
                  </label>
                  <input
                    required
                    value={address.state}
                    onChange={(e) => setAddress({ ...address, state: e.target.value })}
                    className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-royal focus:bg-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-data text-[10px] uppercase text-ink-muted">
                    Pincode
                  </label>
                  <input
                    required
                    value={address.pincode}
                    onChange={(e) => setAddress({ ...address, pincode: e.target.value })}
                    className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 font-data text-xs tabular-nums text-ink focus:border-royal focus:bg-surface focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
              2. Vendor Sub-Order Split Preview ({vendorGroups.length})
            </h2>
            {vendorGroups.map((group, idx) => (
              <div key={group.vendor.id} className="bento-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-hairline bg-canvas px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-obsidian px-2 py-0.5 font-data text-[10px] font-bold text-white">
                      SUB-ORDER V0{idx + 1}
                    </span>
                    <Building2 className="h-3.5 w-3.5 text-ink-muted" />
                    <span className="text-xs font-bold text-ink">{group.vendor.store_name}</span>
                    {group.vendor.is_verified && (
                      <ShieldCheck className="h-3.5 w-3.5 text-verified" />
                    )}
                  </div>
                  <span className="font-data text-xs font-bold tabular-nums text-ink">
                    {formatINR(group.total_amount)}
                  </span>
                </div>
                <div className="divide-y divide-hairline px-4">
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between py-2.5 font-data text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-sans font-semibold text-ink">
                          {item.product_title}
                        </p>
                        <p className="text-[10px] tabular-nums text-ink-muted">
                          {item.sku} · {item.quantity}u × {formatINR(item.unit_price_applied)} (
                          {item.tier_applied})
                        </p>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-ink">
                        {formatINR(item.line_total)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right 5 Cols: Obsidian Summary Module */}
        <div className="lg:col-span-5">
          <div className="bento-obsidian sticky top-20 p-6">
            <div className="flex items-center justify-between border-b border-white/15 pb-3.5">
              <div className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-indigo-400" />
                <span className="font-data text-xs font-bold uppercase tracking-wider text-white">
                  Order Settlement Summary
                </span>
              </div>
              <span className="rounded bg-amberalert/15 px-2 py-0.5 font-data text-[10px] font-bold text-amberalert-bright">
                INR / GST
              </span>
            </div>

            {summary && (
              <div className="mt-4 space-y-2.5 font-data text-xs tabular-nums">
                <div className="flex justify-between text-slate-300">
                  <span>Vendor Sub-Orders</span>
                  <span className="font-semibold text-white">{summary.vendor_count} Splits</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Total Procurement Units</span>
                  <span className="font-semibold text-white">{summary.total_units} Units</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Taxable Subtotal</span>
                  <span className="font-semibold text-white">{formatINR(summary.subtotal_amount)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>GST Breakdown</span>
                  <span className="font-semibold text-white">{formatINR(summary.gst_amount)}</span>
                </div>
                {Number.parseFloat(summary.bulk_savings) > 0 && (
                  <div className="flex justify-between font-semibold text-verified-bright">
                    <span>Bulk Tier Savings</span>
                    <span>-{formatINR(summary.bulk_savings)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-white/15 pt-3 text-base font-bold text-white">
                  <span>Grand Total</span>
                  <span className="text-lg">{formatINR(summary.total_amount)}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isCheckingOut || vendorGroups.length === 0}
              className="btn-royal mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              <span>
                {isCheckingOut
                  ? "Locking Stock Rows..."
                  : "Lock Stock & Create Split Order"}
              </span>
            </button>
            <p className="mt-2.5 text-center font-data text-[10px] text-slate-400">
              Deterministic UUID row locks prevent race conditions &amp; overselling.
            </p>
          </div>
        </div>
      </form>
    </main>
  );
}
