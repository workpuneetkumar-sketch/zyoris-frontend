"use client";

import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { MapPin, Plus, RefreshCw, Warehouse as WarehouseIcon } from "lucide-react";
import {
  createWarehouse,
  fetchStockOverview,
  fetchWarehouses,
  updateWarehouse,
} from "@/lib/api/inventoryApi";
import { InventorySubNav } from "@/components/inventory/InventorySubNav";
import { ErpErrorBanner, ErpStatusBadge } from "@/components/procurement/ProcurementShared";
import { Modal } from "@/components/ui/Modal";
import type { LocationType, StockBalance, Warehouse } from "@/types/inventory";

export default function WarehousesPage() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("");
  const [warehouseStock, setWarehouseStock] = useState<StockBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<(Error & { status?: number; endpointNotMounted?: boolean }) | null>(null);

  // Create Warehouse Modal
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [managerName, setManagerName] = useState("");
  const [savingWh, setSavingWh] = useState(false);

  // Add Bin / Location Modal
  const [binModalOpen, setBinModalOpen] = useState(false);
  const [binWhId, setBinWhId] = useState("");
  const [binCode, setBinCode] = useState("");
  const [binName, setBinName] = useState("");
  const [binZone, setBinZone] = useState("");
  const [binType, setBinType] = useState<LocationType>("STORAGE");
  const [savingBin, setSavingBin] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchWarehouses();
      setWarehouses(list);
      setSelectedWarehouseId((prev) =>
        prev && list.some((w) => w.id === prev) ? prev : list[0]?.id || ""
      );
    } catch (err: any) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selectedWarehouseId) {
      setWarehouseStock([]);
      return;
    }
    fetchStockOverview({ warehouseId: selectedWarehouseId })
      .then((res) => setWarehouseStock(res.balances))
      .catch(() => setWarehouseStock([]));
  }, [selectedWarehouseId]);

  const handleCreateWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      toast.error("Warehouse code and name are required.");
      return;
    }
    setSavingWh(true);
    try {
      await createWarehouse({
        code: code.trim(),
        name: name.trim(),
        address: address.trim() || undefined,
        managerName: managerName.trim() || undefined,
        status: "ACTIVE",
        locations: [
          { code: "MAIN-01", name: "Primary Storage", type: "STORAGE", status: "ACTIVE" },
        ],
      });
      toast.success(`Warehouse ${name.trim()} created.`);
      setWhModalOpen(false);
      setCode("");
      setName("");
      setAddress("");
      setManagerName("");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create warehouse.");
    } finally {
      setSavingWh(false);
    }
  };

  const handleAddBin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!binWhId || !binCode.trim() || !binName.trim()) {
      toast.error("Bin code and name are required.");
      return;
    }
    setSavingBin(true);
    try {
      await updateWarehouse(binWhId, {
        addLocation: {
          code: binCode.trim(),
          name: binName.trim(),
          zone: binZone.trim() || undefined,
          type: binType,
          status: "ACTIVE",
        },
      });
      toast.success(`Added location ${binCode.trim()}.`);
      setBinModalOpen(false);
      setBinCode("");
      setBinName("");
      setBinZone("");
      await load();
    } catch (err: any) {
      toast.error(err?.message || "Failed to add bin/location.");
    } finally {
      setSavingBin(false);
    }
  };

  const selectedWh = warehouses.find((w) => w.id === selectedWarehouseId);

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            Warehouses &amp; Locations / Bins
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Manage canonical warehouses, storage/quarantine bins, and view products stored at each facility.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setWhModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            <Plus size={14} />
            Add Warehouse
          </button>
        </div>
      </div>

      <InventorySubNav />

      {error && (
        <ErpErrorBanner error={error} endpoint="/api/inventory/warehouses" onRetry={load} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Warehouse List */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 text-xs font-bold text-gray-700">
            Warehouses ({warehouses.length})
          </div>
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-400">Loading warehouses…</div>
          ) : warehouses.length === 0 ? (
            <div className="p-10 text-center">
              <WarehouseIcon size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-sm font-semibold text-gray-700">No warehouses configured</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {warehouses.map((w) => {
                const active = w.id === selectedWarehouseId;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWarehouseId(w.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? "bg-blue-50/70 border-l-4 border-l-blue-600" : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-900">
                        {w.code} — {w.name}
                      </span>
                      <ErpStatusBadge status={w.status} />
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1">{w.address || "No address"}</p>
                    <p className="text-[10px] text-gray-400 mt-1">
                      {w.locations?.length || 0} location(s)/bin(s)
                      {w.managerName ? ` · Manager: ${w.managerName}` : ""}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Bins & Stored Products */}
        <div className="lg:col-span-7 space-y-6">
          {selectedWh ? (
            <>
              <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">
                      {selectedWh.code} — {selectedWh.name} Bins
                    </h2>
                    <p className="text-xs text-gray-500">{selectedWh.address || "Main facility"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBinWhId(selectedWh.id);
                      setBinModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                  >
                    <Plus size={13} /> Add Bin / Location
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(selectedWh.locations || []).map((loc) => (
                    <div
                      key={loc.id}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MapPin size={14} className="text-blue-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 truncate">
                            {loc.code} · {loc.name}
                          </p>
                          <p className="text-[10px] text-gray-500">
                            {loc.type}
                            {loc.zone ? ` · Zone ${loc.zone}` : ""}
                          </p>
                        </div>
                      </div>
                      <ErpStatusBadge status={loc.status} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-gray-200 bg-gray-50">
                  <h3 className="text-sm font-bold text-gray-900">
                    Products Stored in {selectedWh.name}
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase">
                        <th className="px-4 py-2.5">SKU / Product</th>
                        <th className="px-4 py-2.5">Bin</th>
                        <th className="px-4 py-2.5">On-Hand</th>
                        <th className="px-4 py-2.5">Available</th>
                        <th className="px-4 py-2.5">Quarantined</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {warehouseStock.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                            No stock currently held in this warehouse.
                          </td>
                        </tr>
                      ) : (
                        warehouseStock.map((s, idx) => (
                          <tr key={s.id || idx}>
                            <td className="px-4 py-2.5 font-semibold text-gray-900">
                              {s.sku} — {s.productName}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-gray-600">
                              {s.locationCode || "—"}
                            </td>
                            <td className="px-4 py-2.5 font-bold">{s.onHand}</td>
                            <td className="px-4 py-2.5 font-bold text-emerald-700">{s.available}</td>
                            <td className="px-4 py-2.5 text-amber-700">{s.quarantined}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center text-xs text-gray-400">
              Select a warehouse to manage its bins and view stored products.
            </div>
          )}
        </div>
      </div>

      {/* Add Warehouse Modal */}
      <Modal
        isOpen={whModalOpen}
        onClose={() => !savingWh && setWhModalOpen(false)}
        title="Add Canonical Warehouse"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setWhModalOpen(false)}
              disabled={savingWh}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-wh-form"
              disabled={savingWh}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
            >
              {savingWh ? "Saving…" : "Create Warehouse"}
            </button>
          </>
        }
      >
        <form id="add-wh-form" onSubmit={handleCreateWarehouse} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Warehouse Code *</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. WH-BLR-01"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Warehouse Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Bengaluru Central Hub"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Manager</label>
            <input
              type="text"
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Address</label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
        </form>
      </Modal>

      {/* Add Bin Modal */}
      <Modal
        isOpen={binModalOpen}
        onClose={() => !savingBin && setBinModalOpen(false)}
        title="Add Location / Bin"
        className="bg-white max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBinModalOpen(false)}
              disabled={savingBin}
              className="px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-bin-form"
              disabled={savingBin}
              className="px-4 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
            >
              {savingBin ? "Adding…" : "Add Bin"}
            </button>
          </>
        }
      >
        <form id="add-bin-form" onSubmit={handleAddBin} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Bin Code *</label>
            <input
              type="text"
              required
              value={binCode}
              onChange={(e) => setBinCode(e.target.value)}
              placeholder="e.g. A1-RACK-04"
              className="w-full px-3 py-2 rounded-xl border border-gray-200 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Location Name *</label>
            <input
              type="text"
              required
              value={binName}
              onChange={(e) => setBinName(e.target.value)}
              placeholder="e.g. Electronics Rack 4"
              className="w-full px-3 py-2 rounded-xl border border-gray-200"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Zone</label>
              <input
                type="text"
                value={binZone}
                onChange={(e) => setBinZone(e.target.value)}
                placeholder="e.g. Zone A"
                className="w-full px-3 py-2 rounded-xl border border-gray-200"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Type</label>
              <select
                value={binType}
                onChange={(e) => setBinType(e.target.value as LocationType)}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white"
              >
                <option value="STORAGE">STORAGE</option>
                <option value="RECEIVING">RECEIVING</option>
                <option value="QUARANTINE">QUARANTINE</option>
                <option value="DAMAGED">DAMAGED</option>
                <option value="DISPATCH">DISPATCH</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
