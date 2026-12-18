// components/deals/DealsUI.tsx
"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import {
    useZohoCrmSync,
    ZohoRecordSyncAction,
    ZohoSyncFromToolbarButton,
} from "@/components/zoho/ZohoCrmSyncControls";
import type { ZohoRecordSyncStatus } from "@/lib/api/integrationsApi";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
    Search,
    Plus,
    X,
    AlertCircle,
    MoreHorizontal,
    LayoutGrid,
    Table2,
    TrendingUp,
    CheckCircle2,
    XCircle,
    Flame,
    Sun,
    Circle,
    Skull,
    ShieldCheck,
    ShieldAlert,
    Sliders,
    Pencil,
    Loader2,
    BarChart3,
    Briefcase,
    Copy,
    Check,
    GripVertical,
} from "lucide-react";
import { toast } from "react-toastify";
import { ForecastDashboard } from "./ForecastDashboard";
import { ManagerInspectionWorkspace } from "./ManagerInspectionWorkspace";
import { Deal, DealsFilters, DEFAULT_DEAL_STAGES } from "@/types/deals";
import { OPPORTUNITY_TYPES, OpportunityType } from "@/types/enterpriseDeals";
import { getStageConfig } from "@/lib/dealConfig";
import { CreateDealPayload, deleteDeal } from "@/lib/api/dealsApi";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { useRBAC } from "@/hooks/useRBAC";
import { formatCurrencyWithSnapshot } from "@/utils/currencyFormat";
import {
    Pipeline,
    PipelineStage,
    CreatePipelinePayload,
    UpdatePipelinePayload,
    CreateStagePayload,
    UpdateStagePayload,
} from "@/types/pipelines";
import { PipelineSelector } from "./PipelineSelector";
import { PipelineStageManager, StageHeaderActions } from "./PipelineStageManager";
import { StageTransitionModal } from "./StageTransitionModal";
import { OrgRisksModal } from "./OrgRisksModal";
import { RiskDetectorConfigModal } from "./RiskDetectorConfigModal";

// ── Types ──────────────────────────────────────────────────────────────────

interface DealsUIProps {
    deals: Deal[];
    dealsByStage: Map<string, Deal[]>;
    loading: boolean;
    filters: DealsFilters;
    totalPipeline: number;
    avgDealSize: number;
    winRate: number;
    conversionRate: number;
    isCreateOpen: boolean;
    creating: boolean;
    createError: string | null;
    defaultStage: string;
    onFiltersChange: (filters: DealsFilters) => void;
    onStageChange?: (dealId: string, newStage: string) => void;
    onOpenCreate: (stage?: string) => void;
    onCloseCreate: () => void;
    onCreateDeal: (data: CreateDealPayload) => Promise<boolean>;
    // FE-2 Pipeline & Stage integration props
    pipelines?: Pipeline[];
    selectedPipeline?: Pipeline | null;
    pipelinesLoading?: boolean;
    pipelinesError?: string | null;
    stages?: PipelineStage[];
    onSelectPipeline?: (pipeline: Pipeline) => void;
    onCreatePipeline?: (payload: CreatePipelinePayload) => Promise<boolean>;
    onUpdatePipeline?: (id: string, payload: UpdatePipelinePayload) => Promise<boolean>;
    onDeletePipeline?: (id: string) => Promise<boolean>;
    onCreateStage?: (payload: CreateStagePayload) => Promise<boolean>;
    onUpdateStage?: (stageId: string, payload: UpdateStagePayload) => Promise<boolean>;
    onDeleteStage?: (stageId: string) => Promise<boolean>;
    onReorderStages?: (stageOrders: Array<{ stageId: string; order: number }>) => Promise<boolean>;
    onRetryPipelines?: () => void;
    onRefreshWorkspace?: () => void;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatCurrency(amount: number, currency: string = "INR"): string {
    return formatCurrencyWithSnapshot(amount, currency, true);
}

function formatAmountFull(amount: number, currency: string = "INR"): string {
    return formatCurrencyWithSnapshot(amount, currency, false);
}

// Stage icon – matches the reference screenshot icons per stage
function StageIcon({ stage, size = 16 }: { stage: string; size?: number }) {
    const s = stage.toUpperCase();
    if (s === "NEW")  return <Circle size={size} className="text-blue-500 fill-blue-100" />;
    if (s === "HOT")  return <Flame size={size} className="text-red-500" />;
    if (s === "WARM") return <Sun size={size} className="text-orange-400" />;
    if (s === "WON")  return <CheckCircle2 size={size} className="text-emerald-500" />;
    if (s === "LOST") return <XCircle size={size} className="text-red-400" />;
    if (s === "DEAD") return <Skull size={size} className="text-slate-500" />;
    return <Circle size={size} className="text-gray-400" />;
}

// Two-letter avatar from a name string
function NameAvatar({ name, stage }: { name: string; stage: string }) {
    const cfg = getStageConfig(stage);
    const initials = name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("");
    return (
        <span
            className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-[10px] font-bold shrink-0 ${cfg.badgeBg} ${cfg.badgeText}`}
        >
            {initials}
        </span>
    );
}

// ── Create Deal Modal ──────────────────────────────────────────────────────

interface CreateDealModalProps {
    defaultStage: string;
    stages?: PipelineStage[];
    pipelineId?: string;
    pipelineName?: string;
    creating: boolean;
    createError: string | null;
    onClose: () => void;
    onSave: (data: CreateDealPayload) => Promise<boolean>;
}

function CreateDealModal({
    defaultStage,
    stages,
    pipelineId,
    pipelineName,
    creating,
    createError,
    onClose,
    onSave,
}: CreateDealModalProps) {
    const stageOptions = useMemo(() => {
        if (stages && stages.length > 0) {
            return stages.map((s) => ({
                id: s.id || s.name,
                value: s.name,
                label: s.name,
                probability: s.probability,
            }));
        }
        return [...DEFAULT_DEAL_STAGES].map((s) => ({
            id: s,
            value: s,
            label: getStageConfig(s).label,
            probability: undefined,
        }));
    }, [stages]);

    const initialStage = useMemo(() => {
        if (defaultStage) {
            const found = stageOptions.find(
                (opt) => opt.value.toUpperCase() === defaultStage.toUpperCase() || opt.id === defaultStage
            );
            if (found) return found.value;
        }
        return stageOptions[0]?.value || defaultStage || "NEW";
    }, [defaultStage, stageOptions]);

    const [form, setForm] = useState({
        name: "",
        amount: "",
        stage: initialStage,
        currency: "INR",
        opportunityType: "NEW_BUSINESS",
        region: "",
        legalEntity: "",
        channel: "DIRECT",
        partnerName: "",
        productName: "",
        parentSubscriptionId: "",
    });
    const [errors, setErrors] = useState<{ name?: string; amount?: string }>({});
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        setForm((prev) => {
            if (!prev.stage || !stageOptions.some((opt) => opt.value === prev.stage)) {
                return { ...prev, stage: initialStage };
            }
            return prev;
        });
    }, [initialStage, stageOptions]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
        if (e.target.name === "name" || e.target.name === "amount") {
            setErrors((prev) => ({ ...prev, [e.target.name]: undefined }));
        }
    };

    const handleSubmit = async () => {
        const newErrors: { name?: string; amount?: string } = {};
        if (!form.name.trim())                          newErrors.name   = "Deal name is required";
        if (!form.amount || isNaN(Number(form.amount))) newErrors.amount = "Valid amount is required";
        if (Number(form.amount) < 0)                    newErrors.amount = "Amount must be positive";
        if (Object.keys(newErrors).length > 0) { setErrors(newErrors); return; }
        await onSave({
            name: form.name.trim(),
            amount: Number(form.amount),
            stage: form.stage,
            pipelineId: pipelineId || undefined,
            currency: form.currency || "INR",
            opportunityType: form.opportunityType || "NEW_BUSINESS",
            region: form.region.trim() || undefined,
            legalEntity: form.legalEntity.trim() || undefined,
            channel: form.channel || "DIRECT",
            partnerName: form.partnerName.trim() || undefined,
            productId: form.productName.trim() || undefined,
            parentSubscriptionId: form.parentSubscriptionId.trim() || undefined,
        });
    };

    if (!mounted || typeof document === "undefined") return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150"
            onClick={(e) => {
                if (e.target === e.currentTarget && !creating) onClose();
            }}
        >
            <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-slate-800 max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-slate-800">
                    <div>
                        <h2 className="text-[15px] font-bold text-gray-900 dark:text-white">New Opportunity</h2>
                        <p className="text-[12px] text-gray-400 mt-0.5">
                            {pipelineName ? `Add deal to ${pipelineName}` : "Create enterprise opportunity"}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        disabled={creating}
                        className="w-8 h-8 rounded-lg border border-gray-200 dark:border-slate-700 flex items-center justify-center hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                        aria-label="Close"
                    >
                        <X size={14} className="text-gray-500" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                    {createError && (
                        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-[12px] text-red-600 dark:text-red-400">
                            <AlertCircle size={13} className="shrink-0" />
                            {createError}
                        </div>
                    )}

                    {/* Deal Name */}
                    <div>
                        <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                            Opportunity Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            placeholder="e.g. Acme Corp Expansion 2026"
                            className={`w-full h-10 rounded-lg border px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:ring-2 focus:ring-blue-500 transition-all ${
                                errors.name ? "border-red-400" : "border-gray-200 dark:border-slate-700 focus:border-blue-500"
                            }`}
                        />
                        {errors.name && <p className="text-[11px] text-red-500 mt-1">{errors.name}</p>}
                    </div>

                    {/* 2-Col Grid: Amount & Currency */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Contract Amount <span className="text-red-500">*</span>
                            </label>
                            <input
                                name="amount"
                                type="number"
                                min="0"
                                step="1"
                                value={form.amount}
                                onChange={handleChange}
                                placeholder="0"
                                className={`w-full h-10 rounded-lg border px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:ring-2 focus:ring-blue-500 transition-all ${
                                    errors.amount ? "border-red-400" : "border-gray-200 dark:border-slate-700 focus:border-blue-500"
                                }`}
                            />
                            {errors.amount && <p className="text-[11px] text-red-500 mt-1">{errors.amount}</p>}
                        </div>

                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Currency
                            </label>
                            <select
                                name="currency"
                                value={form.currency}
                                onChange={handleChange}
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            >
                                <option value="USD">USD ($)</option>
                                <option value="EUR">EUR (€)</option>
                                <option value="GBP">GBP (£)</option>
                                <option value="INR">INR (₹)</option>
                                <option value="CAD">CAD ($)</option>
                                <option value="AUD">AUD ($)</option>
                            </select>
                        </div>
                    </div>

                    {/* 2-Col Grid: Stage & Opportunity Type */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Stage <span className="text-red-500">*</span>
                            </label>
                            <select
                                name="stage"
                                value={form.stage}
                                onChange={handleChange}
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            >
                                {stageOptions.map((s) => (
                                    <option key={s.id} value={s.value}>
                                        {s.label} {s.probability !== undefined ? `(${s.probability}%)` : ""}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Opportunity Type
                            </label>
                            <select
                                name="opportunityType"
                                value={form.opportunityType}
                                onChange={handleChange}
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            >
                                {OPPORTUNITY_TYPES.map((t) => (
                                    <option key={t.id} value={t.id}>
                                        {t.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* 2-Col Grid: Region & Legal Entity */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Region
                            </label>
                            <input
                                name="region"
                                value={form.region}
                                onChange={handleChange}
                                placeholder="e.g. North America, EMEA, APAC"
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                        </div>

                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Legal Entity
                            </label>
                            <input
                                name="legalEntity"
                                value={form.legalEntity}
                                onChange={handleChange}
                                placeholder="e.g. Acme Corp Inc"
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                        </div>
                    </div>

                    {/* 2-Col Grid: Channel & Partner Name */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Channel
                            </label>
                            <select
                                name="channel"
                                value={form.channel}
                                onChange={handleChange}
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            >
                                <option value="DIRECT">Direct Sales</option>
                                <option value="PARTNER">Partner Referral</option>
                                <option value="RESELLER">Value Added Reseller</option>
                                <option value="DISTRIBUTOR">Distributor</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Partner Name (Optional)
                            </label>
                            <input
                                name="partnerName"
                                value={form.partnerName}
                                onChange={handleChange}
                                placeholder="e.g. CloudTech Partners"
                                disabled={form.channel === "DIRECT"}
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent disabled:opacity-50 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                        </div>
                    </div>

                    {/* Product & Parent Subscription ID */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Product Name / ID
                            </label>
                            <input
                                name="productName"
                                value={form.productName}
                                onChange={handleChange}
                                placeholder="e.g. Enterprise Analytics Suite"
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                        </div>

                        <div>
                            <label className="block text-[12px] font-semibold text-gray-600 dark:text-slate-300 mb-1.5">
                                Parent Subscription (Renewal/Upsell)
                            </label>
                            <input
                                name="parentSubscriptionId"
                                value={form.parentSubscriptionId}
                                onChange={handleChange}
                                placeholder="e.g. sub_991823"
                                className="w-full h-10 rounded-lg border border-gray-200 dark:border-slate-700 px-3 text-[13px] text-gray-900 dark:text-white bg-transparent outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-2.5 px-6 py-4 bg-gray-50 dark:bg-slate-800/60 border-t border-gray-100 dark:border-slate-800">
                    <button
                        onClick={onClose}
                        disabled={creating}
                        className="h-9 px-4 rounded-lg border border-gray-200 dark:border-slate-700 text-[13px] font-medium text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={creating}
                        className="h-9 px-5 rounded-lg bg-blue-600 text-white text-[13px] font-semibold hover:bg-blue-700 disabled:opacity-70 transition-colors shadow-sm shadow-blue-200"
                    >
                        {creating ? "Creating..." : "Create Opportunity"}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}

// ── Skeleton card ──────────────────────────────────────────────────────────

function SkeletonCard() {
    return (
        <div className="bg-white rounded-xl border border-gray-100 p-3.5 animate-pulse">
            <div className="flex items-center gap-2 mb-2.5">
                <div className="w-7 h-7 rounded-full bg-gray-100" />
                <div className="h-3 bg-gray-100 rounded w-2/3" />
            </div>
            <div className="h-4 bg-gray-100 rounded w-1/3 mb-3" />
            <div className="h-1.5 bg-gray-100 rounded-full w-full mb-1" />
            <div className="flex justify-between">
                <div className="h-3 bg-gray-100 rounded w-12" />
                <div className="h-3 bg-gray-100 rounded w-8" />
            </div>
        </div>
    );
}

// ── Deal card ──────────────────────────────────────────────────────────────

function DealCard({
    deal,
    allStages,
    onStageChange,
    onRequestTransition,
    onDeleteDeal,
    zohoConnected,
    zohoStatus,
    zohoSyncing,
    onSyncToZoho,
}: {
    deal: Deal;
    allStages?: string[];
    onStageChange: (dealId: string, newStage: string) => void;
    onRequestTransition?: (deal: Deal, targetStage: string) => void;
    onDeleteDeal?: (deal: Deal) => void;
    zohoConnected?: boolean;
    zohoStatus?: ZohoRecordSyncStatus;
    zohoSyncing?: boolean;
    onSyncToZoho?: (dealId: string) => void;
}) {
    const router = useRouter();
    const { hasPermission } = useRBAC();
    const canUpdate = hasPermission("deals.update");
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [copied, setCopied] = useState(false);

    const cfg = getStageConfig(deal.stage);
    const isWon  = deal.stage.toUpperCase() === "WON";
    const isLost = deal.stage.toUpperCase() === "LOST";
    const isDead = deal.stage.toUpperCase() === "DEAD";

    // Determine real probability (0 - 100%)
    let prob = 50;
    if (typeof deal.conversionProbability === "number" && !isNaN(deal.conversionProbability)) {
        prob = Math.round(deal.conversionProbability * 100);
    } else if (isWon) {
        prob = 100;
    } else if (isLost || isDead) {
        prob = 0;
    } else if (deal.stage.toUpperCase() === "HOT") {
        prob = 80;
    } else if (deal.stage.toUpperCase() === "WARM") {
        prob = 50;
    } else if (deal.stage.toUpperCase() === "NEW") {
        prob = 20;
    }

    if (isWon) prob = 100;
    if (isLost || isDead) prob = 0;

    // Progress bar colour per stage
    let barColor = "bg-blue-500";
    if (isWon)  barColor = "bg-emerald-500";
    if (isLost) barColor = "bg-red-400";
    if (deal.stage.toUpperCase() === "HOT")  barColor = "bg-red-500";
    if (deal.stage.toUpperCase() === "WARM") barColor = "bg-orange-400";
    if (isDead) barColor = "bg-slate-400";

    const handleStageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        e.stopPropagation();
        const newStage = e.target.value;
        if (newStage !== deal.stage) {
            if (onRequestTransition) {
                onRequestTransition(deal, newStage);
            } else {
                onStageChange(deal.dealId, newStage);
            }
        }
    };

    const stagesList = allStages && allStages.length > 0 ? allStages : DEFAULT_DEAL_STAGES;

    const formattedDate = deal.closeDate
        ? new Date(deal.closeDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
        : null;

    const [isDragging, setIsDragging] = useState(false);
    const hasDraggedRef = useRef(false);

    const handleDragStart = (e: React.DragEvent) => {
        hasDraggedRef.current = true;
        setIsDragging(true);
        e.dataTransfer.setData("application/json", JSON.stringify({ dealId: deal.dealId, fromStage: deal.stage }));
        e.dataTransfer.setData("text/plain", deal.dealId);
        e.dataTransfer.effectAllowed = "move";
    };

    const handleDragEnd = () => {
        setIsDragging(false);
        setTimeout(() => {
            hasDraggedRef.current = false;
        }, 150);
    };

    const handleClick = (e: React.MouseEvent) => {
        if (hasDraggedRef.current) {
            e.preventDefault();
            e.stopPropagation();
        }
    };

    const handleCopyLink = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsMenuOpen(false);
        const link = typeof window !== "undefined" ? `${window.location.origin}/deals/${deal.dealId}` : `/deals/${deal.dealId}`;
        if (navigator?.clipboard?.writeText) {
            navigator.clipboard.writeText(link).then(() => {
                setCopied(true);
                toast.info("Deal link copied to clipboard");
                setTimeout(() => setCopied(false), 2000);
            }).catch(() => {
                toast.info("Deal URL: " + link);
            });
        }
    };

    return (
        <div
            draggable={canUpdate}
            onDragStart={(e) => {
                if (!canUpdate) {
                    e.preventDefault();
                    return;
                }
                handleDragStart(e);
            }}
            onDragEnd={handleDragEnd}
            className={`block group cursor-grab active:cursor-grabbing transition-all select-none ${
                isDragging ? "opacity-35 scale-95 shadow-md ring-2 ring-blue-500 rounded-xl" : ""
            }`}
        >
            <Link href={`/deals/${deal.dealId}`} onClick={handleClick} draggable={false} className="block">
                <div className="bg-white rounded-xl border border-gray-100 p-3.5 shadow-sm hover:shadow-md hover:border-gray-200 transition-all relative">
                    {/* Top row: name + actions */}
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="flex items-start gap-1.5 min-w-0 flex-1">
                            <GripVertical
                                size={14}
                                className="text-gray-300 group-hover:text-gray-500 shrink-0 mt-0.5 transition-colors cursor-grab"
                            />
                            <p className="text-[13px] font-semibold text-gray-800 leading-snug group-hover:text-blue-600 transition-colors line-clamp-2">
                                {deal.name}
                            </p>
                        </div>
                        {/* Three dots menu */}
                    <div
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                        }}
                        className="relative shrink-0"
                    >
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsMenuOpen((prev) => !prev);
                            }}
                            aria-label="Deal actions menu"
                            className="w-7 h-7 rounded-md flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors opacity-90 sm:opacity-0 group-hover:opacity-100 focus:opacity-100"
                        >
                            <MoreHorizontal size={15} />
                        </button>

                        {isMenuOpen && (
                            <>
                                <div
                                    className="fixed inset-0 z-40"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsMenuOpen(false);
                                    }}
                                />
                                <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 z-50 text-[12px] animate-in fade-in duration-150">
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setIsMenuOpen(false);
                                            router.push(`/deals/${deal.dealId}`);
                                        }}
                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-gray-700 hover:bg-gray-50 text-left font-medium"
                                    >
                                        <Pencil size={13} className="text-gray-400" />
                                        <span>View & Edit Deal</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleCopyLink}
                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-gray-700 hover:bg-gray-50 text-left font-medium"
                                    >
                                        {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} className="text-gray-400" />}
                                        <span>{copied ? "Link Copied!" : "Copy Deal Link"}</span>
                                    </button>
                                    {onDeleteDeal && (
                                        <>
                                            <div className="border-t border-gray-100 my-1" />
                                            <PermissionGuard permission="deals.delete" action="disable" disabledTooltip="You do not have permission to delete deals.">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        setIsMenuOpen(false);
                                                        onDeleteDeal(deal);
                                                    }}
                                                    className="w-full flex items-center gap-2 px-3 py-1.5 text-red-600 hover:bg-red-50 text-left font-medium"
                                                >
                                                    <XCircle size={13} className="text-red-500" />
                                                    <span>Delete Deal</span>
                                                </button>
                                            </PermissionGuard>
                                        </>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* Company & Close Date Metadata */}
                {(deal.companyName || deal.contactName || formattedDate) && (
                    <div className="flex items-center justify-between text-[11px] text-gray-500 mb-2 truncate">
                        <span className="truncate font-medium text-gray-600">
                            {deal.companyName || deal.contactName || "—"}
                        </span>
                        {formattedDate && (
                            <span className="text-[10px] text-gray-400 shrink-0 ml-1 font-medium">
                                Closes {formattedDate}
                            </span>
                        )}
                    </div>
                )}

                {/* Amount */}
                <p className={`text-[15px] font-bold mb-1.5 ${cfg.color}`}>
                    {formatAmountFull(deal.amount, deal.currency)}
                </p>

                {/* Opportunity Type & Channel Badges */}
                <div className="flex items-center gap-1.5 flex-wrap mb-2">
                    {deal.opportunityType && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            {deal.opportunityType.replace(/_/g, " ")}
                        </span>
                    )}
                    {deal.channel && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {deal.channel}{deal.partnerName ? `: ${deal.partnerName}` : ""}
                        </span>
                    )}
                </div>

                {/* Enriched BE-2 Health & Risk Badges */}
                {(deal.healthScore !== undefined || deal.healthStatus || deal.riskLevel || deal.forecastCategory) && (
                    <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
                        {deal.healthScore !== undefined && (
                            <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                    deal.healthScore >= 70
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                        : deal.healthScore >= 40
                                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                                        : "bg-red-50 text-red-700 border border-red-200"
                                }`}
                            >
                                Health: {deal.healthScore}
                            </span>
                        )}
                        {deal.riskLevel && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                                {deal.riskLevel}
                            </span>
                        )}
                        {deal.forecastCategory && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                {deal.forecastCategory}
                            </span>
                        )}
                    </div>
                )}

                {/* Owner avatar + stage badge */}
                <div className="flex items-center gap-2 mb-2.5" onClick={(e) => e.preventDefault()}>
                    {deal.owner ? (
                        <NameAvatar name={deal.owner} stage={deal.stage} />
                    ) : null}
                    {/* Stage selector */}
                    <select
                        value={deal.stage}
                        onChange={handleStageChange}
                        onClick={(e) => e.preventDefault()}
                        className={`appearance-none h-6 pl-2 pr-6 rounded-md text-[11px] font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-400 border-0 ${cfg.badgeBg} ${cfg.badgeText}`}
                    >
                        {stagesList.map((stageName) => (
                            <option key={stageName} value={stageName}>
                                {getStageConfig(stageName).label || stageName}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Probability bar */}
                <div className="space-y-1">
                    <div className="h-1 bg-gray-100 rounded-full overflow-hidden">
                        <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${prob}%` }}
                        />
                    </div>
                    <div className="flex items-center justify-end">
                        <span className="text-[10px] text-gray-400 font-medium">{prob}%</span>
                    </div>
                </div>
                {onSyncToZoho && (
                    <div
                        className="mt-2.5 pt-2 border-t border-gray-100 flex items-center justify-between"
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                        }}
                    >
                        <PermissionGuard permission="integrations.update">
                            <ZohoRecordSyncAction
                                connected={Boolean(zohoConnected)}
                                statusInfo={zohoStatus}
                                syncing={Boolean(zohoSyncing)}
                                onSync={() => onSyncToZoho(deal.dealId)}
                            />
                        </PermissionGuard>
                    </div>
                )}
            </div>
        </Link>
        </div>
    );
}

// ── Kanban column ──────────────────────────────────────────────────────────

function KanbanColumn({
    stage,
    stageObj,
    stageIndex,
    totalStages,
    deals,
    allDeals,
    loading,
    allStages,
    onStageChange,
    onAddDeal,
    onInspectStage,
    onEditStage,
    onDeleteStage,
    onMoveStage,
    onRequestTransition,
    onDeleteDeal,
    zohoConnected,
    zohoStatuses,
    zohoSyncingId,
    onSyncToZoho,
}: {
    // Permission check

    stage: string;
    stageObj?: PipelineStage;
    stageIndex: number;
    totalStages: number;
    deals: Deal[];
    allDeals?: Deal[];
    loading: boolean;
    allStages: string[];
    onStageChange: (dealId: string, newStage: string) => void;
    onAddDeal: (stage: string) => void;
    onInspectStage?: (stage: PipelineStage) => void;
    onEditStage?: (stage: PipelineStage) => void;
    onDeleteStage?: (stageId: string) => void;
    onMoveStage?: (index: number, direction: "left" | "right") => void;
    onRequestTransition?: (deal: Deal, targetStage: string) => void;
    onDeleteDeal?: (deal: Deal) => void;
    zohoConnected?: boolean;
    zohoStatuses?: Record<string, ZohoRecordSyncStatus>;
    zohoSyncingId?: string | null;
    onSyncToZoho?: (dealId: string) => void;
}) {
    const { hasPermission } = useRBAC();
    const canUpdate = hasPermission("deals.update");
    const cfg = getStageConfig(stage);
    const [isDragOver, setIsDragOver] = useState(false);

    const columnTotal = useMemo(
        () => deals.reduce((sum, d) => sum + d.amount, 0),
        [deals]
    );

    const handleDragOver = (e: React.DragEvent) => {
        if (!canUpdate) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!isDragOver) setIsDragOver(true);
    };

    const handleDragEnter = (e: React.DragEvent) => {
        e.preventDefault();
        if (!isDragOver) setIsDragOver(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragOver(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
        if (!canUpdate) {
            toast.error("You do not have permission to update deals.");
            return;
        }
        try {
            const raw = e.dataTransfer.getData("application/json");
            let dealId = "";
            let fromStage = "";
            if (raw) {
                const parsed = JSON.parse(raw);
                dealId = parsed.dealId;
                fromStage = parsed.fromStage;
            } else {
                dealId = e.dataTransfer.getData("text/plain");
            }
            if (!dealId) return;
            // Ignore if dropped in the same stage
            if (fromStage && fromStage.toUpperCase() === stage.toUpperCase()) return;

            // Locate deal object to pass to transition modal or direct handler
            const candidateDeals = allDeals && allDeals.length > 0 ? allDeals : deals;
            const draggedDeal = candidateDeals.find((d) => d.dealId === dealId);

            if (draggedDeal && onRequestTransition) {
                onRequestTransition(draggedDeal, stage);
            } else {
                onStageChange(dealId, stage);
            }
        } catch (err) {
            console.error("Drop handler error:", err);
        }
    };

    return (
        <div
            onDragOver={handleDragOver}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex-shrink-0 w-[240px] flex flex-col bg-white rounded-2xl border shadow-sm overflow-hidden border-t-[3px] transition-all duration-150 ${
                cfg.borderColor
            } ${
                isDragOver
                    ? "border-blue-400 ring-2 ring-blue-300/60 bg-blue-50/20 scale-[1.01]"
                    : "border-gray-100"
            }`}
        >
            {/* Column header */}
            <div className={`px-4 py-3 ${cfg.headerBg} border-b border-gray-100`}>
                <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <StageIcon stage={stage} size={14} />
                        <h3 className={`text-[13px] font-bold truncate ${cfg.color}`}>{stageObj?.name || cfg.label || stage}</h3>
                    </div>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${cfg.badgeBg} ${cfg.badgeText}`}>
                        {deals.length}
                    </span>
                </div>

                <div className="flex items-center justify-between mt-1">
                    <p className={`text-[13px] font-bold ${cfg.color}`}>
                        {formatAmountFull(columnTotal)}
                    </p>

                    {/* Stage Header Actions (Inspect, Edit, Delete, Reorder) */}
                    {stageObj && onInspectStage && onEditStage && onDeleteStage && onMoveStage && (
                        <StageHeaderActions
                            stage={stageObj}
                            index={stageIndex}
                            totalStages={totalStages}
                            onInspect={onInspectStage}
                            onEdit={onEditStage}
                            onDelete={onDeleteStage}
                            onMove={onMoveStage}
                        />
                    )}
                </div>

                {/* Required Fields Badge if specified by BE-2 */}
                {stageObj?.requiredFields && stageObj.requiredFields.length > 0 && (
                    <div className="text-[10px] text-gray-500 mt-1 truncate">
                        <span className="font-semibold text-gray-700">{stageObj.requiredFields.length}</span> required field(s)
                    </div>
                )}
            </div>

            {/* Cards */}
            <div className="flex-1 flex flex-col gap-2 p-2.5 overflow-y-auto max-h-[560px] scrollbar-thin transition-colors">
                {isDragOver && (
                    <div className="p-3 rounded-xl border-2 border-dashed border-blue-400 bg-blue-50/70 text-blue-700 text-center text-xs font-semibold animate-pulse flex items-center justify-center gap-1.5 shrink-0 shadow-xs">
                        <span>Drop to move to {stageObj?.name || cfg.label || stage}</span>
                    </div>
                )}
                {loading ? (
                    <><SkeletonCard /><SkeletonCard /><SkeletonCard /></>
                ) : deals.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 text-gray-300">
                        <p className="text-[12px]">No deals</p>
                    </div>
                ) : (
                    deals.map((deal) => (
                        <DealCard
                            key={deal.dealId}
                            deal={deal}
                            allStages={allStages}
                            onStageChange={onStageChange}
                            onRequestTransition={onRequestTransition}
                            onDeleteDeal={onDeleteDeal}
                            zohoConnected={zohoConnected}
                            zohoStatus={zohoStatuses?.[deal.dealId]}
                            zohoSyncing={zohoSyncingId === deal.dealId}
                            onSyncToZoho={onSyncToZoho}
                        />
                    ))
                )}
            </div>

            {/* Add deal footer */}
            <div className="px-2.5 pb-2.5 pt-1">
                <PermissionGuard permission="deals.create">
                    <button
                        onClick={() => onAddDeal(stage)}
                        className="w-full flex items-center justify-center gap-1.5 h-8 rounded-lg border border-dashed border-gray-200 text-[12px] font-medium text-gray-400 hover:border-blue-400 hover:text-blue-500 hover:bg-blue-50/60 transition-colors"
                    >
                        <Plus size={12} />
                        Add Deal
                    </button>
                </PermissionGuard>
            </div>
        </div>
    );
}

// ── Stage stat cards (row above the board) ─────────────────────────────────

function StageStatCards({
    dealsByStage,
    allStages,
}: {
    dealsByStage: Map<string, Deal[]>;
    allStages: readonly string[] | string[];
}) {
    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {allStages.map((stage) => {
                const cfg = getStageConfig(stage);
                const stageDeals = dealsByStage.get(stage) ?? [];
                const total = stageDeals.reduce((s, d) => s + d.amount, 0);
                return (
                    <div
                        key={stage}
                        className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3.5 flex items-start gap-3 hover:shadow-md transition-shadow"
                    >
                        {/* Icon box */}
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${cfg.bgColor}`}>
                            <StageIcon stage={stage} size={17} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className={`text-[12px] font-bold ${cfg.color}`}>{cfg.label}</p>
                            <p className="text-[16px] font-bold text-gray-900 leading-tight truncate">
                                {formatAmountFull(total)}
                            </p>
                            <p className="text-[11px] text-gray-400 mt-0.5">
                                {stageDeals.length} Deal{stageDeals.length !== 1 ? "s" : ""}
                            </p>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

// ── Main component ─────────────────────────────────────────────────────────

export function DealsUI({
    deals,
    dealsByStage,
    loading,
    filters,
    totalPipeline,
    avgDealSize,
    winRate,
    conversionRate,
    isCreateOpen,
    creating,
    createError,
    defaultStage,
    onFiltersChange,
    onStageChange,
    onOpenCreate,
    onCloseCreate,
    onCreateDeal,
    // FE-2 Pipeline & Stage integration props
    pipelines = [],
    selectedPipeline = null,
    pipelinesLoading = false,
    pipelinesError = null,
    stages = [],
    onSelectPipeline,
    onCreatePipeline,
    onUpdatePipeline,
    onDeletePipeline,
    onCreateStage,
    onUpdateStage,
    onDeleteStage,
    onReorderStages,
    onRetryPipelines,
    onRefreshWorkspace,
}: DealsUIProps) {
    const router = useRouter();
    const handleStageChange = onStageChange ?? (() => {});
    const zohoSync = useZohoCrmSync("deals", onRefreshWorkspace ?? onRetryPipelines);
    const [activeView, setActiveView] = useState<"pipeline" | "table" | "forecast" | "inspection">("pipeline");

    useEffect(() => {
        if (typeof window !== "undefined") {
            const urlParams = new URLSearchParams(window.location.search);
            const viewParam = urlParams.get("view") || urlParams.get("tab");
            if (viewParam === "inspection") setActiveView("inspection");
            else if (viewParam === "forecast") setActiveView("forecast");
            else if (viewParam === "table") setActiveView("table");
        }
    }, []);

    const [transitioningDeal, setTransitioningDeal] = useState<{
        deal: Deal;
        targetStage: string;
        targetStageConfig?: PipelineStage | null;
    } | null>(null);

    const [isOrgRisksOpen, setIsOrgRisksOpen] = useState(false);
    const [isDetectorConfigOpen, setIsDetectorConfigOpen] = useState(false);

    const [inspectStageModal, setInspectStageModal] = useState<PipelineStage | null>(null);
    const [editStageModal, setEditStageModal] = useState<PipelineStage | null>(null);
    const [editStageName, setEditStageName] = useState("");
    const [editStageDesc, setEditStageDesc] = useState("");
    const [editStageReqFields, setEditStageReqFields] = useState("");
    const [editStageSaving, setEditStageSaving] = useState(false);
    const [editStageError, setEditStageError] = useState<string | null>(null);

    const handleOpenEditStage = (stg: PipelineStage) => {
        setEditStageModal(stg);
        setEditStageName(stg.name || "");
        setEditStageDesc(stg.description || "");
        setEditStageReqFields((stg.requiredFields || []).join(", "));
        setEditStageError(null);
    };

    const handleSaveEditStage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editStageModal || !onUpdateStage || !editStageName.trim()) return;
        setEditStageSaving(true);
        setEditStageError(null);
        try {
            const reqFields = editStageReqFields
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            const ok = await onUpdateStage(editStageModal.id, {
                name: editStageName.trim(),
                description: editStageDesc.trim() || undefined,
                requiredFields: reqFields.length ? reqFields : undefined,
            });
            if (ok) {
                setEditStageModal(null);
                if (onRefreshWorkspace) onRefreshWorkspace();
            }
        } catch (err: any) {
            setEditStageError(err.response?.data?.message || err.message || "Failed to update stage");
        } finally {
            setEditStageSaving(false);
        }
    };

    // State for deleting a single deal via card / row actions
    const [dealToDelete, setDealToDelete] = useState<Deal | null>(null);
    const [isDeletingDeal, setIsDeletingDeal] = useState(false);

    const handleConfirmDeleteDeal = async () => {
        if (!dealToDelete) return;
        setIsDeletingDeal(true);
        try {
            await deleteDeal(dealToDelete.dealId);
            toast.success(`Deal "${dealToDelete.name}" deleted successfully.`);
            setDealToDelete(null);
            if (onRefreshWorkspace) {
                onRefreshWorkspace();
            }
        } catch (err: any) {
            toast.error(err.response?.data?.message || err.message || "Failed to delete deal");
        } finally {
            setIsDeletingDeal(false);
        }
    };

    const allStages = useMemo(() => {
        if (stages && stages.length > 0) {
            return stages.map((s) => s.name);
        }
        const defaultSet = new Set<string>(DEFAULT_DEAL_STAGES);
        const extra = Array.from(dealsByStage.keys()).filter((s) => !defaultSet.has(s));
        return [...DEFAULT_DEAL_STAGES, ...extra] as string[];
    }, [stages, dealsByStage]);

    const stageFilterOptions = useMemo(() => ["All Stages", ...allStages], [allStages]);

    return (
        <div className="flex flex-col min-h-full gap-5 w-full min-w-0 max-w-full overflow-x-hidden pb-24 sm:pb-8">

            {/* ── Page header ── */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 w-full min-w-0">
                <div className="space-y-1 min-w-0 w-full sm:w-auto">
                    <h1 className="text-2xl font-bold text-gray-900 leading-tight">Deals / Pipeline</h1>
                    <p className="text-[13px] text-gray-400">Track, manage and grow your sales pipeline.</p>
                    
                    {/* Pipeline Selector & Stage Manager Controls */}
                    {onSelectPipeline && onCreatePipeline && onUpdatePipeline && onDeletePipeline && (
                        <div className="pt-2 flex items-center gap-2.5 flex-wrap">
                            <PipelineSelector
                                pipelines={pipelines}
                                selectedPipeline={selectedPipeline}
                                loading={pipelinesLoading}
                                error={pipelinesError}
                                onSelectPipeline={onSelectPipeline}
                                onCreatePipeline={onCreatePipeline}
                                onUpdatePipeline={onUpdatePipeline}
                                onDeletePipeline={onDeletePipeline}
                                onRetry={onRetryPipelines ?? (() => {})}
                            />

                            {onCreateStage && onUpdateStage && onDeleteStage && onReorderStages && (
                                <PermissionGuard permission="deals.update">
                                <PipelineStageManager
                                    pipelineId={selectedPipeline?.id}
                                    stages={stages}
                                    loading={loading}
                                    onCreateStage={onCreateStage}
                                    onUpdateStage={onUpdateStage}
                                    onDeleteStage={onDeleteStage}
                                    onReorderStages={onReorderStages}
                                    onRefresh={onRefreshWorkspace ?? (() => {})}
                                />
                                </PermissionGuard>
                            )}
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap w-full sm:w-auto min-w-0">
                    {/* Total pipeline value pill */}
                    <div className="flex flex-col items-start sm:items-end p-2 sm:p-0 bg-blue-50/50 sm:bg-transparent rounded-xl sm:rounded-none mr-1 w-full sm:w-auto">
                        <div className="flex items-center gap-1.5">
                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider leading-none">
                                {filters.stage && filters.stage !== "All Stages" ? `${filters.stage} Deals Value` : "Active Pipeline Value"}
                            </p>
                            <span className="flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                                <TrendingUp size={9} />
                                Live
                            </span>
                        </div>
                        <div className="flex items-baseline gap-2 mt-0.5">
                            <p className="text-[20px] font-extrabold text-blue-600 leading-tight">{formatCurrency(totalPipeline)}</p>
                            <span className="text-[10px] text-gray-400 font-medium">
                                {filters.stage && filters.stage !== "All Stages" ? "in filtered stage" : "in active pipeline"}
                            </span>
                        </div>
                    </div>

                    {/* Stage filter */}
                    <div className="relative">
                        <select
                            value={filters.stage}
                            onChange={(e) => onFiltersChange({ ...filters, stage: e.target.value })}
                            className="appearance-none h-9 pl-3 pr-8 rounded-xl border border-gray-200 bg-white text-[13px] text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-sm w-full sm:w-auto"
                        >
                            {stageFilterOptions.map((o) => (
                                <option key={o} value={o}>{o}</option>
                            ))}
                        </select>
                        <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                    </div>

                    {/* Opportunity Type filter (FE-2 Day 5) */}
                    <div className="relative">
                        <select
                            value={
                                !filters.opportunityType ||
                                filters.opportunityType === "All Types" ||
                                filters.opportunityType === "All Opportunity Types"
                                    ? ""
                                    : filters.opportunityType
                            }
                            onChange={(e) =>
                                onFiltersChange({
                                    ...filters,
                                    opportunityType: e.target.value ? (e.target.value as OpportunityType) : undefined,
                                })
                            }
                            className="appearance-none h-9 pl-3 pr-8 rounded-xl border border-gray-200 bg-white text-[13px] text-gray-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-sm w-full sm:w-auto"
                            title="Filter by Opportunity Type (Day 5 Enterprise)"
                        >
                            <option value="">All Opportunity Types</option>
                            {OPPORTUNITY_TYPES.map((t) => (
                                <option key={t.id} value={t.id}>{t.label}</option>
                            ))}
                        </select>
                        <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                    </div>

                    {/* Risk Radar — Org-wide risks (GET /deals/risks/all) */}
                    <button
                        onClick={() => setIsOrgRisksOpen(true)}
                        className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white border border-gray-200 hover:border-gray-300 text-gray-700 text-[13px] font-semibold shadow-sm transition-all hover:bg-gray-50"
                        title="Organization-wide Risk Radar (GET /deals/risks/all)"
                    >
                        <ShieldAlert size={14} className="text-red-500" />
                        <span>Risk Radar</span>
                    </button>

                    {/* Detector Configurations (GET /deals/risk-detectors/config) */}
                    <button
                        onClick={() => setIsDetectorConfigOpen(true)}
                        className="flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white border border-gray-200 hover:border-gray-300 text-gray-700 text-[13px] font-semibold shadow-sm transition-all hover:bg-gray-50"
                        title="Risk Detector Configurations (GET /deals/risk-detectors/config)"
                    >
                        <Sliders size={14} className="text-gray-500" />
                        <span>Detectors</span>
                    </button>

                    {/* Zoho CRM Inbound Sync */}
                    <PermissionGuard permission="integrations.update">
                        <ZohoSyncFromToolbarButton
                            connected={zohoSync.connected}
                            syncing={zohoSync.syncingModule}
                            onClick={zohoSync.handleSyncFromZoho}
                        />
                    </PermissionGuard>

                    {/* New Deal — primary action */}
                    <PermissionGuard permission="deals.create">
                        <button
                            onClick={() => onOpenCreate(stages?.[0]?.name || allStages[0] || "NEW")}
                            className="flex items-center gap-1.5 h-9 px-4 rounded-xl bg-blue-600 text-white text-[13px] font-semibold hover:bg-blue-700 transition-colors shadow-sm shadow-blue-200"
                        >
                            <Plus size={14} />
                            New Deal
                        </button>
                    </PermissionGuard>
                </div>
            </div>

            {/* ── Stage stat cards (hidden in forecast and inspection dashboard views) ── */}
            {activeView !== "forecast" && activeView !== "inspection" && (
                <StageStatCards dealsByStage={dealsByStage} allStages={allStages} />
            )}

            {/* ── View tabs + search bar ── */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full min-w-0">
                {/* Tab switcher */}
                <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl overflow-x-auto max-w-full no-scrollbar whitespace-nowrap scroll-smooth">
                    <button
                        onClick={() => setActiveView("pipeline")}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all shrink-0 whitespace-nowrap ${
                            activeView === "pipeline"
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-gray-500 hover:text-gray-700"
                        }`}
                    >
                        <LayoutGrid size={14} />
                        Pipeline View
                    </button>
                    <button
                        onClick={() => setActiveView("table")}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all shrink-0 whitespace-nowrap ${
                            activeView === "table"
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-gray-500 hover:text-gray-700"
                        }`}
                    >
                        <Table2 size={14} />
                        Table View
                    </button>
                    <button
                        onClick={() => setActiveView("forecast")}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all shrink-0 whitespace-nowrap ${
                            activeView === "forecast"
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-gray-500 hover:text-gray-700"
                        }`}
                    >
                        <BarChart3 size={14} />
                        Forecast Dashboard
                    </button>
                    <button
                        onClick={() => setActiveView("inspection")}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-all shrink-0 whitespace-nowrap ${
                            activeView === "inspection"
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-gray-500 hover:text-gray-700"
                        }`}
                    >
                        <ShieldAlert size={14} className="text-amber-500" />
                        Manager Inspection
                    </button>
                </div>

                {/* Search */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <div className="relative w-full sm:w-52">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search deals..."
                            value={filters.search}
                            onChange={(e) => onFiltersChange({ ...filters, search: e.target.value })}
                            className="h-9 pl-9 pr-4 rounded-xl border border-gray-200 bg-white text-[13px] text-gray-700 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full sm:w-52 shadow-sm transition-all"
                        />
                    </div>
                </div>
            </div>

            {/* ── Pipeline / Kanban board ── */}
            {activeView === "pipeline" && (
                <div className="flex gap-3 overflow-x-auto pb-6 flex-1 min-w-0 max-w-full touch-pan-x">
                    {allStages.map((stageName, idx) => {
                        const stageObj = stages.find(
                            (s) =>
                                s.name.toUpperCase() === stageName.toUpperCase() ||
                                s.id === stageName
                        );
                        return (
                            <KanbanColumn
                                key={stageName}
                                stage={stageName}
                                stageObj={stageObj}
                                stageIndex={idx}
                                totalStages={allStages.length}
                                deals={
                                    dealsByStage.get(stageName.toUpperCase()) ??
                                    dealsByStage.get(stageName) ??
                                    []
                                }
                                allDeals={deals}
                                loading={loading}
                                allStages={allStages}
                                onStageChange={handleStageChange}
                                onAddDeal={onOpenCreate}
                                onInspectStage={(stg) => setInspectStageModal(stg)}
                                onEditStage={onUpdateStage ? (stg) => handleOpenEditStage(stg) : undefined}
                                onDeleteStage={onDeleteStage}
                                zohoConnected={zohoSync.connected}
                                zohoStatuses={zohoSync.statuses}
                                zohoSyncingId={zohoSync.syncingRecordId}
                                onSyncToZoho={zohoSync.handleSyncToZoho}
                                onMoveStage={async (index, direction) => {
                                    if (!onReorderStages) return;
                                    const targetIdx = direction === "left" ? index - 1 : index + 1;
                                    if (targetIdx < 0 || targetIdx >= allStages.length) return;
                                    const reordered = [...allStages];
                                    const [moved] = reordered.splice(index, 1);
                                    reordered.splice(targetIdx, 0, moved);
                                    const stageOrders = reordered.map((name, i) => {
                                        const s = stages.find((st) => st.name === name);
                                        return { stageId: s?.id || name, order: i + 1 };
                                    });
                                    await onReorderStages(stageOrders);
                                }}
                                onRequestTransition={(deal, target) => {
                                    const targetObj =
                                        stages.find(
                                            (s) => s.name.toUpperCase() === target.toUpperCase()
                                        ) ?? null;
                                    setTransitioningDeal({
                                        deal,
                                        targetStage: target,
                                        targetStageConfig: targetObj,
                                    });
                                }}
                                onDeleteDeal={(deal) => setDealToDelete(deal)}
                            />
                        );
                    })}
                </div>
            )}

            {/* ── Table view (inline, same real data) ── */}
            {activeView === "table" && (
                <DealsTable
                    deals={deals}
                    loading={loading}
                    allStages={allStages}
                    onStageChange={handleStageChange}
                    onOpenCreate={onOpenCreate}
                    onRequestTransition={(deal, target) => {
                        const targetObj =
                            stages.find(
                                (s) => s.name.toUpperCase() === target.toUpperCase()
                            ) ?? null;
                        setTransitioningDeal({
                            deal,
                            targetStage: target,
                            targetStageConfig: targetObj,
                        });
                    }}
                    onDeleteDeal={(deal) => setDealToDelete(deal)}
                    zohoConnected={zohoSync.connected}
                    zohoStatuses={zohoSync.statuses}
                    zohoSyncingId={zohoSync.syncingRecordId}
                    onSyncToZoho={zohoSync.handleSyncToZoho}
                />
            )}

            {/* ── Forecast Dashboard view (FE-2 Day 4) ── */}
            {activeView === "forecast" && (
                <ForecastDashboard initialDeals={deals} />
            )}

            {/* ── Manager Inspection Workspace (FE-2 Day 6) ── */}
            {activeView === "inspection" && (
                <ManagerInspectionWorkspace
                    pipelineId={selectedPipeline?.id}
                    onSelectDeal={(dealId) => router.push(`/deals/${dealId}`)}
                />
            )}

            {/* ── Create Deal Modal ── */}
            {isCreateOpen && (
                <CreateDealModal
                    defaultStage={defaultStage}
                    stages={stages}
                    pipelineId={selectedPipeline?.id}
                    pipelineName={selectedPipeline?.name}
                    creating={creating}
                    createError={createError}
                    onClose={onCloseCreate}
                    onSave={onCreateDeal}
                />
            )}

            {/* ── Stage Transition Modal (Backend validated) ── */}
            {transitioningDeal && (
                <StageTransitionModal
                    deal={transitioningDeal.deal}
                    targetStageName={transitioningDeal.targetStage}
                    targetStageConfig={transitioningDeal.targetStageConfig}
                    isOpen={true}
                    onClose={() => setTransitioningDeal(null)}
                    onSuccess={(updated) => {
                        handleStageChange(updated.dealId, updated.stage);
                        if (onRefreshWorkspace) onRefreshWorkspace();
                        setTransitioningDeal(null);
                    }}
                />
            )}

            {/* ── Column Header: Inspect Stage Criteria Modal ── */}
            {inspectStageModal && (
                <div className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100 animate-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col">
                        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                    <ShieldCheck size={16} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900">Stage Rules: {inspectStageModal.name}</h3>
                                    <p className="text-[11px] text-gray-400">Order #{inspectStageModal.order ?? 1} • {inspectStageModal.probability ?? 0}% Win Probability</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setInspectStageModal(null)}
                                className="text-gray-400 hover:text-gray-600 text-sm font-bold"
                            >
                                ✕
                            </button>
                        </div>
                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div>
                                <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">Required Fields</h4>
                                {inspectStageModal.requiredFields && inspectStageModal.requiredFields.length > 0 ? (
                                    <div className="flex flex-wrap gap-1.5">
                                        {inspectStageModal.requiredFields.map((f) => (
                                            <span key={f} className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-800 text-xs font-mono font-medium">
                                                {f}
                                            </span>
                                        ))}
                                    </div>
                                ) : (
                                    <p className="text-xs text-gray-400">No required fields configured.</p>
                                )}
                            </div>
                            <div>
                                <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">Entry Criteria</h4>
                                {inspectStageModal.entryCriteria && inspectStageModal.entryCriteria.length > 0 ? (
                                    <pre className="p-3 bg-gray-50 border border-gray-100 rounded-xl text-[11px] font-mono text-gray-700 overflow-x-auto">
                                        {JSON.stringify(inspectStageModal.entryCriteria, null, 2)}
                                    </pre>
                                ) : (
                                    <p className="text-xs text-gray-400">No entry criteria configured.</p>
                                )}
                            </div>
                            <div>
                                <h4 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">Validation Rules</h4>
                                {inspectStageModal.validationRules && inspectStageModal.validationRules.length > 0 ? (
                                    <pre className="p-3 bg-gray-50 border border-gray-100 rounded-xl text-[11px] font-mono text-gray-700 overflow-x-auto">
                                        {JSON.stringify(inspectStageModal.validationRules, null, 2)}
                                    </pre>
                                ) : (
                                    <p className="text-xs text-gray-400">No validation rules configured.</p>
                                )}
                            </div>
                        </div>
                        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end">
                            <button
                                onClick={() => setInspectStageModal(null)}
                                className="px-4 py-2 rounded-xl bg-gray-900 text-xs font-semibold text-white hover:bg-gray-800 transition-colors"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Column Header: Edit Stage Modal ── */}
            {editStageModal && (
                <div className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden border border-gray-100 animate-in zoom-in-95 duration-150">
                        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                                    <Pencil size={16} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900">Edit Stage: {editStageModal.name}</h3>
                                    <p className="text-[11px] text-gray-400">Update configuration & required fields</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setEditStageModal(null)}
                                className="text-gray-400 hover:text-gray-600 text-sm font-bold"
                            >
                                ✕
                            </button>
                        </div>
                        <form onSubmit={handleSaveEditStage} className="p-6 space-y-4">
                            {editStageError && (
                                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 font-medium">
                                    {editStageError}
                                </div>
                            )}
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                    Stage Name <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={editStageName}
                                    onChange={(e) => setEditStageName(e.target.value)}
                                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                    Description
                                </label>
                                <input
                                    type="text"
                                    value={editStageDesc}
                                    onChange={(e) => setEditStageDesc(e.target.value)}
                                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-1">
                                    Required Fields (comma-separated)
                                </label>
                                <input
                                    type="text"
                                    value={editStageReqFields}
                                    onChange={(e) => setEditStageReqFields(e.target.value)}
                                    placeholder="amount, contactId, closeDate"
                                    className="w-full px-3.5 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-[11px]"
                                />
                            </div>
                            <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setEditStageModal(null)}
                                    disabled={editStageSaving}
                                    className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={editStageSaving || !editStageName.trim()}
                                    className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-sm shadow-blue-200"
                                >
                                    {editStageSaving && <Loader2 size={14} className="animate-spin" />}
                                    Save Changes
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── Organization Risks Modal (GET /deals/risks/all, GET /deals/risks/:riskId, PATCH /deals/risks/:riskId/resolve) ── */}
            <OrgRisksModal
                isOpen={isOrgRisksOpen}
                onClose={() => setIsOrgRisksOpen(false)}
                onRiskResolved={() => {
                    if (onRefreshWorkspace) onRefreshWorkspace();
                }}
            />

            {/* ── Risk Detector Configuration Modal (GET /deals/risk-detectors/config, PUT /deals/risk-detectors/config/:detector) ── */}
            <RiskDetectorConfigModal
                isOpen={isDetectorConfigOpen}
                onClose={() => setIsDetectorConfigOpen(false)}
            />

            {/* ── Delete Deal Confirmation Modal ── */}
            {dealToDelete && (
                <div className="fixed inset-0 z-50 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden border border-gray-100 animate-in zoom-in-95 duration-150 p-6 space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                                <AlertCircle size={20} />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-gray-900">Delete Deal</h3>
                                <p className="text-[12px] text-gray-500">This action cannot be undone.</p>
                            </div>
                        </div>
                        <p className="text-[13px] text-gray-600">
                            Are you sure you want to delete <span className="font-semibold text-gray-800">"{dealToDelete.name}"</span>?
                        </p>
                        <div className="flex items-center justify-end gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => setDealToDelete(null)}
                                disabled={isDeletingDeal}
                                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmDeleteDeal}
                                disabled={isDeletingDeal}
                                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors shadow-sm shadow-red-200"
                            >
                                {isDeletingDeal && <Loader2 size={13} className="animate-spin" />}
                                Delete Deal
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

// ── Table row action sub-component ──────────────────────────────────────────

function TableRowActions({
    deal,
    onDeleteDeal,
    zohoConnected,
    zohoStatus,
    zohoSyncing,
    onSyncToZoho,
}: {
    deal: Deal;
    onDeleteDeal?: (deal: Deal) => void;
    zohoConnected?: boolean;
    zohoStatus?: ZohoRecordSyncStatus;
    zohoSyncing?: boolean;
    onSyncToZoho?: (dealId: string) => void;
}) {
    const router = useRouter();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [copied, setCopied] = useState(false);

    const handleCopyLink = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsMenuOpen(false);
        const link = typeof window !== "undefined" ? `${window.location.origin}/deals/${deal.dealId}` : `/deals/${deal.dealId}`;
        if (navigator?.clipboard?.writeText) {
            navigator.clipboard.writeText(link).then(() => {
                setCopied(true);
                toast.info("Deal link copied to clipboard");
                setTimeout(() => setCopied(false), 2000);
            }).catch(() => {
                toast.info("Deal URL: " + link);
            });
        }
    };

    return (
        <div
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
            className="relative inline-flex items-center justify-end"
        >
            <button
                type="button"
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsMenuOpen((prev) => !prev);
                }}
                aria-label="Deal actions menu"
                className="inline-flex items-center justify-center gap-1 h-7 w-7 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
            >
                <MoreHorizontal size={15} />
            </button>

            {isMenuOpen && (
                <>
                    <div
                        className="fixed inset-0 z-40"
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsMenuOpen(false);
                        }}
                    />
                    <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 z-50 text-[12px] text-left animate-in fade-in duration-150">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsMenuOpen(false);
                                router.push(`/deals/${deal.dealId}`);
                            }}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-gray-700 hover:bg-gray-50 text-left font-medium"
                        >
                            <Pencil size={13} className="text-gray-400" />
                            <span>View & Edit Deal</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleCopyLink}
                            className="w-full flex items-center gap-2 px-3 py-1.5 text-gray-700 hover:bg-gray-50 text-left font-medium"
                        >
                            {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} className="text-gray-400" />}
                            <span>{copied ? "Link Copied!" : "Copy Deal Link"}</span>
                        </button>
                        {onDeleteDeal && (
                            <>
                                <div className="border-t border-gray-100 my-1" />
                                <PermissionGuard permission="deals.delete" action="disable" disabledTooltip="You do not have permission to delete deals.">
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setIsMenuOpen(false);
                                            onDeleteDeal(deal);
                                        }}
                                        className="w-full flex items-center gap-2 px-3 py-1.5 text-red-600 hover:bg-red-50 text-left font-medium"
                                    >
                                        <XCircle size={13} className="text-red-500" />
                                        <span>Delete Deal</span>
                                    </button>
                                </PermissionGuard>
                            </>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

// ── Table view sub-component ───────────────────────────────────────────────

function DealsTable({
    deals,
    loading,
    allStages,
    onStageChange,
    onOpenCreate,
    onRequestTransition,
    onDeleteDeal,
    zohoConnected,
    zohoStatuses,
    zohoSyncingId,
    onSyncToZoho,
}: {
    deals: Deal[];
    loading: boolean;
    allStages?: string[];
    onStageChange: (dealId: string, newStage: string) => void;
    onOpenCreate: (stage?: string) => void;
    onRequestTransition?: (deal: Deal, targetStage: string) => void;
    onDeleteDeal?: (deal: Deal) => void;
    zohoConnected?: boolean;
    zohoStatuses?: Record<string, ZohoRecordSyncStatus>;
    zohoSyncingId?: string | null;
    onSyncToZoho?: (dealId: string) => void;
}) {
    // Local sort state
    const [sortCol, setSortCol]     = useState<string | null>(null);
    const [sortDir, setSortDir]     = useState<"asc" | "desc">("asc");
    // Local pagination state
    const [page, setPage]           = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const handleSort = (col: string) => {
        if (sortCol === col) {
            setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        } else {
            setSortCol(col);
            setSortDir("asc");
        }
        setPage(1);
    };

    const sortedDeals = useMemo(() => {
        const list = [...deals];
        if (!sortCol) {
            // Default sort: newest updated/created first with stable tie-breaker
            return list.sort((a, b) => {
                const dateA = a.updatedAt || a.createdAt || "";
                const dateB = b.updatedAt || b.createdAt || "";
                if (dateA !== dateB) return dateB.localeCompare(dateA);
                return (a.dealId || "").localeCompare(b.dealId || "");
            });
        }
        return list.sort((a, b) => {
            let av: string | number = "";
            let bv: string | number = "";
            if (sortCol === "name")        { av = a.name.toLowerCase();         bv = b.name.toLowerCase(); }
            if (sortCol === "amount")      { av = a.amount;                     bv = b.amount; }
            if (sortCol === "probability") { av = a.conversionProbability;      bv = b.conversionProbability; }
            if (sortCol === "closeDate")   { av = a.closeDate ?? "";             bv = b.closeDate ?? ""; }
            if (sortCol === "owner")       { av = (a.owner ?? "").toLowerCase(); bv = (b.owner ?? "").toLowerCase(); }
            if (av < bv) return sortDir === "asc" ? -1 : 1;
            if (av > bv) return sortDir === "asc" ? 1 : -1;
            // Deterministic tie-breaker
            return (a.dealId || "").localeCompare(b.dealId || "");
        });
    }, [deals, sortCol, sortDir]);

    const totalPages = Math.max(1, Math.ceil(sortedDeals.length / rowsPerPage));
    const safePage   = Math.min(page, totalPages);
    const pageStart  = (safePage - 1) * rowsPerPage;
    const pageEnd    = Math.min(pageStart + rowsPerPage, sortedDeals.length);
    const pageDeals  = sortedDeals.slice(pageStart, pageEnd);

    // Build visible page numbers (show up to 5 pages + ellipsis)
    const pageNumbers = useMemo(() => {
        if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
        const pages: (number | "...")[] = [];
        pages.push(1);
        if (safePage > 3) pages.push("...");
        for (let i = Math.max(2, safePage - 1); i <= Math.min(totalPages - 1, safePage + 1); i++) {
            pages.push(i);
        }
        if (safePage < totalPages - 2) pages.push("...");
        pages.push(totalPages);
        return pages;
    }, [totalPages, safePage]);

    const SortIcon = ({ col }: { col: string }) => {
        if (sortCol !== col) return <span className="text-gray-300 ml-1">↕</span>;
        return <span className="text-blue-500 ml-1">{sortDir === "asc" ? "↑" : "↓"}</span>;
    };

    const formatDate = (ds?: string | null) => {
        if (!ds) return "—";
        try {
            const d = new Date(ds);
            if (isNaN(d.getTime())) return "—";
            return d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, "/");
        } catch { return "—"; }
    };

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            {/* Table */}
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-gray-100 bg-gray-50/60">
                            {/* Deal Name */}
                            <th
                                onClick={() => handleSort("name")}
                                className="text-left px-5 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap cursor-pointer hover:text-gray-700 select-none"
                            >
                                Deal Name <SortIcon col="name" />
                            </th>
                            {/* Stage */}
                            <th className="text-left px-4 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap">
                                Stage
                            </th>
                            {/* Amount */}
                            <th
                                onClick={() => handleSort("amount")}
                                className="text-left px-4 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap cursor-pointer hover:text-gray-700 select-none"
                            >
                                Amount <SortIcon col="amount" />
                            </th>
                            {/* Probability */}
                            <th
                                onClick={() => handleSort("probability")}
                                className="text-left px-4 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap cursor-pointer hover:text-gray-700 select-none"
                            >
                                Probability <SortIcon col="probability" />
                            </th>
                            {/* Expected Close */}
                            <th
                                onClick={() => handleSort("closeDate")}
                                className="text-left px-4 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap cursor-pointer hover:text-gray-700 select-none"
                            >
                                Expected Close <SortIcon col="closeDate" />
                            </th>
                            {/* Created By */}
                            <th
                                onClick={() => handleSort("owner")}
                                className="text-left px-4 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap cursor-pointer hover:text-gray-700 select-none"
                            >
                                Created By <SortIcon col="owner" />
                            </th>
                            {/* Actions */}
                            <th className="text-right px-5 py-3.5 text-[11px] font-bold text-gray-500 uppercase tracking-wide whitespace-nowrap">
                                Actions
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            Array.from({ length: rowsPerPage }).map((_, i) => (
                                <tr key={i} className="border-b border-gray-50">
                                    {Array.from({ length: 7 }).map((_, j) => (
                                        <td key={j} className="px-4 py-4">
                                            <div className="h-3.5 bg-gray-100 rounded-md animate-pulse w-3/4" />
                                        </td>
                                    ))}
                                </tr>
                            ))
                        ) : pageDeals.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="text-center py-16 text-gray-400 text-sm">
                                    No deals found.
                                </td>
                            </tr>
                        ) : (
                            pageDeals.map((deal) => {
                                const cfg = getStageConfig(deal.stage);
                                const isWon  = deal.stage.toUpperCase() === "WON";
                                const isLost = deal.stage.toUpperCase() === "LOST";
                                const isDead = deal.stage.toUpperCase() === "DEAD";

                                // Determine real probability (0 - 100%)
                                let prob = 50;
                                if (typeof deal.conversionProbability === "number" && !isNaN(deal.conversionProbability)) {
                                    prob = Math.round(deal.conversionProbability * 100);
                                } else if (isWon) {
                                    prob = 100;
                                } else if (isLost || isDead) {
                                    prob = 0;
                                } else if (deal.stage.toUpperCase() === "HOT") {
                                    prob = 80;
                                } else if (deal.stage.toUpperCase() === "WARM") {
                                    prob = 50;
                                } else if (deal.stage.toUpperCase() === "NEW") {
                                    prob = 20;
                                }

                                if (isWon) prob = 100;
                                if (isLost || isDead) prob = 0;

                                let barColor = "bg-blue-500";
                                if (isWon)  barColor = "bg-emerald-500";
                                if (isLost) barColor = "bg-red-400";
                                if (deal.stage.toUpperCase() === "HOT")  barColor = "bg-red-500";
                                if (deal.stage.toUpperCase() === "WARM") barColor = "bg-orange-400";
                                if (isDead) barColor = "bg-slate-400";

                                return (
                                    <tr
                                        key={deal.dealId}
                                        className="border-b border-gray-50 hover:bg-gray-50/60 transition-colors"
                                    >
                                        {/* Deal Name */}
                                        <td className="px-5 py-3.5">
                                            <Link
                                                href={`/deals/${deal.dealId}`}
                                                className="flex items-center gap-2.5 group"
                                            >
                                                <NameAvatar name={deal.name} stage={deal.stage} />
                                                <div className="flex flex-col min-w-0">
                                                    <span className="text-[13px] font-semibold text-gray-800 group-hover:text-blue-600 transition-colors whitespace-nowrap">
                                                        {deal.name}
                                                    </span>
                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                        {deal.opportunityType && (
                                                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                                                {deal.opportunityType.replace(/_/g, " ")}
                                                            </span>
                                                        )}
                                                        {deal.channel && (
                                                            <span className="text-[10px] text-gray-400">
                                                                {deal.channel}{deal.partnerName ? ` • ${deal.partnerName}` : ""}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </Link>
                                        </td>

                                        {/* Stage badge */}
                                        <td className="px-4 py-3.5">
                                            <span
                                                className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wide ${cfg.badgeBg} ${cfg.badgeText}`}
                                            >
                                                {cfg.label.toUpperCase()}
                                            </span>
                                        </td>

                                        {/* Amount */}
                                        <td className="px-4 py-3.5 text-[13px] font-semibold text-gray-800 whitespace-nowrap">
                                            {formatAmountFull(deal.amount, deal.currency)}
                                        </td>

                                        {/* Probability */}
                                        <td className="px-4 py-3.5 min-w-[140px]">
                                            <div className="flex flex-col gap-1">
                                                <span className={`text-[12px] font-bold ${cfg.color}`}>{prob}%</span>
                                                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden w-24">
                                                    <div
                                                        className={`h-full rounded-full ${barColor}`}
                                                        style={{ width: `${prob}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </td>

                                        {/* Expected Close */}
                                        <td className="px-4 py-3.5 text-[12px] text-gray-600 whitespace-nowrap font-medium">
                                            {formatDate(deal.closeDate)}
                                        </td>

                                        {/* Created By / Owner */}
                                        <td className="px-4 py-3.5">
                                            {deal.owner ? (
                                                <div className="flex items-center gap-2">
                                                    <NameAvatar name={deal.owner} stage={deal.stage} />
                                                    <span className="text-[12px] text-gray-700 font-medium whitespace-nowrap">
                                                        {deal.owner}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-[12px] text-gray-400">—</span>
                                            )}
                                        </td>

                                        {/* Actions */}
                                        <td className="px-5 py-3.5 text-right">
                                            <div className="inline-flex items-center justify-end gap-2">
                                                {onSyncToZoho && (
                                                    <PermissionGuard permission="integrations.update">
                                                        <ZohoRecordSyncAction
                                                            connected={Boolean(zohoConnected)}
                                                            statusInfo={zohoStatuses?.[deal.dealId]}
                                                            syncing={zohoSyncingId === deal.dealId}
                                                            onSync={() => onSyncToZoho(deal.dealId)}
                                                        />
                                                    </PermissionGuard>
                                                )}
                                                <TableRowActions deal={deal} onDeleteDeal={onDeleteDeal} />
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* ── Pagination bar ── */}
            {!loading && sortedDeals.length > 0 && (
                <div className="flex items-center justify-between px-5 py-3.5 border-t border-gray-100 bg-white flex-wrap gap-3">
                    {/* Count info */}
                    <p className="text-[12px] text-gray-500 font-medium whitespace-nowrap">
                        Showing {pageStart + 1} to {pageEnd} of {sortedDeals.length} deal{sortedDeals.length !== 1 ? "s" : ""}
                    </p>

                    {/* Page buttons */}
                    <div className="flex items-center gap-1">
                        {/* Prev */}
                        <button
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            disabled={safePage === 1}
                            className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-[13px]"
                        >
                            ‹
                        </button>

                        {pageNumbers.map((pn, idx) =>
                            pn === "..." ? (
                                <span key={`ellipsis-${idx}`} className="w-8 h-8 flex items-center justify-center text-gray-400 text-[12px]">
                                    …
                                </span>
                            ) : (
                                <button
                                    key={pn}
                                    onClick={() => setPage(pn as number)}
                                    className={`w-8 h-8 rounded-lg text-[13px] font-semibold transition-colors ${
                                        safePage === pn
                                            ? "bg-blue-600 text-white shadow-sm shadow-blue-200"
                                            : "border border-gray-200 text-gray-600 hover:bg-gray-50"
                                    }`}
                                >
                                    {pn}
                                </button>
                            )
                        )}

                        {/* Next */}
                        <button
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                            disabled={safePage === totalPages}
                            className="w-8 h-8 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-[13px]"
                        >
                            ›
                        </button>
                    </div>

                    {/* Rows per page */}
                    <div className="flex items-center gap-2">
                        <span className="text-[12px] text-gray-500 font-medium whitespace-nowrap">Rows per page</span>
                        <select
                            value={rowsPerPage}
                            onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}
                            className="h-8 pl-3 pr-7 rounded-lg border border-gray-200 bg-white text-[12px] text-gray-700 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        >
                            {[10, 25, 50, 100].map((n) => (
                                <option key={n} value={n}>{n}</option>
                            ))}
                        </select>
                    </div>
                </div>
            )}
        </div>
    );
}
