import { motion } from "framer-motion";
import { Check, Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch } from "../../store";
import { useAddToCartMutation } from "../../store/api/cartApi";
import { pushToast, setCartDrawerOpen } from "../../store/slices/uiSlice";
import type { Product } from "../../types/api";
import { calcBulkSavingsPercent, extractApiError, formatINR } from "../../utils/format";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const dispatch = useAppDispatch();
  const [addToCart, { isLoading }] = useAddToCartMutation();

  const defaultVariant =
    product.variants.find((v) => v.is_default) ?? product.variants[0];
  const [tierMode, setTierMode] = useState<"RETAIL" | "BULK">("RETAIL");
  const [justAdded, setJustAdded] = useState(false);

  if (!defaultVariant) return null;

  const isBulk = tierMode === "BULK";
  const displayedPrice = isBulk ? defaultVariant.bulk_price : defaultVariant.retail_price;
  const savingsPct = calcBulkSavingsPercent(defaultVariant.retail_price, defaultVariant.bulk_price);
  const inStock = defaultVariant.stock_quantity > 0;
  const isLowStock = inStock && defaultVariant.stock_quantity <= 5;
  const addQty = isBulk
    ? Math.min(defaultVariant.min_bulk_qty, Math.max(1, defaultVariant.stock_quantity))
    : 1;
  const thumbnail = product.images[0]?.image_url;

  const handleAdd = async () => {
    if (!inStock) return;
    try {
      await addToCart({ variant_id: defaultVariant.id, quantity: addQty }).unwrap();
      setJustAdded(true);
      setTimeout(() => setJustAdded(false), 1200);
      dispatch(setCartDrawerOpen(true));
    } catch (err) {
      dispatch(
        pushToast({
          title: "Cannot Add SKU",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  return (
    <article className="bento-card group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-xl">
      {/* Media + Telemetry Chips */}
      <Link
        to={`/products/${product.slug}`}
        className="relative block aspect-[4/3] overflow-hidden border-b border-hairline bg-canvas"
      >
        {thumbnail ? (
          <img
            src={thumbnail}
            alt={product.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-data text-xs text-ink-muted">
            NO IMAGE
          </div>
        )}

        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span className="rounded-md border border-hairline bg-surface/95 px-2 py-0.5 font-data text-[10px] font-semibold text-ink shadow-sm backdrop-blur-sm">
            {defaultVariant.sku}
          </span>
        </div>

        {/* Stock Status Dot Indicator */}
        <div className="absolute right-3 top-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface/95 px-2.5 py-0.5 font-data text-[10px] font-semibold tabular-nums shadow-sm backdrop-blur-sm ${
              !inStock ? "text-ink-muted" : isLowStock ? "text-amberalert" : "text-verified"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {inStock && (
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    isLowStock ? "animate-ping bg-amberalert-bright" : "bg-verified-bright"
                  }`}
                />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  !inStock
                    ? "bg-slate-400"
                    : isLowStock
                    ? "bg-amberalert-bright"
                    : "bg-verified-bright"
                }`}
              />
            </span>
            {!inStock
              ? "OUT"
              : isLowStock
              ? `LOW: ${defaultVariant.stock_quantity}`
              : `STK: ${defaultVariant.stock_quantity}`}
          </span>
        </div>
      </Link>

      {/* Body */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 truncate font-data text-[11px] font-semibold text-verified">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{product.vendor.store_name}</span>
            </span>
            <span className="shrink-0 rounded bg-canvas px-1.5 py-0.5 font-data text-[10px] uppercase text-ink-muted">
              {product.category.name}
            </span>
          </div>

          <Link
            to={`/products/${product.slug}`}
            className="mt-2 line-clamp-2 block text-sm font-bold leading-snug text-ink transition-colors group-hover:text-royal"
          >
            {product.title}
          </Link>

          {/* Crisp Retail vs. Bulk MOQ Price Split Pill */}
          <div className="mt-3 rounded-xl border border-hairline bg-canvas p-1">
            <div className="relative grid grid-cols-2 gap-1">
              {(["RETAIL", "BULK"] as const).map((mode) => {
                const selected = tierMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTierMode(mode)}
                    className={`relative z-10 rounded-lg px-2 py-1.5 font-data text-[10px] font-semibold tabular-nums transition-colors ${
                      selected
                        ? mode === "BULK"
                          ? "text-verified"
                          : "text-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId={`tier-pill-${product.id}`}
                        transition={{ type: "spring", stiffness: 450, damping: 32 }}
                        className={`absolute inset-0 -z-10 rounded-lg border bg-surface shadow-sm ${
                          mode === "BULK" ? "border-verified/30" : "border-hairline"
                        }`}
                      />
                    )}
                    {mode === "RETAIL"
                      ? "1 Unit Retail"
                      : `MOQ ${defaultVariant.min_bulk_qty}+ Bulk`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Price + Action Row */}
        <div className="mt-4 flex items-end justify-between gap-2 border-t border-hairline pt-3.5">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-data text-lg font-bold tracking-tight tabular-nums text-ink">
                {formatINR(displayedPrice)}
              </span>
              {isBulk && savingsPct > 0 && (
                <span className="rounded-md bg-verified-soft px-1.5 py-0.5 font-data text-[10px] font-bold tabular-nums text-verified">
                  -{savingsPct}%
                </span>
              )}
            </div>
            <p className="font-data text-[10px] tabular-nums text-ink-muted">
              +{product.gst_rate}% GST · {product.variants.length} SKU
              {product.variants.length > 1 ? "s" : ""}
            </p>
          </div>

          <button
            type="button"
            disabled={!inStock || isLoading}
            onClick={handleAdd}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-data text-xs font-semibold tabular-nums transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
              justAdded
                ? "bg-verified text-white shadow-sm"
                : "btn-royal"
            }`}
          >
            {justAdded ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{justAdded ? "Added" : `Add ${addQty}`}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
