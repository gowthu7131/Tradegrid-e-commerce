import {
  AlertTriangle,
  ArrowRight,
  Check,
  Edit3,
  LayoutDashboard,
  Package,
  ShieldCheck,
  TrendingUp,
  Truck,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useAppDispatch, useAppSelector } from "../store";
import {
  useGetVendorAnalyticsQuery,
  useGetVendorProductsQuery,
  useGetVendorSubOrdersQuery,
  useQuickUpdateVariantMutation,
  useUpdateSubOrderStatusMutation,
} from "../store/api/vendorApi";
import { openAuthModal, pushToast } from "../store/slices/uiSlice";
import type { SubOrderStatus } from "../types/api";
import { extractApiError, formatINR } from "../utils/format";

function RevenueSparkline({
  series,
}: {
  series: Array<{ date: string; revenue: string; orders: number }>;
}) {
  const points = useMemo(() => {
    const vals = series.map((d) => Number.parseFloat(d.revenue) || 0);
    const maxVal = Math.max(...vals, 1);
    const width = 220;
    const height = 56;
    const stepX = vals.length > 1 ? width / (vals.length - 1) : width;

    const coords = vals.map((v, idx) => {
      const x = idx * stepX;
      const y = height - 8 - (v / maxVal) * (height - 16);
      return { x, y, v, label: series[idx].date };
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
    return { coords, linePath, areaPath, width, height };
  }, [series]);

  return (
    <svg
      viewBox={`0 0 ${points.width} ${points.height}`}
      className="h-14 w-full overflow-visible"
      aria-label="7-day revenue sparkline"
    >
      <defs>
        <linearGradient id="tgSparkGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={points.areaPath} fill="url(#tgSparkGrad)" />
      <path d={points.linePath} fill="none" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
      {points.coords.map((c) => (
        <circle
          key={c.label}
          cx={c.x}
          cy={c.y}
          r={c.v > 0 ? 3.2 : 2}
          fill={c.v > 0 ? "#F59E0B" : "#475569"}
        />
      ))}
    </svg>
  );
}

type EditingCell = {
  variantId: string;
  field: "stock_quantity" | "retail_price" | "bulk_price";
  value: string;
} | null;

const NEXT_STATUS_ACTION: Partial<
  Record<SubOrderStatus, { next: SubOrderStatus; label: string }>
> = {
  PENDING: { next: "CONFIRMED", label: "Confirm Order" },
  CONFIRMED: { next: "PACKED", label: "Mark Packed" },
  PACKED: { next: "SHIPPED", label: "Dispatch & Ship" },
  SHIPPED: { next: "DELIVERED", label: "Mark Delivered" },
};

export function VendorDashboardPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const isVerifiedVendor = Boolean(user?.is_verified_vendor);

  const { data: analytics, isLoading: isLoadingAnalytics } = useGetVendorAnalyticsQuery(undefined, {
    skip: !isVerifiedVendor,
  });
  const { data: productsResp, isLoading: isLoadingProducts } = useGetVendorProductsQuery(
    undefined,
    { skip: !isVerifiedVendor }
  );
  const { data: subOrdersResp, isLoading: isLoadingSubOrders } = useGetVendorSubOrdersQuery(
    undefined,
    { skip: !isVerifiedVendor }
  );

  const [quickUpdateVariant, { isLoading: isSavingCell }] = useQuickUpdateVariantMutation();
  const [updateSubOrderStatus, { isLoading: isUpdatingStatus }] = useUpdateSubOrderStatusMutation();

  const [editingCell, setEditingCell] = useState<EditingCell>(null);
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});

  if (!user || user.role !== "VENDOR") {
    return (
      <main className="mx-auto max-w-[880px] px-4 py-12 sm:px-6">
        <div className="bento-card p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-verified-soft text-verified">
            <LayoutDashboard className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-ink">Vendor Command Center</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Sign in with a verified vendor account (or click <strong>DEMO: VENDOR</strong> in the
            top command bar) to manage inventory and sub-orders.
          </p>
          <button
            type="button"
            onClick={() => dispatch(openAuthModal("login"))}
            className="btn-royal mt-5 rounded-xl px-5 py-2.5 text-xs font-semibold"
          >
            Sign In as Vendor
          </button>
        </div>
      </main>
    );
  }

  if (!isVerifiedVendor) {
    return (
      <main className="mx-auto max-w-[880px] px-4 py-12 sm:px-6">
        <div className="bento-card p-8">
          <span className="rounded-md bg-amberalert-soft px-2.5 py-1 font-data text-xs font-bold text-amberalert">
            KYC VERIFICATION PENDING
          </span>
          <h1 className="mt-3 text-xl font-bold text-ink">
            {user.vendor_profile?.store_name} is awaiting Admin KYC approval
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            Switch to <strong>DEMO: ADMIN</strong> in the top bar to approve this vendor&apos;s
            GSTIN verification at <code>/admin/vendors</code>.
          </p>
        </div>
      </main>
    );
  }

  const products = productsResp?.results ?? [];
  const subOrders = subOrdersResp?.results ?? [];

  const commitInlineEdit = async () => {
    if (!editingCell) return;
    const { variantId, field, value } = editingCell;
    const trimmed = value.trim();
    if (!trimmed) return;

    try {
      const payload =
        field === "stock_quantity"
          ? { variant_id: variantId, stock_quantity: Number.parseInt(trimmed, 10) }
          : { variant_id: variantId, [field]: trimmed };

      await quickUpdateVariant(payload).unwrap();
      setEditingCell(null);
      dispatch(
        pushToast({
          title: "Inventory Updated",
          description: `Saved ${field.replace("_", " ")} inline.`,
          tone: "success",
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          title: "Inline Update Rejected",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  const handleStatusStep = async (subOrderId: string, nextStatus: SubOrderStatus) => {
    try {
      const tracking = trackingInputs[subOrderId];
      await updateSubOrderStatus({
        sub_order_id: subOrderId,
        status: nextStatus,
        ...(tracking ? { tracking_id: tracking } : {}),
      }).unwrap();
      dispatch(
        pushToast({
          title: `SubOrder → ${nextStatus}`,
          description: "Buyer Subway-Map timeline updated.",
          tone: "success",
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          title: "Transition Failed",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  return (
    <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Obsidian Vendor Command Center Header */}
      <div className="hero-mesh-obsidian flex flex-wrap items-end justify-between gap-4 p-6 sm:p-7">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-verified-bright/30 bg-verified/15 px-3 py-1 font-data text-[10px] font-bold text-verified-bright">
              <ShieldCheck className="h-3.5 w-3.5" />
              VERIFIED VENDOR OS
            </span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-data text-[11px] tabular-nums text-slate-300">
              GSTIN {user.vendor_profile?.gstin}
            </span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tightest text-white sm:text-3xl">
            {user.vendor_profile?.store_name} — Command Center
          </h1>
        </div>
        <span className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-data text-[11px] font-semibold text-amberalert-bright">
          CLICK ANY STOCK OR PRICE CELL TO EDIT INLINE
        </span>
      </div>

      {/* Executive Dark KPI Summary Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="bento-obsidian flex flex-col justify-between p-5 md:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <span className="font-data text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              7-Day Gross Revenue
            </span>
            <TrendingUp className="h-4 w-4 text-verified-bright" />
          </div>
          <p className="mt-2 font-data text-2xl font-bold tabular-nums text-white">
            {isLoadingAnalytics ? "—" : formatINR(analytics?.total_revenue ?? "0.00")}
          </p>
          <div className="mt-3">
            {analytics?.daily_revenue && <RevenueSparkline series={analytics.daily_revenue} />}
          </div>
        </div>

        <div className="bento-obsidian flex flex-col justify-between p-5">
          <span className="font-data text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Sub-Order Pipeline
          </span>
          <div>
            <p className="mt-2 font-data text-3xl font-bold tabular-nums text-white">
              {analytics?.total_orders ?? 0}
            </p>
            <p className="mt-1.5 font-data text-xs font-semibold tabular-nums text-amberalert-bright">
              {analytics?.pending_orders ?? 0} awaiting action
            </p>
          </div>
        </div>

        <div className="bento-obsidian flex flex-col justify-between p-5">
          <span className="font-data text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Active Catalog Products
          </span>
          <div>
            <p className="mt-2 font-data text-3xl font-bold tabular-nums text-white">
              {analytics?.active_products ?? 0}
            </p>
            <p className="mt-1.5 font-data text-xs font-semibold text-verified-bright">
              LIVE ON STOREFRONT
            </p>
          </div>
        </div>

        <div className="bento-obsidian flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="font-data text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Low-Stock Pulse Alerts
            </span>
            <span className="relative flex h-2.5 w-2.5">
              {(analytics?.low_stock_count ?? 0) > 0 && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amberalert-bright opacity-75" />
              )}
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  (analytics?.low_stock_count ?? 0) > 0
                    ? "bg-amberalert-bright"
                    : "bg-verified-bright"
                }`}
              />
            </span>
          </div>
          <div>
            <p className="mt-2 font-data text-3xl font-bold tabular-nums text-white">
              {analytics?.low_stock_count ?? 0}
            </p>
            <p className="mt-1.5 font-data text-xs tabular-nums text-slate-300">
              SKUs at ≤ 5 units
            </p>
          </div>
        </div>
      </section>

      {/* Main Split: Inline Click-to-Edit Inventory Matrix + Fulfillment Pipeline */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 7 Cols: Inline Click-to-Edit Inventory Matrix */}
        <div className="bento-card overflow-hidden xl:col-span-7">
          <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-royal" />
              <h2 className="text-sm font-bold text-ink">Inline Click-to-Edit Inventory Matrix</h2>
            </div>
            <span className="font-data text-[10px] font-semibold text-ink-muted">
              ENTER TO SAVE · ESC TO CANCEL
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-hairline bg-canvas font-data text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Retail ₹</th>
                  <th className="px-4 py-3">Bulk ₹</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline font-data text-xs tabular-nums">
                {isLoadingProducts ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                      Loading SKU matrix...
                    </td>
                  </tr>
                ) : (
                  products.flatMap((product) =>
                    product.variants.map((variant) => {
                      const isLow = variant.stock_quantity <= 5;
                      const renderEditableCell = (
                        field: "stock_quantity" | "retail_price" | "bulk_price",
                        displayVal: string,
                        rawVal: string
                      ) => {
                        const isEditing =
                          editingCell?.variantId === variant.id && editingCell.field === field;

                        if (isEditing) {
                          return (
                            <div className="flex items-center gap-1">
                              <input
                                autoFocus
                                type={field === "stock_quantity" ? "number" : "text"}
                                value={editingCell.value}
                                onChange={(e) =>
                                  setEditingCell({ ...editingCell, value: e.target.value })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitInlineEdit();
                                  if (e.key === "Escape") setEditingCell(null);
                                }}
                                className="w-20 rounded-lg border border-royal bg-surface px-2 py-1 text-xs font-bold tabular-nums text-ink focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={isSavingCell}
                                onClick={commitInlineEdit}
                                className="rounded-lg bg-verified p-1 text-white"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCell(null)}
                                className="rounded-lg border border-hairline p-1 text-ink-muted hover:text-ink"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          );
                        }

                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingCell({
                                variantId: variant.id,
                                field,
                                value: rawVal,
                              })
                            }
                            className="group inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition-colors hover:bg-royal-soft/70"
                          >
                            <span
                              className={
                                field === "stock_quantity" && isLow
                                  ? "font-bold text-amberalert"
                                  : "font-semibold text-ink"
                              }
                            >
                              {displayVal}
                            </span>
                            <Edit3 className="h-3 w-3 text-royal opacity-0 transition-opacity group-hover:opacity-100" />
                          </button>
                        );
                      };

                      return (
                        <tr
                          key={variant.id}
                          className="transition-colors hover:bg-indigo-50/40"
                        >
                          <td className="px-4 py-3 font-bold text-ink">{variant.sku}</td>
                          <td className="max-w-[200px] truncate px-4 py-3 font-sans text-xs font-medium text-ink">
                            {product.title}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              {isLow && <AlertTriangle className="h-3.5 w-3.5 text-amberalert" />}
                              {renderEditableCell(
                                "stock_quantity",
                                `${variant.stock_quantity}`,
                                String(variant.stock_quantity)
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            {renderEditableCell(
                              "retail_price",
                              formatINR(variant.retail_price),
                              variant.retail_price
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {renderEditableCell(
                              "bulk_price",
                              formatINR(variant.bulk_price),
                              variant.bulk_price
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 5 Cols: Sub-Order Fulfillment Pipeline */}
        <div className="bento-card overflow-hidden xl:col-span-5">
          <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-verified" />
              <h2 className="text-sm font-bold text-ink">Sub-Order Fulfillment Pipeline</h2>
            </div>
            <span className="font-data text-[10px] font-semibold tabular-nums text-ink-muted">
              {subOrders.length} ORDERS
            </span>
          </div>

          <div className="max-h-[600px] divide-y divide-hairline overflow-y-auto">
            {isLoadingSubOrders ? (
              <div className="p-6 text-center font-data text-xs text-ink-muted">
                Loading vendor sub-orders...
              </div>
            ) : subOrders.length === 0 ? (
              <div className="p-8 text-center font-data text-xs text-ink-muted">
                No vendor sub-orders yet.
              </div>
            ) : (
              subOrders.map((sub) => {
                const action = NEXT_STATUS_ACTION[sub.status];
                const canCancel = ["PENDING", "CONFIRMED", "PACKED"].includes(sub.status);

                return (
                  <div
                    key={sub.id}
                    className="space-y-3 p-4 transition-colors hover:bg-indigo-50/30"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-data text-xs font-bold text-ink">
                            {sub.sub_order_number}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 font-data text-[10px] font-bold ${
                              sub.status === "DELIVERED"
                                ? "bg-verified-soft text-verified"
                                : sub.status === "CANCELLED"
                                ? "bg-signal-soft text-signal"
                                : "bg-royal-soft text-royal"
                            }`}
                          >
                            {sub.status}
                          </span>
                        </div>
                        <p className="mt-0.5 font-data text-[11px] text-ink-muted">
                          {sub.customer_email} · Payment {sub.payment_status}
                        </p>
                      </div>
                      <span className="font-data text-xs font-bold tabular-nums text-ink">
                        {formatINR(sub.total_amount)}
                      </span>
                    </div>

                    <div className="rounded-xl border border-hairline bg-canvas/70 px-3 py-2 font-data text-[11px] tabular-nums text-ink-muted">
                      {sub.items.map((i) => `${i.quantity}× ${i.sku_snapshot}`).join(" · ")}
                    </div>

                    {(action || canCancel) && (
                      <div className="flex flex-wrap items-center gap-2">
                        {sub.status === "PACKED" && (
                          <input
                            type="text"
                            placeholder="Tracking ID (e.g. BLUEDART-991)"
                            value={trackingInputs[sub.id] ?? sub.tracking_id ?? ""}
                            onChange={(e) =>
                              setTrackingInputs({ ...trackingInputs, [sub.id]: e.target.value })
                            }
                            className="min-w-[170px] flex-1 rounded-xl border border-hairline bg-canvas px-3 py-1.5 font-data text-[11px] text-ink focus:border-royal focus:bg-surface focus:outline-none"
                          />
                        )}
                        {action && (
                          <button
                            type="button"
                            disabled={isUpdatingStatus}
                            onClick={() => handleStatusStep(sub.id, action.next)}
                            className="btn-royal inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 font-data text-[11px] font-semibold disabled:opacity-50"
                          >
                            <span>{action.label}</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                        {canCancel && (
                          <button
                            type="button"
                            disabled={isUpdatingStatus}
                            onClick={() => handleStatusStep(sub.id, "CANCELLED")}
                            className="rounded-xl border border-hairline px-3 py-1.5 font-data text-[11px] font-semibold text-signal transition-colors hover:border-signal hover:bg-signal-soft"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
