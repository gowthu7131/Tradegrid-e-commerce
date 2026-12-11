import { ArrowDownUp, Search, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store";
import { useGetProductsQuery } from "../store/api/catalogApi";
import { resetCatalogFilters, updateCatalogFilters } from "../store/slices/uiSlice";
import { BentoHero } from "../components/storefront/BentoHero";
import { FilterRail } from "../components/storefront/FilterRail";
import { ProductCard } from "../components/storefront/ProductCard";

export function StorefrontPage() {
  const dispatch = useAppDispatch();
  const filters = useAppSelector((s) => s.ui.catalogFilters);

  const { data: featuredResp } = useGetProductsQuery({ sort: "newest", verified_only: true });
  const { data: catalogResp, isLoading, isFetching } = useGetProductsQuery({
    category: filters.category || undefined,
    vendor: filters.vendor || undefined,
    search: filters.search || undefined,
    min_price: filters.minPrice || undefined,
    max_price: filters.maxPrice || undefined,
    verified_only: filters.verifiedOnly,
    in_stock: filters.inStock || undefined,
    sort: filters.sort,
  });

  const products = catalogResp?.results ?? [];
  const featuredProducts = featuredResp?.results ?? products;

  return (
    <main className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6 lg:px-8">
      <BentoHero featuredProducts={featuredProducts} />

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <FilterRail />
        </div>

        <div className="space-y-4 lg:col-span-9">
          {/* Toolbar */}
          <div className="bento-card flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2 rounded-xl border border-hairline bg-canvas px-3 py-2 focus-within:border-royal focus-within:bg-surface">
              <Search className="h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => dispatch(updateCatalogFilters({ search: e.target.value }))}
                placeholder="Filter visible grid by title, SKU, or supplier..."
                className="w-full bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => dispatch(updateCatalogFilters({ search: "" }))}
                  className="text-ink-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <span className="font-data text-[11px] font-semibold tabular-nums text-ink-muted">
                {isFetching ? "SYNCING..." : `${catalogResp?.count ?? 0} PRODUCTS`}
              </span>
              <div className="flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 py-2">
                <ArrowDownUp className="h-3.5 w-3.5 text-royal" />
                <select
                  value={filters.sort}
                  onChange={(e) =>
                    dispatch(
                      updateCatalogFilters({
                        sort: e.target.value as "newest" | "price_asc" | "price_desc",
                      })
                    )
                  }
                  className="bg-transparent font-data text-xs font-medium text-ink focus:outline-none"
                >
                  <option value="newest">Newest Drops</option>
                  <option value="price_asc">Price: Low → High</option>
                  <option value="price_desc">Price: High → Low</option>
                </select>
              </div>
            </div>
          </div>

          {/* Product Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="bento-card h-80 animate-pulse bg-surface p-4" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bento-card flex flex-col items-center justify-center px-6 py-16 text-center">
              <p className="text-sm font-bold text-ink">No matching products in catalog</p>
              <p className="mt-1 font-data text-xs text-ink-muted">
                Adjust category, price bounds, or vendor filters to view available SKUs.
              </p>
              <button
                type="button"
                onClick={() => dispatch(resetCatalogFilters())}
                className="btn-royal mt-4 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
