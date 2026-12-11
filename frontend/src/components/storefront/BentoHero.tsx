import {
  ArrowRight,
  ArrowUpRight,
  Award,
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
      {/* Tile 1 (Left 7 Cols): Deep Obsidian Radial-Mesh Hero + Interactive B2B Bulk Savings Simulator */}
      <div className="hero-mesh-obsidian obsidian-grid-bg relative flex flex-col justify-between overflow-hidden p-6 sm:p-8 lg:col-span-7">
        {/* Subtle ambient edge highlight */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-indigo-500/15 blur-3xl" />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amberalert-bright/30 bg-amberalert/10 px-3 py-1 font-data text-[11px] font-semibold uppercase tracking-wider text-amberalert-bright">
              <Sparkles className="h-3 w-3" />
              Executive B2B Commerce OS
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-data text-[10px] uppercase tracking-wider text-slate-300">
              SELECT FOR UPDATE · MULTI-VENDOR SPLIT
            </span>
          </div>

          <h1 className="mt-5 max-w-2xl text-3xl font-extrabold tracking-tightest text-white sm:text-4xl">
            Direct-from-Factory{" "}
            <span className="bg-gradient-to-r from-indigo-300 via-white to-amber-200 bg-clip-text text-transparent">
              B2B &amp; Retail
            </span>{" "}
            Commerce Grid.
          </h1>
          <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-slate-300">
            Instant retail-to-bulk tier switching with automated GST breakdown. One atomic checkout
            splits cleanly across verified suppliers.
          </p>
        </div>

        {/* Interactive Live B2B Bulk Savings Simulator Card */}
        {activeProduct && activeVariant && simCalc ? (
          <div className="relative z-10 mt-6 rounded-2xl border border-white/15 bg-slate-900/80 p-4 shadow-2xl backdrop-blur-md sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-400" />
                <span className="font-data text-[11px] font-bold uppercase tracking-wider text-white">
                  B2B Bulk Savings Simulator
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {heroProducts.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`rounded-lg px-2.5 py-1 font-data text-[10px] font-bold tabular-nums transition-all ${
                      idx === selectedIdx
                        ? "bg-gradient-to-r from-royal to-royal-light text-white shadow-sm"
                        : "border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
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
                  className="inline-flex items-center gap-1 text-sm font-bold text-white transition-colors hover:text-indigo-300"
                >
                  <span className="truncate">{activeProduct.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                </Link>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-data text-[11px] tabular-nums text-slate-400">
                  <span>SKU {activeVariant.sku}</span>
                  <span>·</span>
                  <span className="text-verified-bright">{activeProduct.vendor.store_name}</span>
                  <span>·</span>
                  <span>MOQ Bulk ≥ {activeVariant.min_bulk_qty}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {Array.from(new Set([1, activeVariant.min_bulk_qty, 25, 50])).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSimQty(preset)}
                    className={`rounded-lg border px-2.5 py-1 font-data text-[11px] font-semibold tabular-nums transition-all ${
                      simQty === preset
                        ? "border-indigo-400/60 bg-indigo-500/25 text-white"
                        : "border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white"
                    }`}
                  >
                    {preset}u
                  </button>
                ))}
              </div>
            </div>

            {/* Range Slider 1 -> 50 */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between font-data text-[11px] tabular-nums">
                <span className="text-slate-300">
                  Volume Slider: <strong className="text-white">{simQty} units</strong>
                </span>
                <span
                  className={
                    simCalc.isBulk
                      ? "rounded-full bg-verified/15 px-2 py-0.5 font-bold text-verified-bright"
                      : "text-slate-400"
                  }
                >
                  {simCalc.isBulk
                    ? `BULK TIER UNLOCKED · ${simCalc.pct}% SAVED`
                    : `${Math.max(0, activeVariant.min_bulk_qty - simQty)}u to Bulk MOQ`}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                value={simQty}
                onChange={(e) => setSimQty(Number.parseInt(e.target.value, 10))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-indigo-500"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <span className="block font-data text-[10px] uppercase text-slate-400">
                  Unit Rate
                </span>
                <span className="mt-0.5 block font-data text-sm font-bold tabular-nums text-white">
                  {formatINR(simCalc.unitPrice)}
                </span>
                <span
                  className={`font-data text-[10px] font-semibold ${
                    simCalc.isBulk ? "text-verified-bright" : "text-slate-400"
                  }`}
                >
                  {simCalc.isBulk ? `BULK (-${simCalc.pct}%)` : "RETAIL"}
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                <span className="block font-data text-[10px] uppercase text-slate-400">
                  GST ({activeProduct.gst_rate}%)
                </span>
                <span className="mt-0.5 block font-data text-sm font-bold tabular-nums text-white">
                  {formatINR(simCalc.gst)}
                </span>
                <span className="font-data text-[10px] text-amberalert-bright">ITC ELIGIBLE</span>
              </div>
              <div className="rounded-xl border border-verified-bright/25 bg-verified/10 p-3">
                <span className="block font-data text-[10px] uppercase text-verified-bright">
                  Live Savings
                </span>
                <span className="mt-0.5 block font-data text-sm font-bold tabular-nums text-verified-bright">
                  {formatINR(simCalc.savings)}
                </span>
                <span className="font-data text-[10px] text-emerald-200/80">VS RETAIL</span>
              </div>
              <button
                type="button"
                disabled={isAdding || activeVariant.stock_quantity === 0}
                onClick={handleQuickAdd}
                className={`flex flex-col items-start justify-center rounded-xl p-3 text-left transition-all disabled:opacity-50 ${
                  addedFlag ? "bg-verified text-white" : "btn-royal"
                }`}
              >
                <span className="font-data text-[10px] uppercase text-indigo-100">
                  {addedFlag ? "Added" : `Add ${simQty} Units`}
                </span>
                <span className="mt-0.5 flex items-center gap-1 font-data text-sm font-bold tabular-nums">
                  {addedFlag ? <Check className="h-4 w-4" /> : formatINR(simCalc.total)}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="relative z-10 mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 font-data text-xs text-slate-300">
            Connecting to TradeGrid inventory matrix...
          </div>
        )}
      </div>

      {/* Right 5 Cols: Tile 2 (Verified Supplier Trust Metrics) + Tile 3 (Split-Order Diagram) + Tile 4 (Category Matrix) */}
      <div className="flex flex-col gap-3.5 lg:col-span-5">
        {/* Tile 2: Verified Supplier Trust Metrics */}
        <div className="bento-card p-4">
          <div className="mb-3 flex items-center justify-between">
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
                className="font-data text-[10px] font-semibold text-royal hover:underline"
              >
                Clear Filter
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-verified-soft px-2 py-0.5 font-data text-[10px] font-bold text-verified">
                <Award className="h-3 w-3 text-amberalert" />
                {vendors.length || "100%"} GST VERIFIED
              </span>
            )}
          </div>

          <div className="space-y-2">
            {vendors.slice(0, 3).map((v) => {
              const isSelected = activeVendor === v.slug;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    dispatch(updateCatalogFilters({ vendor: isSelected ? "" : v.slug }))
                  }
                  className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
                    isSelected
                      ? "border-verified bg-verified-soft/70 shadow-sm"
                      : "border-hairline bg-canvas/70 hover:border-slate-300 hover:bg-surface hover:shadow-sm"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-ink">{v.store_name}</span>
                      <span className="rounded-md bg-verified-soft px-1.5 py-0.5 font-data text-[9px] font-bold text-verified">
                        GST VERIFIED
                      </span>
                    </div>
                    <p className="mt-0.5 font-data text-[10px] tabular-nums text-ink-muted">
                      {v.gstin}
                      {v.city ? ` · ${v.city}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-amberalert/25 bg-amberalert-soft px-2 py-0.5 font-data text-[11px] font-bold tabular-nums text-amberalert">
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
              <GitBranch className="h-3.5 w-3.5 text-indigo-400" />
              <span className="font-data text-[10px] font-bold uppercase tracking-wider text-white">
                Atomic Split-Order Engine
              </span>
            </div>
            <Link
              to="/orders"
              className="font-data text-[10px] font-semibold text-verified-bright hover:underline"
            >
              View Subway Map →
            </Link>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 font-data text-[10px]">
            <div className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 font-semibold text-white">
              1 Master Cart
            </div>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <div className="flex flex-1 items-center gap-1.5">
              <span className="flex-1 truncate rounded-lg border border-verified-bright/35 bg-verified/15 px-2 py-1.5 text-center font-semibold text-verified-bright">
                Sub-Order V01
              </span>
              <span className="flex-1 truncate rounded-lg border border-amberalert-bright/35 bg-amberalert/15 px-2 py-1.5 text-center font-semibold text-amberalert-bright">
                Sub-Order V02
              </span>
            </div>
          </div>
        </div>

        {/* Tile 4: Category Matrix Tile */}
        <div className="bento-card flex-1 p-4">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-royal" />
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
                  className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                    isSelected
                      ? "border-obsidian bg-obsidian text-white shadow-sm"
                      : "border-hairline bg-canvas/70 text-ink hover:border-slate-300 hover:bg-surface"
                  }`}
                >
                  <span
                    className={`font-data text-[9px] tabular-nums ${
                      isSelected ? "text-slate-300" : "text-ink-muted"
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
