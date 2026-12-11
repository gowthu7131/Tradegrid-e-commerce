import { ArrowLeft, Check, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAppDispatch } from "../store";
import { useAddToCartMutation } from "../store/api/cartApi";
import { useGetProductDetailQuery } from "../store/api/catalogApi";
import { pushToast, setCartDrawerOpen } from "../store/slices/uiSlice";
import { calcBulkSavingsPercent, extractApiError, formatINR } from "../utils/format";

export function ProductDetailPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const dispatch = useAppDispatch();

  const { data: product, isLoading, error } = useGetProductDetailQuery(slug);
  const [addToCart, { isLoading: isAdding }] = useAddToCartMutation();

  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!product || product.variants.length === 0) return;
    const requestedSku = searchParams.get("sku")?.toUpperCase();
    const matched =
      (requestedSku && product.variants.find((v) => v.sku === requestedSku)) ||
      product.variants.find((v) => v.is_default) ||
      product.variants[0];
    setSelectedVariantId(matched.id);
    setQuantity(1);
  }, [product, searchParams]);

  const variant = useMemo(
    () => product?.variants.find((v) => v.id === selectedVariantId) ?? product?.variants[0],
    [product, selectedVariantId]
  );

  const pricing = useMemo(() => {
    if (!product || !variant) return null;
    const isBulk = quantity >= variant.min_bulk_qty;
    const unitPrice = Number.parseFloat(isBulk ? variant.bulk_price : variant.retail_price);
    const retailPrice = Number.parseFloat(variant.retail_price);
    const gstRate = Number.parseFloat(product.gst_rate);
    const subtotal = unitPrice * quantity;
    const gstAmount = (subtotal * gstRate) / 100;
    const total = subtotal + gstAmount;
    const savings = Math.max(0, (retailPrice - unitPrice) * quantity);
    const bulkPct = calcBulkSavingsPercent(variant.retail_price, variant.bulk_price);
    const unitsRemainingForBulk = Math.max(0, variant.min_bulk_qty - quantity);
    return {
      isBulk,
      unitPrice,
      subtotal,
      gstAmount,
      total,
      savings,
      bulkPct,
      unitsRemainingForBulk,
    };
  }, [product, variant, quantity]);

  if (isLoading) {
    return (
      <main className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="bento-card h-96 animate-pulse p-8" />
      </main>
    );
  }

  if (error || !product || !variant || !pricing) {
    return (
      <main className="mx-auto max-w-[1280px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="bento-card p-10 text-center">
          <p className="text-base font-bold text-ink">Product not found</p>
          <Link
            to="/"
            className="btn-royal mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Storefront
          </Link>
        </div>
      </main>
    );
  }

  const handleAdd = async () => {
    if (variant.stock_quantity <= 0) return;
    try {
      await addToCart({ variant_id: variant.id, quantity }).unwrap();
      setAdded(true);
      setTimeout(() => setAdded(false), 1200);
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
    <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surface px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-slate-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Catalog
        </Link>
        <span className="font-data text-xs text-ink-muted">
          {product.category.name} / {variant.sku}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Product Image + Vendor KYC Card */}
        <div className="space-y-4 lg:col-span-6">
          <div className="bento-card overflow-hidden">
            <div className="aspect-[4/3] bg-canvas">
              {product.images[0]?.image_url ? (
                <img
                  src={product.images[0].image_url}
                  alt={product.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-data text-xs text-ink-muted">
                  NO IMAGE
                </div>
              )}
            </div>
          </div>

          <div className="bento-card flex items-center justify-between p-4">
            <div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-verified" />
                <span className="text-sm font-bold text-ink">{product.vendor.store_name}</span>
                <span className="rounded-md bg-verified-soft px-2 py-0.5 font-data text-[10px] font-bold text-verified">
                  KYC VERIFIED
                </span>
              </div>
              <p className="mt-1 font-data text-xs text-ink-muted">
                GSTIN: {product.vendor.gstin}
                {product.vendor.city ? ` · ${product.vendor.city}` : ""}
              </p>
            </div>
            <div className="rounded-xl border border-amberalert/25 bg-amberalert-soft px-3.5 py-1.5 text-right font-data">
              <span className="block text-[9px] font-semibold text-amberalert">SUPPLIER RATING</span>
              <span className="text-sm font-bold tabular-nums text-amberalert">
                ★ {product.vendor.rating}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Variant Picker, Quantity Stepper & Live GST Breakdown */}
        <div className="space-y-4 lg:col-span-6">
          <div className="bento-card p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-hairline bg-canvas px-2.5 py-0.5 font-data text-[11px] font-semibold text-ink">
                SKU {variant.sku}
              </span>
              <span
                className={`rounded-md px-2.5 py-0.5 font-data text-[11px] font-semibold tabular-nums ${
                  pricing.isBulk
                    ? "bg-verified-soft text-verified"
                    : "bg-canvas text-ink-muted"
                }`}
              >
                {pricing.isBulk ? (
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    BULK TIER UNLOCKED (-{pricing.bulkPct}%)
                  </span>
                ) : (
                  `RETAIL TIER · BULK AT ${variant.min_bulk_qty}+`
                )}
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-extrabold tracking-display text-ink sm:text-3xl">
              {product.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{product.description}</p>

            {/* Variant Selector */}
            <div className="mt-5">
              <p className="mb-2 font-data text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Select SKU Variant
              </p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const isSelected = v.id === variant.id;
                  const attrs = Object.entries(v.attributes)
                    .map(([k, val]) => `${k}: ${val}`)
                    .join(" · ");
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQuantity((prev) => Math.min(prev, Math.max(1, v.stock_quantity)));
                      }}
                      className={`rounded-xl border px-3.5 py-2 text-left transition-all ${
                        isSelected
                          ? "border-obsidian bg-obsidian text-white shadow-sm"
                          : "border-hairline bg-canvas text-ink hover:border-slate-300"
                      }`}
                    >
                      <span className="block font-data text-xs font-bold">{v.sku}</span>
                      {attrs && (
                        <span
                          className={`block font-data text-[10px] ${
                            isSelected ? "text-slate-300" : "text-ink-muted"
                          }`}
                        >
                          {attrs}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Stepper + Presets */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-5">
              <div>
                <p className="mb-1.5 font-data text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Procurement Quantity
                </p>
                <div className="inline-flex items-center rounded-xl border border-hairline bg-canvas">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3 py-2 text-ink-muted hover:text-ink"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, variant.stock_quantity)}
                    value={quantity}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) {
                        setQuantity(Math.max(1, Math.min(val, Math.max(1, variant.stock_quantity))));
                      }
                    }}
                    className="w-16 bg-transparent text-center font-data text-sm font-bold tabular-nums text-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(Math.max(1, variant.stock_quantity), q + 1))
                    }
                    className="px-3 py-2 text-ink-muted hover:text-ink"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {Array.from(new Set([1, variant.min_bulk_qty, 25, 50]))
                  .filter((p) => p <= Math.max(1, variant.stock_quantity))
                  .map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuantity(preset)}
                      className={`rounded-xl border px-3 py-1.5 font-data text-xs font-semibold tabular-nums transition-all ${
                        quantity === preset
                          ? "border-obsidian bg-obsidian text-white shadow-sm"
                          : "border-hairline bg-canvas text-ink hover:border-slate-300"
                      }`}
                    >
                      {preset === variant.min_bulk_qty ? `${preset} (Bulk)` : `${preset}u`}
                    </button>
                  ))}
              </div>
            </div>

            {!pricing.isBulk && pricing.unitsRemainingForBulk > 0 && (
              <p className="mt-2.5 font-data text-xs font-medium tabular-nums text-royal">
                Add {pricing.unitsRemainingForBulk} more unit(s) to unlock Bulk Price{" "}
                {formatINR(variant.bulk_price)}/unit.
              </p>
            )}

            {/* Live GST & Pricing Breakdown Table */}
            <div className="mt-5 rounded-xl border border-hairline bg-canvas p-4 font-data text-xs tabular-nums">
              <div className="flex justify-between py-1 text-ink-muted">
                <span>Applied Unit Rate ({pricing.isBulk ? "BULK" : "RETAIL"})</span>
                <span className="font-semibold text-ink">{formatINR(pricing.unitPrice)}</span>
              </div>
              <div className="flex justify-between py-1 text-ink-muted">
                <span>Taxable Subtotal ({quantity} units)</span>
                <span className="font-semibold text-ink">{formatINR(pricing.subtotal)}</span>
              </div>
              <div className="flex justify-between py-1 text-ink-muted">
                <span>GST Tax ({product.gst_rate}%)</span>
                <span className="font-semibold text-ink">{formatINR(pricing.gstAmount)}</span>
              </div>
              {pricing.savings > 0 && (
                <div className="flex justify-between py-1 text-verified">
                  <span>B2B Volume Savings</span>
                  <span className="font-bold">-{formatINR(pricing.savings)}</span>
                </div>
              )}
              <div className="mt-2 flex justify-between border-t border-hairline pt-2.5 text-base font-bold text-ink">
                <span>Total Incl. GST</span>
                <span>{formatINR(pricing.total)}</span>
              </div>
            </div>

            {/* Add to Cart CTA */}
            <div className="mt-5 flex items-center justify-between gap-4">
              <div className="font-data text-xs tabular-nums">
                <span className="block text-[10px] uppercase text-ink-muted">AVAILABLE STOCK</span>
                <span
                  className={`font-bold ${
                    variant.stock_quantity === 0
                      ? "text-ink-muted"
                      : variant.stock_quantity <= 5
                      ? "text-amberalert"
                      : "text-verified"
                  }`}
                >
                  {variant.stock_quantity} UNITS
                </span>
              </div>

              <button
                type="button"
                disabled={variant.stock_quantity === 0 || isAdding}
                onClick={handleAdd}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 font-data text-sm font-semibold tabular-nums transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                  added ? "bg-verified text-white" : "btn-royal"
                }`}
              >
                {added ? <Check className="h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
                <span>
                  {variant.stock_quantity === 0
                    ? "Out of Stock"
                    : added
                    ? "Added to Split-Vendor Cart"
                    : `Add ${quantity} Unit${quantity > 1 ? "s" : ""} · ${formatINR(pricing.total)}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
