"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  ShieldCheck,
  Wallet,
  History,
  Link2,
  Plus,
  Trash2,
  RefreshCw,
  Save,
  Loader2,
} from "lucide-react";
import {
  Campaign,
  MarketingAuditEntry,
  MarketingContextData,
  MarketingIntegrationStatusItem,
  MarketingSettingsData,
  MarketingSpendEntry,
  createMarketingSpend,
  deleteMarketingSpend,
  getMarketingAudit,
  getMarketingIntegrationsStatus,
  getMarketingSettings,
  getMarketingSpend,
  updateMarketingSettings,
} from "@/lib/api/marketingApi";
import { PermissionGuard } from "@/components/auth/PermissionGuard";

interface MarketingFoundationPanelProps {
  campaigns: Campaign[];
  contextData: MarketingContextData | null;
  onSettingsUpdated?: (settings: MarketingSettingsData) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}

export const MarketingFoundationPanel: React.FC<MarketingFoundationPanelProps> = ({
  campaigns,
  contextData,
  onSettingsUpdated,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [integrations, setIntegrations] = useState<MarketingIntegrationStatusItem[]>([]);
  const [settings, setSettings] = useState<MarketingSettingsData>({
    currency: "INR",
    maxCampaignBudget: null,
    maxDailyBudget: null,
  });
  const [maxCampaignInput, setMaxCampaignInput] = useState("");
  const [maxDailyInput, setMaxDailyInput] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  const [spendEntries, setSpendEntries] = useState<MarketingSpendEntry[]>([]);
  const [totalsByCurrency, setTotalsByCurrency] = useState<Record<string, number>>({});
  const [spendAmount, setSpendAmount] = useState("");
  const [spendChannel, setSpendChannel] = useState("Meta Ads");
  const [spendCampaignId, setSpendCampaignId] = useState("");
  const [spendDate, setSpendDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingSpend, setSavingSpend] = useState(false);

  const [auditEntries, setAuditEntries] = useState<MarketingAuditEntry[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [intRes, setRes, spendRes, auditRes] = await Promise.allSettled([
        getMarketingIntegrationsStatus(),
        getMarketingSettings(),
        getMarketingSpend(),
        getMarketingAudit(15),
      ]);

      if (intRes.status === "fulfilled") {
        setIntegrations(intRes.value);
      }
      if (setRes.status === "fulfilled") {
        setSettings(setRes.value);
        setMaxCampaignInput(
          setRes.value.maxCampaignBudget !== null && setRes.value.maxCampaignBudget !== undefined
            ? String(setRes.value.maxCampaignBudget)
            : ""
        );
        setMaxDailyInput(
          setRes.value.maxDailyBudget !== null && setRes.value.maxDailyBudget !== undefined
            ? String(setRes.value.maxDailyBudget)
            : ""
        );
      }
      if (spendRes.status === "fulfilled") {
        setSpendEntries(spendRes.value.data);
        setTotalsByCurrency(spendRes.value.summary?.totalsByCurrency || {});
      }
      if (auditRes.status === "fulfilled") {
        setAuditEntries(auditRes.value);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxCampaign = maxCampaignInput.trim() === "" ? null : Number(maxCampaignInput);
    const maxDaily = maxDailyInput.trim() === "" ? null : Number(maxDailyInput);
    if ((maxCampaign !== null && (!Number.isFinite(maxCampaign) || maxCampaign <= 0)) ||
        (maxDaily !== null && (!Number.isFinite(maxDaily) || maxDaily <= 0))) {
      onNotify("error", "Budget limits must be positive numbers or left blank.");
      return;
    }
    setSavingSettings(true);
    try {
      const updated = await updateMarketingSettings({
        currency: settings.currency || "INR",
        maxCampaignBudget: maxCampaign,
        maxDailyBudget: maxDaily,
      });
      setSettings(updated);
      onSettingsUpdated?.(updated);
      onNotify("success", "Marketing budget guardrails saved.");
      const latestAudit = await getMarketingAudit(15).catch(() => null);
      if (latestAudit) setAuditEntries(latestAudit);
    } catch (err: any) {
      onNotify("error", err?.response?.data?.message || err?.message || "Failed to update settings");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddSpend = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(spendAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify("error", "Spend amount must be greater than 0.");
      return;
    }
    setSavingSpend(true);
    try {
      const idemKey = `spend-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await createMarketingSpend(
        {
          date: spendDate,
          amount,
          currency: settings.currency || "INR",
          channel: spendChannel.trim() || undefined,
          campaignId: spendCampaignId || undefined,
        },
        idemKey
      );
      setSpendAmount("");
      onNotify("success", "Manual spend recorded.");
      await loadAll();
    } catch (err: any) {
      onNotify("error", err?.response?.data?.message || err?.message || "Failed to record spend");
    } finally {
      setSavingSpend(false);
    }
  };

  const handleDeleteSpend = async (id: string) => {
    try {
      await deleteMarketingSpend(id);
      setSpendEntries((prev) => prev.filter((item) => item.id !== id));
      onNotify("success", "Manual spend entry deleted.");
      const latestAudit = await getMarketingAudit(15).catch(() => null);
      if (latestAudit) setAuditEntries(latestAudit);
    } catch (err: any) {
      onNotify("error", err?.response?.data?.message || err?.message || "Failed to delete spend");
    }
  };

  const metaIntegration =
    integrations.find((item) => item.provider === "META_ADS") ||
    contextData?.integrations?.find((item) => item.provider === "META_ADS") ||
    contextData?.platforms?.find((item) => item.provider === "META_ADS");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Marketing Guardrails, Spend & Audit</h2>
          <p className="text-xs text-gray-500">
            Manage server-enforced budget caps, record manual spend, and review audit history.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Meta Ads Connection & Budget Guardrails */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Link2 size={18} className="text-purple-600" />
              <h3 className="text-sm font-bold text-gray-900">Connected Ad Platforms</h3>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                metaIntegration?.state === "CONNECTED"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}
            >
              {metaIntegration?.state || "NOT_CONNECTED"}
            </span>
          </div>
          <div className="text-xs text-gray-600 space-y-1">
            <p>
              <span className="font-semibold text-gray-800">Meta Ads:</span>{" "}
              {metaIntegration?.adAccountName
                ? `${metaIntegration.adAccountName} (${metaIntegration.selectedAdAccountId || "Active"})`
                : metaIntegration?.state === "CONNECTED"
                ? "Connected"
                : "Connect Meta Ads in the Meta Ads tab to sync ad spend and campaigns."}
            </p>
            {metaIntegration?.errorMessage && (
              <p className="text-red-600">{metaIntegration.errorMessage}</p>
            )}
          </div>
        </div>

        <PermissionGuard permission="marketing.manage">
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-purple-600" />
              <h3 className="text-sm font-bold text-gray-900">
                Server Budget Guardrails ({settings.currency || "INR"})
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Max Campaign Budget
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={maxCampaignInput}
                  onChange={(e) => setMaxCampaignInput(e.target.value)}
                  placeholder="No limit"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">
                  Max Daily Budget
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={maxDailyInput}
                  onChange={(e) => setMaxDailyInput(e.target.value)}
                  placeholder="No limit"
                  className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 text-white text-xs font-semibold rounded-xl hover:bg-purple-700 disabled:opacity-50"
            >
              {savingSettings ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save Guardrails
            </button>
          </form>
        </PermissionGuard>
      </div>

      {/* Manual Marketing Spend */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wallet size={18} className="text-purple-600" />
            <h3 className="text-sm font-bold text-gray-900">Marketing Spend Ledger</h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {Object.entries(totalsByCurrency).map(([curr, total]) => (
              <span
                key={curr}
                className="px-3 py-1 rounded-full bg-purple-50 text-purple-700 text-xs font-bold border border-purple-200"
              >
                {curr} {Number(total).toLocaleString("en-IN")}
              </span>
            ))}
          </div>
        </div>

        <PermissionGuard permission="campaigns.update">
          <form onSubmit={handleAddSpend} className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-1">
            <input
              type="date"
              value={spendDate}
              onChange={(e) => setSpendDate(e.target.value)}
              required
              className="px-3 py-2 text-xs border border-gray-200 rounded-xl"
            />
            <input
              type="number"
              min="1"
              step="any"
              value={spendAmount}
              onChange={(e) => setSpendAmount(e.target.value)}
              placeholder={`Amount (${settings.currency || "INR"})`}
              required
              className="px-3 py-2 text-xs border border-gray-200 rounded-xl"
            />
            <input
              type="text"
              value={spendChannel}
              onChange={(e) => setSpendChannel(e.target.value)}
              placeholder="Channel (e.g. Meta Ads)"
              className="px-3 py-2 text-xs border border-gray-200 rounded-xl"
            />
            <select
              value={spendCampaignId}
              onChange={(e) => setSpendCampaignId(e.target.value)}
              className="px-3 py-2 text-xs border border-gray-200 rounded-xl bg-white"
            >
              <option value="">Unlinked / Channel Spend</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={savingSpend}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingSpend ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              Add Spend
            </button>
          </form>
        </PermissionGuard>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-gray-500">
                <th className="py-2 pr-3 font-semibold">Date</th>
                <th className="py-2 pr-3 font-semibold">Channel</th>
                <th className="py-2 pr-3 font-semibold">Campaign</th>
                <th className="py-2 pr-3 font-semibold">Source</th>
                <th className="py-2 pr-3 font-semibold text-right">Amount</th>
                <th className="py-2 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {spendEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-gray-400">
                    No spend entries recorded yet.
                  </td>
                </tr>
              ) : (
                spendEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50/70">
                    <td className="py-2.5 pr-3 text-gray-700">
                      {entry.date ? String(entry.date).slice(0, 10) : "—"}
                    </td>
                    <td className="py-2.5 pr-3 text-gray-700">{entry.channel || "—"}</td>
                    <td className="py-2.5 pr-3 text-gray-600">{entry.campaignName || "—"}</td>
                    <td className="py-2.5 pr-3 text-gray-500">{entry.sourceSystem || "MANUAL"}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-gray-900">
                      {entry.currency || "INR"} {Number(entry.amount).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 text-right">
                      {(!entry.sourceSystem || entry.sourceSystem === "MANUAL") && (
                        <PermissionGuard permission="campaigns.delete">
                          <button
                            type="button"
                            onClick={() => handleDeleteSpend(entry.id)}
                            className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg"
                            title="Delete manual spend"
                          >
                            <Trash2 size={14} />
                          </button>
                        </PermissionGuard>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Marketing Audit Trail */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <History size={18} className="text-purple-600" />
          <h3 className="text-sm font-bold text-gray-900">Recent Marketing Audit Trail</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-gray-500">
                <th className="py-2 pr-3 font-semibold">Timestamp</th>
                <th className="py-2 pr-3 font-semibold">Action</th>
                <th className="py-2 pr-3 font-semibold">Entity</th>
                <th className="py-2 font-semibold">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {auditEntries.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-gray-400">
                    No marketing audit entries recorded yet.
                  </td>
                </tr>
              ) : (
                auditEntries.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 pr-3 text-gray-500">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-semibold text-gray-800">{item.action}</td>
                    <td className="py-2 pr-3 text-gray-600">{item.entityId || item.entityType || "—"}</td>
                    <td className="py-2 text-gray-600">{item.actorName || item.actorEmail || "System"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

