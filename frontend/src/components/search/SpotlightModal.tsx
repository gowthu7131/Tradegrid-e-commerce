import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Barcode,
  Building2,
  FolderTree,
  Package,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../store";
import { useSpotlightSearchQuery } from "../../store/api/catalogApi";
import { setSpotlightOpen, updateCatalogFilters } from "../../store/slices/uiSlice";
import { formatINR } from "../../utils/format";

type SpotlightEntry =
  | { kind: "product"; id: string; slug: string; title: string; subtitle: string; badge: string }
  | { kind: "sku"; id: string; slug: string; sku: string; title: string; subtitle: string; badge: string }
  | { kind: "category"; id: string; slug: string; title: string; subtitle: string; badge: string }
  | { kind: "vendor"; id: string; slug: string; title: string; subtitle: string; badge: string };

export function SpotlightModal() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const isOpen = useAppSelector((s) => s.ui.isSpotlightOpen);

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        dispatch(setSpotlightOpen(!isOpen));
      } else if (event.key === "Escape" && isOpen) {
        dispatch(setSpotlightOpen(false));
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [dispatch, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
      setActiveIndex(0);
    } else {
      setQuery("");
      setDebouncedQuery("");
    }
  }, [isOpen]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 180);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, isFetching } = useSpotlightSearchQuery(debouncedQuery, {
    skip: !isOpen,
  });

  const flatEntries = useMemo<SpotlightEntry[]>(() => {
    if (!data) return [];
    const items: SpotlightEntry[] = [];
    for (const p of data.products) {
      items.push({
        kind: "product",
        id: p.id,
        slug: p.slug,
        title: p.title,
        subtitle: `${p.vendor_name} · ${p.category_name}`,
        badge: p.starting_price ? formatINR(p.starting_price) : "CATALOG",
      });
    }
    for (const s of data.skus) {
      items.push({
        kind: "sku",
        id: s.id,
        slug: s.product_slug,
        sku: s.sku,
        title: s.sku,
        subtitle: `${s.product_title} · Stock ${s.stock_quantity}`,
        badge: `BULK ${formatINR(s.bulk_price)}`,
      });
    }
    for (const c of data.categories) {
      items.push({
        kind: "category",
        id: c.id,
        slug: c.slug,
        title: c.name,
        subtitle: c.parent_name ? `Category under ${c.parent_name}` : "Root Category",
        badge: "CATEGORY",
      });
    }
    for (const v of data.vendors) {
      items.push({
        kind: "vendor",
        id: v.id,
        slug: v.slug,
        title: v.store_name,
        subtitle: `GSTIN ${v.gstin}${v.city ? ` · ${v.city}` : ""}`,
        badge: `★ ${v.rating}`,
      });
    }
    return items;
  }, [data]);

  useEffect(() => {
    setActiveIndex(0);
  }, [flatEntries.length]);

  const executeSelection = (entry: SpotlightEntry) => {
    dispatch(setSpotlightOpen(false));
    if (entry.kind === "product") {
      navigate(`/products/${entry.slug}`);
    } else if (entry.kind === "sku") {
      navigate(`/products/${entry.slug}?sku=${encodeURIComponent(entry.sku)}`);
    } else if (entry.kind === "category") {
      dispatch(updateCatalogFilters({ category: entry.slug, vendor: "" }));
      navigate("/");
    } else {
      dispatch(updateCatalogFilters({ vendor: entry.slug, category: "" }));
      navigate("/");
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatEntries.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatEntries.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatEntries.length) % flatEntries.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = flatEntries[activeIndex];
      if (target) executeSelection(target);
    }
  };

  const renderIcon = (kind: SpotlightEntry["kind"]) => {
    switch (kind) {
      case "product":
        return <Package className="h-4 w-4 text-ink-muted" />;
      case "sku":
        return <Barcode className="h-4 w-4 text-signal" />;
      case "category":
        return <FolderTree className="h-4 w-4 text-ink-muted" />;
      case "vendor":
        return <Building2 className="h-4 w-4 text-verified" />;
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-16 backdrop-blur-sm sm:pt-24"
          onClick={() => dispatch(setSpotlightOpen(false))}
        >
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-hairline bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input */}
            <div className="flex items-center gap-3 border-b border-hairline px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-signal" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Jump to SKU (e.g. APX-CEM-06), product, category, or GSTIN..."
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
              />
              {isFetching && (
                <span className="font-data text-[10px] uppercase tracking-wider text-ink-muted">
                  Sync...
                </span>
              )}
              <button
                type="button"
                onClick={() => dispatch(setSpotlightOpen(false))}
                className="rounded-md border border-hairline p-1 text-ink-muted hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Grouped Results */}
            <div className="max-h-[420px] overflow-y-auto p-2">
              {flatEntries.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-medium text-ink">
                    {isFetching ? "Scanning TradeGrid index..." : "No matching SKUs or suppliers"}
                  </p>
                  <p className="mt-1 font-data text-xs text-ink-muted">
                    Try searching "APX", "ESP32", "Carbide", or a GSTIN prefix.
                  </p>
                </div>
              ) : (
                (["product", "sku", "category", "vendor"] as const).map((groupKind) => {
                  const groupItems = flatEntries.filter((item) => item.kind === groupKind);
                  if (groupItems.length === 0) return null;
                  const groupLabel = {
                    product: "Products",
                    sku: "Direct SKUs",
                    category: "Categories",
                    vendor: "Verified B2B Suppliers",
                  }[groupKind];

                  return (
                    <div key={groupKind} className="mb-2 last:mb-0">
                      <div className="px-3 py-1.5 font-data text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                        {groupLabel}
                      </div>
                      {groupItems.map((entry) => {
                        const globalIdx = flatEntries.indexOf(entry);
                        const isSelected = globalIdx === activeIndex;
                        return (
                          <button
                            key={`${entry.kind}-${entry.id}`}
                            type="button"
                            onMouseEnter={() => setActiveIndex(globalIdx)}
                            onClick={() => executeSelection(entry)}
                            className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors ${
                              isSelected ? "bg-canvas" : "hover:bg-canvas/60"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-hairline bg-surface">
                                {renderIcon(entry.kind)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`truncate text-sm font-semibold text-ink ${
                                      entry.kind === "sku" ? "font-data" : ""
                                    }`}
                                  >
                                    {entry.title}
                                  </span>
                                  {entry.kind === "vendor" && (
                                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-verified" />
                                  )}
                                </div>
                                <p className="truncate font-data text-[11px] text-ink-muted">
                                  {entry.subtitle}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span className="rounded border border-hairline bg-surface px-2 py-0.5 font-data text-[11px] font-medium text-ink">
                                {entry.badge}
                              </span>
                              {isSelected && <ArrowRight className="h-3.5 w-3.5 text-signal" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="flex items-center justify-between border-t border-hairline bg-canvas px-4 py-2 font-data text-[11px] text-ink-muted">
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Open</span>
                <span>Esc Close</span>
              </div>
              <span>TRADEGRID SPOTLIGHT</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
