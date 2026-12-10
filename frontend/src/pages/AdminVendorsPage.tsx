import { CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store";
import {
  useGetAdminVendorsQuery,
  useVerifyAdminVendorMutation,
} from "../store/api/adminApi";
import { openAuthModal, pushToast } from "../store/slices/uiSlice";
import { extractApiError } from "../utils/format";

export function AdminVendorsPage() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const isAdmin = user?.role === "ADMIN";

  const { data: vendorsResp, isLoading } = useGetAdminVendorsQuery(undefined, {
    skip: !isAdmin,
  });
  const [verifyVendor, { isLoading: isMutating }] = useVerifyAdminVendorMutation();

  if (!user || !isAdmin) {
    return (
      <main className="mx-auto max-w-[880px] px-4 py-12 sm:px-6">
        <div className="bento-card p-8 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-signal" />
          <h1 className="mt-3 text-xl font-bold text-ink">Admin KYC Verification Console</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Sign in with an Administrator account (or click <strong>DEMO: ADMIN</strong> in the top
            bar) to approve or revoke vendor GSTIN verification.
          </p>
          <button
            type="button"
            onClick={() => dispatch(openAuthModal("login"))}
            className="mt-5 rounded-xl bg-ink px-5 py-2.5 text-xs font-semibold text-white hover:bg-signal"
          >
            Sign In as Admin
          </button>
        </div>
      </main>
    );
  }

  const vendors = vendorsResp?.results ?? [];

  const handleToggleVerify = async (vendorId: string, storeName: string, nextState: boolean) => {
    try {
      await verifyVendor({ vendor_id: vendorId, is_verified: nextState }).unwrap();
      dispatch(
        pushToast({
          title: nextState ? `KYC Approved: ${storeName}` : `KYC Revoked: ${storeName}`,
          description: nextState
            ? "Supplier is now visible on public storefront."
            : "Supplier removed from public storefront.",
          tone: nextState ? "success" : "info",
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          title: "KYC Action Failed",
          description: extractApiError(err),
          tone: "error",
        })
      );
    }
  };

  return (
    <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="font-data text-[11px] font-semibold uppercase tracking-wider text-signal">
            OPERATIONS COMPLIANCE
          </span>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tightest text-ink sm:text-3xl">
            Vendor GSTIN &amp; KYC Verification
          </h1>
        </div>
        <span className="font-data text-xs text-ink-muted">
          {vendors.length} REGISTERED SUPPLIERS
        </span>
      </div>

      <div className="bento-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="border-b border-hairline bg-canvas font-data text-[10px] uppercase text-ink-muted">
              <tr>
                <th className="px-5 py-3">Storefront</th>
                <th className="px-5 py-3">Owner Email</th>
                <th className="px-5 py-3">GSTIN</th>
                <th className="px-5 py-3">Location</th>
                <th className="px-5 py-3">KYC Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center font-data text-ink-muted">
                    Loading registered vendors...
                  </td>
                </tr>
              ) : vendors.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center font-data text-ink-muted">
                    No vendor accounts registered.
                  </td>
                </tr>
              ) : (
                vendors.map((v) => (
                  <tr key={v.id} className="hover:bg-canvas/50">
                    <td className="px-5 py-3.5 font-bold text-ink">{v.store_name}</td>
                    <td className="px-5 py-3.5 font-data text-ink-muted">{v.owner_email}</td>
                    <td className="px-5 py-3.5 font-data font-semibold text-ink">{v.gstin}</td>
                    <td className="px-5 py-3.5 text-ink-muted">
                      {[v.city, v.state].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="px-5 py-3.5">
                      {v.is_verified ? (
                        <span className="inline-flex items-center gap-1 rounded bg-verified-soft px-2 py-0.5 font-data text-[10px] font-bold text-verified">
                          <ShieldCheck className="h-3 w-3" />
                          VERIFIED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-amberalert-soft px-2 py-0.5 font-data text-[10px] font-bold text-amberalert">
                          PENDING KYC
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {v.is_verified ? (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => handleToggleVerify(v.id, v.store_name, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-hairline px-3 py-1.5 font-data text-[11px] font-semibold text-signal hover:border-signal disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Revoke
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => handleToggleVerify(v.id, v.store_name, true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-verified px-3 py-1.5 font-data text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve KYC
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
