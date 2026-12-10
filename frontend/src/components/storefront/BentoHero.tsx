import {
  ArrowRight,
  ArrowUpRight,
  Check,
  GitBranch,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../store";
import { useAddToCartMutation } from "../../store/api/cartApi";
import { useGetCategoriesQuery, useGetVerifiedVendorsQuery } from "../../store/api/catalogApi";
import { pushToast, setCartDrawerOpen, updateCatalogFilters } from "../../store/slices/uiSlice";
import type { Product } from "../../types/api";
import { calcBulkSavingsPercent, extractApiError, formatINR } from "../../utils/format";

interface BentoHeroProps {
  featuredProducts: Product[];
}

export function BentoHero({ featuredProducts }: BentoHeroProps) {
  const dispatch = useAppDispatch();
  const activeVendor = useAppSelector((s) => s.ui.catalogFilters.vendor);
  const activeCategory = useAppSelector((s) => s.ui.catalogFilters.category);

  const { data: vendorsResp } = useGetVerifiedVendorsQuery();
  const { data: categories = [] } = useGetCategoriesQuery();
  const [addToCart, { isLoading: isAdding }] = useAddToCartMutation();

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [simQty, setSimQty] = useState(10);
  const [addedFlag, setAddedFlag] = useState(false);

  const heroProducts = featuredProducts.slice(0, 3);
  const activeProduct = heroProducts[selectedIdx] ?? heroProducts[0];
  const activeVariant =
    activeProduct?.variants.find((v) => v.is_default) ?? activeProduct?.variants[0];

  const simCalc = useMemo(() => {
    if (!activeProduct || !activeVariant) return null;
    const isBulk = simQty >= activeVariant.min_bulk_qty;
    const unitPrice = Number.parseFloat(
      isBulk ? activeVariant.bulk_price : activeVariant.retail_price
    );
    const retailUnit = Number.parseFloat(activeVariant.retail_price);
    const gstRate = Number.parseFloat(activeProduct.gst_rate);
    const subtotal = unitPrice * simQty;
    const gst = (subtotal * gstRate) / 100;
    const total = subtotal + gst;
    const savings = Math.max(0, (retailUnit - unitPrice) * simQty);
    const pct = calcBulkSavingsPercent(activeVariant.retail_price, activeVariant.bulk_price);
    return { isBulk, unitPrice, subtotal, gst, total, savings, pct };
  }, [activeProduct, activeVariant, simQty]);

  const handleQuickAdd = async () => {
    if (!activeVariant) return;
    const qty = Math.min(simQty, Math.max(1, activeVariant.stock_quantity));
    try {
      await addToCart({ variant_id: activeVariant.id, quantity: qty }).unwrap();
      setAddedFlag(true);
      setTimeout(() => setAddedFlag(false), 1400);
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

  const quickCategories = useMemo(() => {
    const list: Array<{ id: string; name: string; slug: string; parentName?: string }> = [];
    for (const root of categories) {
      list.push({ id: root.id, name: root.name, slug: root.slug });
      for (const child of root.children.slice(0, 2)) {
        list.push({ id: child.id, name: child.name, slug: child.slug, parentName: root.name });
      }
    }
    return list.slice(0, 6);
  }, [categories]);

  const vendors = vendorsResp?.results ?? [];

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Tile 1 (Left 7 Cols): Main Editorial + Interactive 1->50 Bulk-Tier Slider */}
      <div className="bento-card bento-grid-bg relative flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-7">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-3 py-1 font-data text-[11px] font-semibold uppercase tracking-wider text-ink">
              <Sparkles className="h-3 w-3 text-signal" />
              Tactile Industrial Commerce OS
            </span>
            <span className="font-data text-[11px] text-ink-muted">
              SELECT FOR UPDATE · MULTI-VENDOR SPLIT
            </span>
          </div>

          <h1 className="mt-5 max-w-2xl text-3xl font-extrabold tracking-tightest text-ink sm:text-4xl">
            Direct-from-Factory B2B &amp; Retail Commerce Grid.
          </h1>
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-ink-muted">
            Instant retail-to-bulk tier switching with automated GST breakdown. One atomic checkout
            splits cleanly across verified suppliers.
          </p>
        </div>

        {/* Interactive Live Bulk-Tier Simulator Slider (1 -> 50 units) */}
        {activeProduct && activeVariant && simCalc ? (
          <div className="mt-6 rounded-xl border border-hairline bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-signal" />
                <span className="font-data text-[11px] font-semibold uppercase tracking-wider text-ink">
                  Live Bulk-Tier Simulator
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {heroProducts.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`rounded-md px-2 py-1 font-data text-[10px] font-semibold transition-colors ${
                      idx === selectedIdx
                        ? "bg-ink text-white"
                        : "border border-hairline bg-canvas text-ink-muted hover:text-ink"
                    }`}
                  >
                    0{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3.5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <Link
                  to={`/products/${activeProduct.slug}`}
                  className="inline-flex items-center gap-1 text-sm font-bold text-ink hover:text-signal"
                >
                  <span className="truncate">{activeProduct.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                </Link>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-data text-[11px] text-ink-muted">
                  <span>SKU {activeVariant.sku}</span>
                  <span>·</span>
                  <span className="text-verified">{activeProduct.vendor.store_name}</span>
                  <span>·</span>
                  <span>Bulk ≥ {activeVariant.min_bulk_qty}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {Array.from(new Set([1, activeVariant.min_bulk_qty, 25, 50])).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSimQty(preset)}
                    className={`rounded-md border px-2 py-1 font-data text-[11px] font-semibold transition-colors ${
                      simQty === preset
                        ? "border-ink bg-ink text-white"
                        : "border-hairline bg-canvas text-ink hover:border-ink/40"
                    }`}
                  >
                    {preset}u
                  </button>
                ))}
              </div>
            </div>

            {/* Range Slider 1 -> 50 */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between font-data text-[11px]">
                <span className="text-ink-muted">
                  Volume Slider: <strong className="text-ink">{simQty} units</strong>
                </span>
                <span className={simCalc.isBulk ? "font-bold text-verified" : "text-ink-muted"}>
                  {simCalc.isBulk
                    ? `BULK UNLOCKED · ${simCalc.pct}% SAVED`
                    : `${Math.max(0, activeVariant.min_bulk_qty - simQty)}u to Bulk Tier`}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                value={simQty}
                onChange={(e) => setSimQty(Number.parseInt(e.target.value, 10))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-hairline accent-signal"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-hairline bg-canvas p-2.5">
                <span className="block font-data text-[10px] uppercase text-ink-muted">
                  Unit Rate
                </span>
                <span className="mt-0.5 block font-data text-sm font-bold text-ink">
                  {formatINR(simCalc.unitPrice)}
                </span>
                <span
                  className={`font-data text-[10px] font-semibold ${
                    simCalc.isBulk ? "text-verified" : "text-ink-muted"
                  }`}
                >
                  {simCalc.isBulk ? `BULK (-${simCalc.pct}%)` : "RETAIL"}
                </span>
              </div>
              <div className="rounded-lg border border-hairline bg-canvas p-2.5">
                <span className="block font-data text-[10px] uppercase text-ink-muted">
                  GST ({activeProduct.gst_rate}%)
                </span>
                <span className="mt-0.5 block font-data text-sm font-bold text-ink">
                  {formatINR(simCalc.gst)}
                </span>
                <span className="font-data text-[10px] text-ink-muted">ITC ELIGIBLE</span>
              </div>
              <div className="rounded-lg border border-hairline bg-canvas p-2.5">
                <span className="block font-data text-[10px] uppercase text-ink-muted">
                  Savings
                </span>
                <span className="mt-0.5 block font-data text-sm font-bold text-verified">
                  {formatINR(simCalc.savings)}
                </span>
                <span className="font-data text-[10px] text-ink-muted">VS RETAIL</span>
              </div>
              <button
                type="button"
                disabled={isAdding || activeVariant.stock_quantity === 0}
                onClick={handleQuickAdd}
                className="flex flex-col items-start justify-center rounded-lg bg-signal p-2.5 text-left text-white transition-colors hover:bg-signal-hover disabled:opacity-50"
              >
                <span className="font-data text-[10px] uppercase text-white/85">
                  {addedFlag ? "Added" : `Add ${simQty} Units`}
                </span>
                <span className="mt-0.5 flex items-center gap-1 font-data text-sm font-bold">
                  {addedFlag ? <Check className="h-4 w-4" /> : formatINR(simCalc.total)}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-hairline bg-surface p-5 font-data text-xs text-ink-muted">
            Connecting to TradeGrid inventory matrix...
          </div>
        )}
      </div>

      {/* Right 5 Cols: Tile 2 (Verified Suppliers) + Tile 3 (Split-Order Diagram) + Tile 4 (Category Matrix) */}
      <div className="flex flex-col gap-3.5 lg:col-span-5">
        {/* Tile 2: Verified Suppliers Node */}
        <div className="bento-card p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-verified" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                Verified Suppliers Node
              </h2>
            </div>
            {activeVendor ? (
              <button
                type="button"
                onClick={() => dispatch(updateCatalogFilters({ vendor: "" }))}
                className="font-data text-[10px] font-semibold text-signal hover:underline"
              >
                Clear
              </button>
            ) : (
              <span className="font-data text-[10px] text-verified">GST VERIFIED</span>
            )}
          </div>

          <div className="space-y-1.5">
            {vendors.slice(0, 3).map((v) => {
              const isSelected = activeVendor === v.slug;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    dispatch(updateCatalogFilters({ vendor: isSelected ? "" : v.slug }))
                  }
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? "border-verified bg-verified-soft"
                      : "border-hairline bg-canvas/60 hover:border-ink/40 hover:bg-surface"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-ink">{v.store_name}</span>
                      <span className="rounded bg-verified-soft px-1.5 py-0.5 font-data text-[9px] font-bold text-verified">
                        GST VERIFIED
                      </span>
                    </div>
                    <p className="mt-0.5 font-data text-[10px] text-ink-muted">
                      {v.gstin}
                      {v.city ? ` · ${v.city}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 font-data text-[11px] font-bold text-ink">
                    ★ {v.rating}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tile 3: Atomic Split-Order Explainer Pill */}
        <div className="bento-obsidian px-4 py-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitBranch className="h-3.5 w-3.5 text-signal" />
              <span className="font-data text-[10px] font-bold uppercase tracking-wider text-white">
                Atomic Split-Order Engine
              </span>
            </div>
            <Link
              to="/orders"
              className="font-data text-[10px] font-semibold text-verified hover:underline"
            >
              View Subway Map →
            </Link>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 font-data text-[10px]">
            <div className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-white">
              1 Master Cart
            </div>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-signal" />
            <div className="flex flex-1 items-center gap-1.5">
              <span className="flex-1 truncate rounded border border-verified/40 bg-verified/15 px-2 py-1 text-center text-verified">
                Sub-Order V01
              </span>
              <span className="flex-1 truncate rounded border border-signal/40 bg-signal/15 px-2 py-1 text-center text-signal">
                Sub-Order V02
              </span>
            </div>
          </div>
        </div>

        {/* Tile 4: Category Matrix Tile */}
        <div className="bento-card flex-1 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-ink-muted" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
                Category Matrix
              </h2>
            </div>
            <span className="font-data text-[10px] text-ink-muted">SELF-REF TREE</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {quickCategories.map((cat, idx) => {
              const isSelected = activeCategory === cat.slug;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    dispatch(updateCatalogFilters({ category: isSelected ? "" : cat.slug }))
                  }
                  className={`flex flex-col justify-between rounded-lg border p-2 text-left transition-colors ${
                    isSelected
                      ? "border-ink bg-ink text-white"
                      : "border-hairline bg-canvas/50 text-ink hover:border-ink/40 hover:bg-surface"
                  }`}
                >
                  <span
                    className={`font-data text-[9px] ${
                      isSelected ? "text-white/70" : "text-ink-muted"
                    }`}
                  >
                    0{idx + 1} {cat.parentName ? `· ${cat.parentName.split(" ")[0]}` : ""}
                  </span>
                  <span className="mt-0.5 truncate text-xs font-semibold">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
