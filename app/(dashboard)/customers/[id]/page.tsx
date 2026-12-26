"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Customer360Page } from "@/components/customers/Customer360Page";
import { Customer360Skeleton } from "@/components/customers/Customer360Skeleton";
import { CustomerEditModal } from "@/components/customers/CustomerEditModal";
import { fetchCanonicalCustomerById, deactivateCustomer } from "@/lib/api/customersApi";
import type { CanonicalCustomer } from "@/types/customers";
import { toast } from "react-toastify";

export default function CustomerDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : "";
  const editOpen = searchParams?.get("edit") === "1";

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deactivateConfirmOpen, setDeactivateConfirmOpen] = useState(false);
  const [canonical, setCanonical] = useState<CanonicalCustomer | null>(null);

  useEffect(() => {
    setEditModalOpen(!!editOpen);
  }, [editOpen]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    fetchCanonicalCustomerById(id)
      .then((c) => { if (active) setCanonical(c); })
      .catch(() => {});
    return () => { active = false; };
  }, [id]);

  if (!id) return <Customer360Skeleton />;

  const handleDeactivate = async () => {
    if (!canonical) return;
    try {
      await deactivateCustomer(canonical.id);
      toast.success("Customer deactivated successfully");
      setDeactivateConfirmOpen(false);
      setCanonical((prev) => (prev ? { ...prev, isActive: false, lifecycleState: "INACTIVE" } : prev));
    } catch (err: any) {
      toast.error(err?.message || "Failed to deactivate customer");
    }
  };

  return (
    <>
      <Customer360Page
        customerId={id}
        onRequestEdit={() => setEditModalOpen(true)}
        onRequestDeactivate={() => setDeactivateConfirmOpen(true)}
        canonicalCustomer={canonical}
      />
      <CustomerEditModal
        isOpen={editModalOpen}
        customer={canonical}
        onClose={() => setEditModalOpen(false)}
        onSaved={(updated) => { setCanonical(updated); }}
      />
      {deactivateConfirmOpen && canonical && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
            <h3 className="text-base font-bold text-[var(--color-text)]">Deactivate Customer</h3>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Deactivate &ldquo;{canonical.name}&rdquo;? Deactivation is blocked if open quotes, invoices, or unpaid balances exist.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeactivateConfirmOpen(false)} className="h-9 px-4 rounded-lg border border-[var(--color-border)] text-sm">
                Cancel
              </button>
              <button type="button" onClick={handleDeactivate} className="h-9 px-4 rounded-lg bg-rose-600 text-white text-sm font-semibold">
                Deactivate
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
