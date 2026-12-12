import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Building2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../store";
import {
  cartApi,
  useClearCartMutation,
  useGetCartQuery,
  useRemoveCartItemMutation,
  useUpdateCartItemMutation,
} from "../../store/api/cartApi";
import { clearStoredCartData } from "../../store/slices/authSlice";
import { openAuthModal, pushToast, setCartDrawerOpen } from "../../store/slices/uiSlice";
import { extractApiError, formatINR } from "../../utils/format";

export function CartDrawer() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const isOpen = useAppSelector((s) => s.ui.isCartDrawerOpen);
  const user = useAppSelector((s) => s.auth.user);

  const { data: cart, refetch: refetchCart } = useGetCartQuery();
  const [updateItem, { isLoading: isUpdating }] = useUpdateCartItemMutation();
  const [removeItem, { isLoading: isRemoving }] = useRemoveCartItemMutation();
  const [clearCart, { isLoading: isClearing }] = useClearCartMutation();
  const [removingItemId, setRemovingItemId] = useState<string | null>(null);

  const vendorGroups = cart?.vendor_groups ?? [];
  const summary = cart?.summary;
  const isMutating = isUpdating || isRemoving || isClearing;

  const handleUpdateQuantity = async (itemId: string, nextQuantity: number) => {
    try {
      await updateItem({ item_id: itemId, quantity: nextQuantity }).unwrap();
    } catch (err) {
      dispatch(
        pushToast({
          title: "Cart Update Failed",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    setRemovingItemId(itemId);
    try {
      await removeItem(itemId).unwrap();
      dispatch(cartApi.util.invalidateTags(["Cart"]));
      await refetchCart();
    } catch (err) {
      dispatch(
        pushToast({
          title: "Cannot Remove Item",
          description: extractApiError(err),
          tone: "error",
        })
      );
    } finally {
      setRemovingItemId(null);
    }
  };

  const handleClearCart = async () => {
    try {
      await clearCart().unwrap();
      clearStoredCartData();
      dispatch(cartApi.util.invalidateTags(["Cart"]));
      await refetchCart();
    } catch (err) {
      dispatch(
        pushToast({
          title: "Cannot Clear Cart",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  const handleProceedCheckout = () => {
    dispatch(setCartDrawerOpen(false));
    if (!user) {
      dispatch(openAuthModal("login"));
      return;
    }
    navigate("/checkout");
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-obsidian/65 backdrop-blur-md"
          onClick={() => dispatch(setCartDrawerOpen(false))}
        >
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="flex h-full w-full max-w-lg flex-col border-l border-hairline bg-canvas shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Obsidian Header */}
            <div className="flex items-center justify-between border-b border-white/10 bg-slate-950 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                  <ShoppingBag className="h-4 w-4 text-amberalert-bright" />
                </div>
                <div>
                  <h2 className="text-base font-bold tracking-display text-white">
                    Split-Vendor Procurement Cart
                  </h2>
                  <p className="font-data text-[11px] tabular-nums text-slate-400">
                    {summary?.vendor_count ?? 0} VENDOR SPLIT(S) · {summary?.total_units ?? 0} UNITS
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {vendorGroups.length > 0 && (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={handleClearCart}
                    className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-data text-[11px] text-slate-300 transition-colors hover:border-signal/60 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isClearing ? "Clearing..." : "Clear"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dispatch(setCartDrawerOpen(false))}
                  className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body: Vendor-Grouped Sub-Orders */}
            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {vendorGroups.length === 0 ? (
                <div className="bento-card flex flex-col items-center justify-center px-6 py-16 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-hairline bg-canvas">
                    <ShoppingBag className="h-5 w-5 text-ink-muted" />
                  </div>
                  <p className="text-sm font-bold text-ink">Your procurement grid is empty</p>
                  <p className="mt-1 max-w-xs text-xs text-ink-muted">
                    Add retail units or unlock B2B bulk tiers from verified suppliers across the catalog.
                  </p>
                </div>
              ) : (
                vendorGroups.map((group, idx) => (
                  <div key={group.vendor.id} className="bento-card overflow-hidden">
                    {/* Vendor Sub-Order Header */}
                    <div className="flex items-center justify-between border-b border-hairline bg-canvas/80 px-4 py-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="rounded-md bg-obsidian px-1.5 py-0.5 font-data text-[10px] font-bold text-white">
                          S{idx + 1}
                        </span>
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                        <span className="truncate text-xs font-bold text-ink">
                          {group.vendor.store_name}
                        </span>
                        {group.vendor.is_verified && (
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-verified" />
                        )}
                      </div>
                      <span className="font-data text-[10px] text-ink-muted">
                        GSTIN {group.vendor.gstin}
                      </span>
                    </div>

                    {/* Items inside Vendor Group */}
                    <div className="divide-y divide-hairline">
                      {group.items.map((item) => (
                        <div key={item.id} className="flex gap-3.5 p-4">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-hairline bg-canvas">
                            {item.thumbnail_url ? (
                              <img
                                src={item.thumbnail_url}
                                alt={item.product_title}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center font-data text-[10px] text-ink-muted">
                                SKU
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-ink">
                                  {item.product_title}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span className="font-data text-[10px] text-ink-muted">
                                    {item.sku}
                                  </span>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 font-data text-[10px] font-semibold tabular-nums ${
                                      item.tier_applied === "BULK"
                                        ? "bg-verified-soft text-verified"
                                        : "bg-canvas text-ink-muted"
                                    }`}
                                  >
                                    {item.tier_applied} @ {formatINR(item.unit_price_applied)}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isMutating || removingItemId === item.id}
                                onClick={() => handleRemoveItem(item.id)}
                                className="text-ink-muted transition-colors hover:text-signal disabled:cursor-not-allowed disabled:opacity-40"
                                title="Remove item"
                                aria-label="Remove item"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {item.units_to_bulk_tier > 0 ? (
                              <div className="mt-2.5">
                                <div className="mb-1 flex items-center justify-between font-data text-[10px] tabular-nums">
                                  <span className="font-semibold text-royal">
                                    +{item.units_to_bulk_tier}u to unlock Bulk Tier (
                                    {formatINR(item.bulk_price)}/u)
                                  </span>
                                  <span className="text-ink-muted">
                                    {item.quantity}/{item.min_bulk_qty}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-hairline">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-royal to-royal-light transition-all"
                                    style={{
                                      width: `${Math.min(
                                        100,
                                        Math.round((item.quantity / item.min_bulk_qty) * 100)
                                      )}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2.5">
                                <div className="mb-1 flex items-center justify-between font-data text-[10px] font-semibold tabular-nums text-verified">
                                  <span>BULK TIER UNLOCKED</span>
                                  <span>-{formatINR(item.savings_vs_retail)} SAVED</span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-verified-soft">
                                  <div className="h-full w-full rounded-full bg-verified-bright" />
                                </div>
                              </div>
                            )}

                            <div className="mt-3 flex items-center justify-between">
                              <div className="inline-flex items-center rounded-lg border border-hairline bg-canvas">
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() => handleUpdateQuantity(item.id, item.quantity - 1)}
                                  className="px-2 py-1 text-ink-muted hover:text-ink disabled:opacity-40"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-[2.2rem] text-center font-data text-xs font-bold tabular-nums text-ink">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={isMutating || item.quantity >= item.stock_quantity}
                                  onClick={() => handleUpdateQuantity(item.id, item.quantity + 1)}
                                  className="px-2 py-1 text-ink-muted hover:text-ink disabled:opacity-40"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>

                              <div className="text-right">
                                <p className="font-data text-xs font-bold tabular-nums text-ink">
                                  {formatINR(item.line_total)}
                                </p>
                                <p className="font-data text-[10px] tabular-nums text-ink-muted">
                                  incl. {item.gst_rate}% GST ({formatINR(item.line_gst)})
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Per-Vendor Split Totals */}
                    <div className="flex items-center justify-between border-t border-hairline bg-canvas/70 px-4 py-2.5 font-data text-[11px] tabular-nums">
                      <span className="text-ink-muted">
                        Vendor Subtotal {formatINR(group.subtotal_amount)} + GST{" "}
                        {formatINR(group.gst_amount)}
                      </span>
                      <span className="font-bold text-ink">{formatINR(group.total_amount)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Totals & Checkout CTA */}
            {vendorGroups.length > 0 && summary && (
              <div className="border-t border-hairline bg-surface p-5 shadow-[0_-10px_28px_-14px_rgba(15,23,42,0.12)]">
                <div className="space-y-1.5 font-data text-xs tabular-nums">
                  <div className="flex justify-between text-ink-muted">
                    <span>Taxable Subtotal</span>
                    <span className="font-medium text-ink">{formatINR(summary.subtotal_amount)}</span>
                  </div>
                  <div className="flex justify-between text-ink-muted">
                    <span>Estimated GST</span>
                    <span className="font-medium text-ink">{formatINR(summary.gst_amount)}</span>
                  </div>
                  {Number.parseFloat(summary.bulk_savings) > 0 && (
                    <div className="flex justify-between font-semibold text-verified">
                      <span>B2B Bulk Tier Savings</span>
                      <span>-{formatINR(summary.bulk_savings)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-hairline pt-2.5 text-sm font-bold text-ink">
                    <span>Grand Total ({summary.vendor_count} Sub-Orders)</span>
                    <span className="text-base">{formatINR(summary.total_amount)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleProceedCheckout}
                  className="btn-royal mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
                >
                  <span>Proceed to Atomic Checkout</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
