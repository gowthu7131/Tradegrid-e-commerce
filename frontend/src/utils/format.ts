const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(value: string | number): string {
  const num = typeof value === "string" ? Number.parseFloat(value) : value;
  if (!Number.isFinite(num)) return "₹0.00";
  return inrFormatter.format(num);
}

export function calcBulkSavingsPercent(retail: string | number, bulk: string | number): number {
  const r = typeof retail === "string" ? Number.parseFloat(retail) : retail;
  const b = typeof bulk === "string" ? Number.parseFloat(bulk) : bulk;
  if (!Number.isFinite(r) || !Number.isFinite(b) || r <= 0 || b >= r) return 0;
  return Math.round(((r - b) / r) * 100);
}

export function extractApiError(error: unknown, fallback = "Request failed. Please try again."): string {
  if (!error || typeof error !== "object") return fallback;
  const errObj = error as { data?: unknown; message?: string };
  if (errObj.data && typeof errObj.data === "object") {
    const data = errObj.data as Record<string, unknown>;
    if (typeof data.detail === "string") return data.detail;
    for (const val of Object.values(data)) {
      if (typeof val === "string") return val;
      if (Array.isArray(val) && typeof val[0] === "string") return val[0];
      if (val && typeof val === "object") {
        const nested = Object.values(val as Record<string, unknown>)[0];
        if (typeof nested === "string") return nested;
        if (Array.isArray(nested) && typeof nested[0] === "string") return nested[0];
      }
    }
  }
  return errObj.message || fallback;
}
