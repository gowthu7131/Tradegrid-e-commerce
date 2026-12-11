import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../store";
import { useGetCategoriesQuery } from "../../store/api/catalogApi";
import { resetCatalogFilters, updateCatalogFilters } from "../../store/slices/uiSlice";

export function FilterRail() {
  const dispatch = useAppDispatch();
  const filters = useAppSelector((s) => s.ui.catalogFilters);
  const { data: categories = [] } = useGetCategoriesQuery();

  const hasActiveFilters =
    Boolean(filters.category) ||
    Boolean(filters.vendor) ||
    Boolean(filters.search) ||
    Boolean(filters.minPrice) ||
    Boolean(filters.maxPrice) ||
    !filters.verifiedOnly ||
    filters.inStock;

  return (
    <aside className="bento-card h-fit space-y-5 p-4 lg:sticky lg:top-20">
      <div className="flex items-center justify-between border-b border-hairline pb-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-royal" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink">Filter Grid</h2>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => dispatch(resetCatalogFilters())}
            className="inline-flex items-center gap-1 font-data text-[10px] font-semibold text-royal hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      {/* Category Tree */}
      <div>
        <p className="mb-2 font-data text-[10px] font-bold uppercase tracking-wider text-ink-muted">
          Category Tree
        </p>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => dispatch(updateCatalogFilters({ category: "" }))}
            className={`w-full rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
              filters.category === ""
                ? "bg-obsidian text-white shadow-sm"
                : "text-ink-muted hover:bg-canvas hover:text-ink"
            }`}
          >
            All Categories
          </button>
          {categories.map((root) => (
            <div key={root.id} className="space-y-0.5">
              <button
                type="button"
                onClick={() => dispatch(updateCatalogFilters({ category: root.slug }))}
                className={`w-full rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                  filters.category === root.slug
                    ? "bg-obsidian text-white shadow-sm"
                    : "text-ink hover:bg-canvas"
                }`}
              >
                {root.name}
              </button>
              {root.children.map((child) => (
                <button
                  key={child.id}
                  type="button"
                  onClick={() => dispatch(updateCatalogFilters({ category: child.slug }))}
                  className={`w-full rounded-xl py-1 pl-5 pr-2.5 text-left text-xs transition-colors ${
                    filters.category === child.slug
                      ? "bg-royal-soft font-semibold text-royal"
                      : "text-ink-muted hover:bg-canvas hover:text-ink"
                  }`}
                >
                  └ {child.name}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Price Range */}
      <div>
        <p className="mb-2 font-data text-[10px] font-bold uppercase tracking-wider text-ink-muted">
          Retail Price Range (INR)
        </p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Min ₹"
            value={filters.minPrice}
            onChange={(e) => dispatch(updateCatalogFilters({ minPrice: e.target.value }))}
            className="w-full rounded-xl border border-hairline bg-canvas px-2.5 py-1.5 font-data text-xs tabular-nums text-ink focus:border-royal focus:bg-surface focus:outline-none"
          />
          <input
            type="number"
            min="0"
            placeholder="Max ₹"
            value={filters.maxPrice}
            onChange={(e) => dispatch(updateCatalogFilters({ maxPrice: e.target.value }))}
            className="w-full rounded-xl border border-hairline bg-canvas px-2.5 py-1.5 font-data text-xs tabular-nums text-ink focus:border-royal focus:bg-surface focus:outline-none"
          />
        </div>
      </div>

      {/* Toggles */}
      <div className="space-y-2.5 border-t border-hairline pt-3">
        <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-ink">
          <span>Verified Vendors Only</span>
          <input
            type="checkbox"
            checked={filters.verifiedOnly}
            onChange={(e) => dispatch(updateCatalogFilters({ verifiedOnly: e.target.checked }))}
            className="h-4 w-4 accent-verified"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-ink">
          <span>In-Stock SKUs Only</span>
          <input
            type="checkbox"
            checked={filters.inStock}
            onChange={(e) => dispatch(updateCatalogFilters({ inStock: e.target.checked }))}
            className="h-4 w-4 accent-royal"
          />
        </label>
      </div>
    </aside>
  );
}
