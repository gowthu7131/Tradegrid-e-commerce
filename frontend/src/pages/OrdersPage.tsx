import {
  Building2,
  CheckCircle2,
  GitBranch,
  Lock,
  Package,
  ShieldCheck,
  Truck,
  XCircle,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store";
import { useGetCustomerOrdersQuery } from "../store/api/ordersApi";
import { openAuthModal } from "../store/slices/uiSlice";
import type { SubOrderStatus } from "../types/api";
import { formatINR } from "../utils/format";

const STATIONS: Array<{ key: SubOrderStatus; label: string }> = [
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "PACKED", label: "Packed" },
  { key: "SHIPPED", label: "Shipped" },
  { key: "DELIVERED", label: "Delivered" },
];

function getStationIndex(status: SubOrderStatus): number {
  switch (status) {
    case "PENDING":
      return -1;
    case "CONFIRMED":
      return 0;
    case "PACKED":
      return 1;
    case "SHIPPED":
      return 2;
    case "DELIVERED":
      return 3;
    case "CANCELLED":
      return -2;
  }
}

export function OrdersPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const { data: ordersResp, isLoading } = useGetCustomerOrdersQuery(undefined, {
    skip: !user,
  });

  if (!user) {
    return (
      <main className="mx-auto max-w-[880px] px-4 py-12 sm:px-6">
        <div className="bento-card p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-verified-soft text-verified">
            <GitBranch className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-ink">Subway-Map Order Timeline</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Sign in (or click DEMO: BUYER in the top bar) to inspect live split-vendor order
            branches.
          </p>
          <button
            type="button"
            onClick={() => dispatch(openAuthModal("login"))}
            className="btn-royal mt-5 rounded-xl px-5 py-2.5 text-xs font-semibold"
          >
            Sign In to View Orders
          </button>
        </div>
      </main>
    );
  }

  const orders = ordersResp?.results ?? [];

  return (
    <main className="mx-auto max-w-[1320px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="hero-mesh-obsidian flex flex-wrap items-center justify-between gap-4 p-6 sm:p-7">
        <div>
          <span className="font-data text-[11px] font-bold uppercase tracking-wider text-verified-bright">
            MULTI-BRANCH FULFILLMENT TELEMETRY
          </span>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tightest text-white sm:text-3xl">
            Subway-Map Order Timeline
          </h1>
          <p className="mt-1 font-data text-xs tabular-nums text-slate-300">
            {orders.length} MASTER ORDER{orders.length === 1 ? "" : "S"} TRACKED IN REAL TIME
          </p>
        </div>
        <Link
          to="/"
          className="btn-royal rounded-xl px-4 py-2.5 text-xs font-semibold"
        >
          + New Procurement
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <div className="bento-card h-56 animate-pulse" />
          <div className="bento-card h-56 animate-pulse" />
        </div>
      ) : orders.length === 0 ? (
        <div className="bento-card p-12 text-center">
          <Package className="mx-auto h-8 w-8 text-ink-muted" />
          <p className="mt-3 text-sm font-bold text-ink">No MasterOrders placed yet</p>
          <p className="mt-1 text-xs text-ink-muted">
            Add SKUs from multiple vendors to watch one MasterOrder branch into independent vendor
            tracks.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => (
            <section key={order.id} className="bento-card overflow-hidden shadow-sm">
              {/* MasterOrder Header (Obsidian) */}
              <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-obsidian to-obsidian-slate px-5 py-4 text-white">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-lg bg-gradient-to-r from-royal to-royal-light px-2.5 py-1 font-data text-xs font-bold text-white shadow-sm">
                    {order.order_number}
                  </span>
                  <span
                    className={`rounded-md px-2.5 py-0.5 font-data text-[10px] font-bold ${
                      order.payment_status === "PAID"
                        ? "bg-verified/20 text-verified-bright"
                        : "bg-amberalert/20 text-amberalert-bright"
                    }`}
                  >
                    PAYMENT: {order.payment_status}
                  </span>
                  <span className="font-data text-[11px] tabular-nums text-slate-400">
                    {new Date(order.created_at).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center gap-4 font-data text-xs tabular-nums">
                  <span className="text-slate-300">
                    GST {formatINR(order.gst_amount)}
                  </span>
                  <span className="text-sm font-bold text-white">
                    Total {formatINR(order.total_amount)}
                  </span>
                </div>
              </div>

              {/* Subway-Map Trunk -> Branch Layout */}
              <div className="bento-grid-bg grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
                {/* Left Trunk Node */}
                <div className="relative flex flex-col justify-between rounded-2xl border border-hairline bg-surface p-4 shadow-sm lg:col-span-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-obsidian font-data text-[10px] font-bold text-white ring-4 ring-indigo-50">
                        M
                      </span>
                      <span className="font-data text-xs font-bold uppercase tracking-wide text-ink">
                        Master Trunk
                      </span>
                    </div>
                    <p className="mt-2.5 font-data text-[11px] tabular-nums text-ink-muted">
                      Split into{" "}
                      <strong className="text-ink">{order.sub_orders.length} Vendor Lines</strong>
                    </p>
                  </div>

                  <div className="mt-4 rounded-xl border border-hairline bg-canvas p-3 font-data text-[11px]">
                    <span className="block text-[10px] uppercase text-ink-muted">Ship To</span>
                    <p className="mt-0.5 font-sans font-semibold text-ink">
                      {order.shipping_address.full_name}
                    </p>
                    <p className="tabular-nums text-ink-muted">
                      {order.shipping_address.city}, {order.shipping_address.state}{" "}
                      {order.shipping_address.pincode}
                    </p>
                  </div>
                </div>

                {/* Right N Independent Vendor Subway Branches */}
                <div className="space-y-4 lg:col-span-9">
                  {order.sub_orders.map((sub, branchIdx) => {
                    const activeIdx = getStationIndex(sub.status);
                    const isCancelled = sub.status === "CANCELLED";

                    return (
                      <div
                        key={sub.id}
                        className="relative rounded-2xl border border-hairline bg-surface p-4 shadow-sm transition-colors hover:border-slate-300 sm:p-5"
                      >
                        {/* Branch Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-obsidian px-2 py-0.5 font-data text-[10px] font-bold tabular-nums text-white">
                              LINE 0{branchIdx + 1}
                            </span>
                            <span className="font-data text-xs font-bold text-ink">
                              {sub.sub_order_number}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                              <Building2 className="h-3.5 w-3.5 text-ink-muted" />
                              {sub.vendor.store_name}
                              <ShieldCheck className="h-3.5 w-3.5 text-verified" />
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 font-data text-[11px] tabular-nums">
                            {sub.tracking_id && (
                              <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-royal-soft px-2.5 py-0.5 font-semibold text-royal">
                                <Truck className="h-3 w-3" />
                                {sub.tracking_id}
                              </span>
                            )}
                            <span className="font-bold text-ink">{formatINR(sub.total_amount)}</span>
                          </div>
                        </div>

                        {/* Interactive Subway Track Stations */}
                        {isCancelled ? (
                          <div className="my-4 flex items-center gap-2 rounded-xl border border-signal/30 bg-signal-soft px-3.5 py-2.5 font-data text-xs font-semibold text-signal">
                            <XCircle className="h-4 w-4" />
                            <span>
                              BRANCH CANCELLED — Stock atomically restored to vendor inventory
                            </span>
                          </div>
                        ) : (
                          <div className="my-6 px-2">
                            {sub.status === "PENDING" && (
                              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-amberalert-soft px-3 py-1 font-data text-[10px] font-bold text-amberalert">
                                <Lock className="h-3 w-3" />
                                AWAITING PAYMENT / VENDOR CONFIRMATION
                              </div>
                            )}
                            <div className="relative flex items-center justify-between">
                              {/* Track Rail Background */}
                              <div className="absolute left-5 right-5 top-4 h-1 rounded-full bg-slate-200" />
                              {/* Completed Track Progress */}
                              {activeIdx >= 0 && (
                                <div
                                  className="absolute left-5 top-4 h-1 rounded-full bg-gradient-to-r from-verified to-verified-bright shadow-[0_0_12px_rgba(16,185,129,0.5)] transition-all duration-500"
                                  style={{
                                    width:
                                      activeIdx === 0
                                        ? "0%"
                                        : `calc(${(activeIdx / (STATIONS.length - 1)) * 100}% - 2.5rem)`,
                                  }}
                                />
                              )}

                              {STATIONS.map((station, idx) => {
                                const completed = activeIdx >= idx;
                                const isCurrent = activeIdx === idx;
                                return (
                                  <div
                                    key={station.key}
                                    className="relative z-10 flex flex-col items-center gap-2"
                                  >
                                    <div
                                      className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all ${
                                        completed
                                          ? "border-verified bg-verified text-white shadow-[0_0_0_4px_rgba(16,185,129,0.16)]"
                                          : "border-slate-300 bg-surface text-ink-muted"
                                      }`}
                                    >
                                      {completed ? (
                                        <CheckCircle2 className="h-4 w-4" />
                                      ) : (
                                        <span className="h-2 w-2 rounded-full bg-slate-300" />
                                      )}
                                      {isCurrent && (
                                        <span className="absolute h-8 w-8 animate-ping rounded-full bg-verified-bright/30" />
                                      )}
                                    </div>
                                    <span
                                      className={`font-data text-[10px] font-bold uppercase tracking-wide ${
                                        completed ? "text-ink" : "text-ink-muted"
                                      }`}
                                    >
                                      {station.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Itemized Snapshots */}
                        <div className="space-y-2 rounded-xl border border-hairline bg-canvas/70 p-3.5 font-data text-xs">
                          {sub.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-md border border-hairline bg-surface px-2 py-0.5 text-[10px] font-bold text-ink">
                                  {item.sku_snapshot}
                                </span>
                                <span className="font-sans text-xs font-semibold text-ink">
                                  {item.product_title_snapshot}
                                </span>
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                                    item.tier_applied === "BULK"
                                      ? "bg-verified-soft text-verified"
                                      : "bg-surface text-ink-muted"
                                  }`}
                                >
                                  {item.quantity}u · {item.tier_applied} @{" "}
                                  {formatINR(item.unit_price_applied)}
                                </span>
                              </div>
                              <span className="font-bold tabular-nums text-ink">
                                {formatINR(item.line_total)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
