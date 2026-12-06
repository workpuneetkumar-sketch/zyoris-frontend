"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  List,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Share2,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import type { Campaign, MarketingContextData } from "@/lib/api/marketingApi";
import {
  createSocialPostDraft,
  deleteSocialPostDraft,
  getSocialAccounts,
  getSocialCalendar,
  getSocialPostDraftsWithWarnings,
  publishSocialDraft,
  scheduleSocialDraft,
  unscheduleSocialDraft,
  updateSocialPostDraft,
} from "@/lib/api/marketingAiApi";
import {
  CreateSocialDraftPayloadSchema,
  MARKETING_GOALS,
  MARKETING_PLATFORMS,
  normalizeHashtags,
  SocialCalendarItem,
  SocialDraftStatus,
  SocialMediaAccount,
  SocialPostDraft,
  SocialTargetPlatform,
} from "@/lib/schemas/marketingAiSchemas";
import {
  canDeleteSocialDraft,
  canEditSocialDraft,
  canPublishSocialDraft,
  canScheduleSocialDraft,
  canUnscheduleSocialDraft,
  createIdempotencyKey,
  extractMarketingConnections,
  formatIsoWithLocalOffset,
  getBrowserTimezone,
  NormalizedMarketingError,
  normalizeMarketingApiError,
} from "@/lib/utils/marketingOverview";
import { useConfirm } from "@/components/common/ConfirmProvider";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

type SocialViewMode = "list" | "calendar";

interface SocialMediaWorkspacePanelProps {
  marketingContext: MarketingContextData | null;
  contextLoading: boolean;
  contextError: NormalizedMarketingError | null;
  campaigns?: Campaign[];
  onSwitchToMetaAds: () => void;
  onNotify?: (type: "success" | "error", message: string) => void;
}

const STATUS_BADGE_STYLES: Record<SocialDraftStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-700 border-gray-200",
  SCHEDULED: "bg-blue-50 text-blue-700 border-blue-200",
  PUBLISHING: "bg-amber-50 text-amber-800 border-amber-200",
  PUBLISHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
};

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const SocialMediaWorkspacePanel: React.FC<
  SocialMediaWorkspacePanelProps
> = ({
  marketingContext,
  contextLoading,
  contextError,
  campaigns = [],
  onSwitchToMetaAds,
  onNotify,
}) => {
  const requestConfirmation = useConfirm();
  const browserTimezone = useMemo(() => getBrowserTimezone(), []);

  const notify = useCallback(
    (type: "success" | "error", message: string) => {
      if (onNotify) onNotify(type, message);
    },
    [onNotify]
  );

  // Capabilities from /marketing/context (server remains authoritative)
  const canCreateDraft =
    marketingContext?.capabilities?.createCampaigns ?? true;
  const canUpdateDraft =
    marketingContext?.capabilities?.updateCampaigns ?? true;
  const canDeleteDraft =
    marketingContext?.capabilities?.deleteCampaigns ?? true;

  // Connected Social Accounts state
  const [accounts, setAccounts] = useState<SocialMediaAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] =
    useState<NormalizedMarketingError | null>(null);

  // View & Filters
  const [viewMode, setViewMode] = useState<SocialViewMode>("list");
  const [platformFilter, setPlatformFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [campaignFilter, setCampaignFilter] = useState<string>("ALL");

  // List View state
  const [drafts, setDrafts] = useState<SocialPostDraft[]>([]);
  const [draftsLoading, setDraftsLoading] = useState(true);
  const [draftsError, setDraftsError] =
    useState<NormalizedMarketingError | null>(null);
  const [draftsWarning, setDraftsWarning] = useState<string | null>(null);

  // Calendar View state (7-day window starting from weekOffset)
  const [weekOffset, setWeekOffset] = useState(0);
  const [calendarItems, setCalendarItems] = useState<SocialCalendarItem[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] =
    useState<NormalizedMarketingError | null>(null);
  const [calendarWarning, setCalendarWarning] = useState<string | null>(null);

  // Composer / Edit Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<SocialPostDraft | null>(null);
  const [savingComposer, setSavingComposer] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerForm, setComposerForm] = useState({
    platform: "Instagram",
    objective: "BRAND_AWARENESS",
    title: "",
    headline: "",
    copy: "",
    cta: "Learn More",
    hashtagsText: "",
    suggestedCreativeBrief: "",
    campaignId: "",
    mediaUrlsText: "",
    linkUrl: "",
  });

  // Schedule Modal state
  const [schedulingDraft, setSchedulingDraft] = useState<SocialPostDraft | null>(
    null
  );
  const [scheduleAccountId, setScheduleAccountId] = useState("");
  const [scheduleDatetime, setScheduleDatetime] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() + 60 * 60 * 1000))
  );
  const [scheduleTimezone, setScheduleTimezone] = useState(browserTimezone);
  const [scheduleConfirm, setScheduleConfirm] = useState(false);
  const [submittingSchedule, setSubmittingSchedule] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  // Publish Modal state
  const [publishingDraft, setPublishingDraft] = useState<SocialPostDraft | null>(
    null
  );
  const [publishAccountId, setPublishAccountId] = useState("");
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [submittingPublish, setSubmittingPublish] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const [busyDraftId, setBusyDraftId] = useState<string | null>(null);

  const metaConnections = useMemo(
    () => extractMarketingConnections(marketingContext),
    [marketingContext]
  );
  const metaAdsConn = useMemo(
    () => metaConnections.find((c) => c.provider === "META_ADS") ?? null,
    [metaConnections]
  );
  const metaSocialConn = useMemo(
    () => metaConnections.find((c) => c.provider === "META_SOCIAL") ?? null,
    [metaConnections]
  );

  const calendarRange = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() + weekOffset * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    end.setHours(23, 59, 59, 999);
    return {
      start,
      end,
      from: formatIsoWithLocalOffset(start),
      to: formatIsoWithLocalOffset(end),
    };
  }, [weekOffset]);

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const list = await getSocialAccounts();
      setAccounts(list);
    } catch (err) {
      setAccountsError(normalizeMarketingApiError(err));
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const loadDrafts = useCallback(async () => {
    setDraftsLoading(true);
    setDraftsError(null);
    setDraftsWarning(null);
    try {
      const { drafts: list, warningMessage } =
        await getSocialPostDraftsWithWarnings({
          platform: platformFilter !== "ALL" ? platformFilter : undefined,
          status: statusFilter !== "ALL" ? statusFilter : undefined,
          campaignId: campaignFilter !== "ALL" ? campaignFilter : undefined,
        });
      setDrafts(list);
      if (warningMessage) {
        setDraftsWarning(warningMessage);
        notify("error", warningMessage);
      }
    } catch (err) {
      const norm = normalizeMarketingApiError(err);
      setDraftsError(norm);
      notify("error", norm.message);
    } finally {
      setDraftsLoading(false);
    }
  }, [platformFilter, statusFilter, campaignFilter, notify]);

  const loadCalendar = useCallback(async () => {
    setCalendarLoading(true);
    setCalendarError(null);
    setCalendarWarning(null);
    try {
      const calPlatform: "FACEBOOK" | "INSTAGRAM" | undefined =
        platformFilter.toUpperCase() === "FACEBOOK"
          ? "FACEBOOK"
          : platformFilter.toUpperCase() === "INSTAGRAM"
          ? "INSTAGRAM"
          : undefined;
      const res = await getSocialCalendar({
        from: calendarRange.from,
        to: calendarRange.to,
        timezone: browserTimezone,
        status: statusFilter !== "ALL" ? statusFilter : undefined,
        platform: calPlatform,
      });
      setCalendarItems(res.data);
      if (res.warningMessage) {
        setCalendarWarning(res.warningMessage);
        notify("error", res.warningMessage);
      }
    } catch (err) {
      const norm = normalizeMarketingApiError(err);
      setCalendarError(norm);
      notify("error", norm.message);
    } finally {
      setCalendarLoading(false);
    }
  }, [
    calendarRange.from,
    calendarRange.to,
    browserTimezone,
    statusFilter,
    platformFilter,
    notify,
  ]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    if (viewMode === "list") {
      loadDrafts();
    } else {
      loadCalendar();
    }
  }, [viewMode, loadDrafts, loadCalendar]);

  const refreshActiveView = () => {
    loadAccounts();
    if (viewMode === "list") loadDrafts();
    else loadCalendar();
  };

  // Composer Handlers
  const openCreateComposer = () => {
    setEditingDraft(null);
    setComposerError(null);
    setComposerForm({
      platform: "Instagram",
      objective: "BRAND_AWARENESS",
      title: "",
      headline: "",
      copy: "",
      cta: "Learn More",
      hashtagsText: "",
      suggestedCreativeBrief: "",
      campaignId: "",
      mediaUrlsText: "",
      linkUrl: "",
    });
    setComposerOpen(true);
  };

  const openEditComposer = (draft: SocialPostDraft) => {
    setEditingDraft(draft);
    setComposerError(null);
    setComposerForm({
      platform: draft.platform || "Instagram",
      objective: draft.objective || "BRAND_AWARENESS",
      title: draft.title || "",
      headline: draft.headline || "",
      copy: draft.copy || "",
      cta: draft.cta || "Learn More",
      hashtagsText: (draft.hashtags || []).join(" "),
      suggestedCreativeBrief: draft.suggestedCreativeBrief || "",
      campaignId: draft.campaignId || "",
      mediaUrlsText: (draft.mediaUrls || []).join("\n"),
      linkUrl: draft.linkUrl || "",
    });
    setComposerOpen(true);
  };

  const handleSaveComposer = async (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError(null);
    const mediaUrls = composerForm.mediaUrlsText
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);
    const linkUrl = composerForm.linkUrl.trim() || undefined;

    // Pre-save client validation so errors pop up before saving
    const precheck = CreateSocialDraftPayloadSchema.safeParse({
      platform: composerForm.platform,
      objective: composerForm.objective,
      title: composerForm.title.trim(),
      headline: composerForm.headline.trim() || undefined,
      copy: composerForm.copy.trim(),
      cta: composerForm.cta.trim(),
      hashtags: normalizeHashtags(composerForm.hashtagsText),
      suggestedCreativeBrief: composerForm.suggestedCreativeBrief.trim(),
      campaignId: composerForm.campaignId || null,
      source: "MANUAL",
      status: "DRAFT",
      mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
      linkUrl: linkUrl ?? null,
    });

    if (!precheck.success) {
      const msg = precheck.error.issues
        .map((i) => i.message)
        .join(" ");
      setComposerError(msg);
      notify("error", msg);
      return;
    }

    setSavingComposer(true);
    try {
      if (editingDraft) {
        const updated = await updateSocialPostDraft(editingDraft.id, {
          platform: precheck.data.platform,
          objective: precheck.data.objective,
          title: precheck.data.title,
          headline: precheck.data.headline,
          copy: precheck.data.copy,
          cta: precheck.data.cta,
          hashtags: precheck.data.hashtags,
          suggestedCreativeBrief: precheck.data.suggestedCreativeBrief,
          campaignId: precheck.data.campaignId,
          mediaUrls: precheck.data.mediaUrls,
          linkUrl: precheck.data.linkUrl,
        });
        setDrafts((prev) =>
          prev.map((d) => (d.id === updated.id ? updated : d))
        );
        setDraftsWarning(null);
        notify("success", "Social draft updated.");
      } else {
        const created = await createSocialPostDraft({
          platform: precheck.data.platform,
          objective: precheck.data.objective,
          title: precheck.data.title,
          headline: precheck.data.headline,
          copy: precheck.data.copy,
          cta: precheck.data.cta,
          hashtags: precheck.data.hashtags,
          suggestedCreativeBrief: precheck.data.suggestedCreativeBrief,
          campaignId: precheck.data.campaignId,
          source: "MANUAL",
          mediaUrls: precheck.data.mediaUrls,
          linkUrl: precheck.data.linkUrl,
        });
        setDrafts((prev) => [created, ...prev]);
        setDraftsWarning(null);
        notify("success", "Social draft saved (DRAFT status).");
      }
      setComposerOpen(false);
    } catch (err) {
      const norm = normalizeMarketingApiError(err);
      setComposerError(norm.message);
      setDraftsWarning(norm.message);
      notify("error", norm.message);
    } finally {
      setSavingComposer(false);
    }
  };

  // Schedule Handlers
  const openScheduleModal = (draft: SocialPostDraft) => {
    setSchedulingDraft(draft);
    const defaultAcct =
      accounts.find((a) => a.accountId === draft.targetAccountId) ??
      accounts.find((a) => a.enabled) ??
      accounts[0];
    setScheduleAccountId(defaultAcct?.accountId || "");
    setScheduleDatetime(
      toDatetimeLocalValue(new Date(Date.now() + 60 * 60 * 1000))
    );
    setScheduleTimezone(browserTimezone);
    setScheduleConfirm(false);
    setScheduleError(null);
  };

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingDraft) return;
    const selectedAcct = accounts.find((a) => a.accountId === scheduleAccountId);
    if (!selectedAcct) {
      setScheduleError("Please select a connected Facebook Page or Instagram account.");
      return;
    }
    const parsedDate = new Date(scheduleDatetime);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() < Date.now() + 5 * 60 * 1000) {
      setScheduleError("Scheduled time must be at least 5 minutes in the future.");
      return;
    }
    if (!scheduleConfirm) {
      setScheduleError("Please confirm scheduling this post for publishing.");
      return;
    }

    setSubmittingSchedule(true);
    setScheduleError(null);
    try {
      const updated = await scheduleSocialDraft(
        schedulingDraft.id,
        {
          integrationId: selectedAcct.integrationId,
          targetAccountId: selectedAcct.accountId,
          targetPlatform: selectedAcct.platform as SocialTargetPlatform,
          scheduledAt: formatIsoWithLocalOffset(parsedDate),
          timezone: scheduleTimezone.trim() || browserTimezone,
          confirmPublish: true,
        },
        createIdempotencyKey("sched")
      );
      setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      if (viewMode === "calendar") loadCalendar();
      setSchedulingDraft(null);
      notify("success", "Post scheduled.");
    } catch (err) {
      setScheduleError(normalizeMarketingApiError(err).message);
    } finally {
      setSubmittingSchedule(false);
    }
  };

  const handleUnschedule = async (draft: SocialPostDraft) => {
    const ok = await requestConfirmation({
      title: "Unschedule Post",
      message: `Return "${draft.title}" to DRAFT status?`,
      confirmText: "Unschedule",
      variant: "warning",
    });
    if (!ok) return;

    setBusyDraftId(draft.id);
    try {
      const updated = await unscheduleSocialDraft(
        draft.id,
        createIdempotencyKey("unsched")
      );
      setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      if (viewMode === "calendar") loadCalendar();
      notify("success", "Post returned to DRAFT status.");
    } catch (err) {
      notify("error", normalizeMarketingApiError(err).message);
    } finally {
      setBusyDraftId(null);
    }
  };

  // Publish Handlers
  const openPublishModal = (draft: SocialPostDraft) => {
    setPublishingDraft(draft);
    const defaultAcct =
      accounts.find((a) => a.accountId === draft.targetAccountId) ??
      accounts.find((a) => a.enabled) ??
      accounts[0];
    setPublishAccountId(defaultAcct?.accountId || "");
    setPublishConfirm(false);
    setPublishError(null);
  };

  const handleConfirmPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!publishingDraft) return;
    if (!publishConfirm) {
      setPublishError("Explicit publish confirmation is required.");
      return;
    }
    const selectedAcct = accounts.find((a) => a.accountId === publishAccountId);
    if (!selectedAcct && !publishingDraft.targetAccountId) {
      setPublishError("Select a connected target account before publishing.");
      return;
    }

    setSubmittingPublish(true);
    setPublishError(null);
    try {
      const result = await publishSocialDraft(
        publishingDraft.id,
        {
          integrationId:
            selectedAcct?.integrationId ?? publishingDraft.integrationId ?? undefined,
          targetAccountId:
            selectedAcct?.accountId ?? publishingDraft.targetAccountId ?? undefined,
          targetPlatform:
            (selectedAcct?.platform as SocialTargetPlatform | undefined) ??
            publishingDraft.targetPlatform ??
            undefined,
          confirmPublish: true,
        },
        createIdempotencyKey("pub")
      );

      setDrafts((prev) =>
        prev.map((d) => (d.id === result.post.id ? result.post : d))
      );
      if (viewMode === "calendar") loadCalendar();

      if (result.published) {
        setPublishingDraft(null);
        notify("success", "Post published successfully.");
      } else {
        setPublishError(
          `${result.error?.code || "PUBLISH_FAILED"}: ${
            result.error?.message || "Publish failed; post was not retried."
          }`
        );
      }
    } catch (err) {
      setPublishError(normalizeMarketingApiError(err).message);
    } finally {
      setSubmittingPublish(false);
    }
  };

  const handleDelete = async (draft: SocialPostDraft) => {
    if (!canDeleteSocialDraft(draft)) return;
    const ok = await requestConfirmation({
      title: "Delete Social Draft",
      message: `Delete "${draft.title}"? This action cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;

    setBusyDraftId(draft.id);
    try {
      await deleteSocialPostDraft(draft.id);
      setDrafts((prev) => prev.filter((d) => d.id !== draft.id));
      setCalendarItems((prev) => prev.filter((d) => d.id !== draft.id));
      notify("success", "Social draft deleted.");
    } catch (err) {
      notify("error", normalizeMarketingApiError(err).message);
    } finally {
      setBusyDraftId(null);
    }
  };

  const renderPostActions = (draft: SocialPostDraft) => {
    const isBusy = busyDraftId === draft.id;
    const deletable = canDeleteDraft && canDeleteSocialDraft(draft);

    return (
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
        {canUpdateDraft && canEditSocialDraft(draft.status) && (
          <button
            type="button"
            onClick={() => openEditComposer(draft)}
            disabled={isBusy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Pencil size={12} /> Edit
          </button>
        )}

        {canUpdateDraft && canScheduleSocialDraft(draft.status) && (
          <button
            type="button"
            onClick={() => openScheduleModal(draft)}
            disabled={isBusy || accounts.length === 0}
            title={
              accounts.length === 0
                ? "Connect a Facebook Page or Instagram account in Integrations first."
                : "Schedule this post"
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50/70 text-xs font-semibold text-blue-700 hover:bg-blue-100/70 disabled:opacity-50"
          >
            <Clock size={12} /> Schedule
          </button>
        )}

        {canUpdateDraft && canUnscheduleSocialDraft(draft.status) && (
          <button
            type="button"
            onClick={() => handleUnschedule(draft)}
            disabled={isBusy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50/70 text-xs font-semibold text-amber-800 hover:bg-amber-100/70 disabled:opacity-50"
          >
            <RotateCcw size={12} /> Unschedule
          </button>
        )}

        {canUpdateDraft && canPublishSocialDraft(draft.status) && (
          <button
            type="button"
            onClick={() => openPublishModal(draft)}
            disabled={isBusy || (accounts.length === 0 && !draft.targetAccountId)}
            title={
              accounts.length === 0 && !draft.targetAccountId
                ? "Connect a Facebook Page or Instagram account in Integrations first."
                : "Explicitly confirm and publish now"
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700 disabled:opacity-50"
          >
            <Send size={12} /> Publish Now
          </button>
        )}

        {canDeleteDraft && (
          <button
            type="button"
            onClick={() => handleDelete(draft)}
            disabled={isBusy || !deletable}
            title={
              deletable
                ? "Delete draft"
                : "Cannot delete SCHEDULED, PUBLISHING, PUBLISHED, or uncertain FAILED posts."
            }
            className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 size={12} /> Delete
          </button>
        )}
      </div>
    );
  };

  return (
    <section className="space-y-6" aria-label="Social Media Workspace">
      {/* Header & Composer Entry Point */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Share2 size={18} className="text-purple-600" />
            <h2 className="text-base font-bold text-gray-900">Social Media</h2>
            <span
              className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                accounts.length > 0
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-amber-50 border-amber-200 text-amber-800"
              }`}
            >
              {accounts.length > 0
                ? `${accounts.length} Social ${
                    accounts.length === 1 ? "Account" : "Accounts"
                  } Connected`
                : "No Social Accounts Connected"}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Manage connected Pages &amp; Instagram accounts, draft posts, schedule in local timezone, and publish with explicit confirmation.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={refreshActiveView}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw size={13} /> Refresh
          </button>

          {canCreateDraft && (
            <button
              type="button"
              onClick={openCreateComposer}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-semibold shadow-sm hover:opacity-95"
            >
              <Plus size={14} /> New Social Post
            </button>
          )}
        </div>
      </div>

      {/* Connected-Account Status */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-gray-900">
              Connected Social Accounts
            </h3>
            <p className="text-xs text-gray-500">
              Live Facebook Pages &amp; Instagram professional accounts from{" "}
              <code className="text-[11px] bg-gray-100 px-1.5 py-0.5 rounded">
                GET /marketing/social/accounts
              </code>
              .
            </p>
          </div>
          <div className="flex items-center gap-3">
            {metaAdsConn && (
              <button
                type="button"
                onClick={onSwitchToMetaAds}
                className="text-xs font-medium text-gray-600 hover:text-gray-900 underline"
              >
                Meta Ads ({metaAdsConn.state.replace(/_/g, " ")})
              </button>
            )}
            <Link
              href="/integrations"
              className="text-xs font-semibold text-purple-700 hover:underline"
            >
              Connect META_SOCIAL in Integrations
            </Link>
          </div>
        </div>

        {contextError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
          >
            Context warning ({contextError.code}): {contextError.message}
          </div>
        )}

        {metaSocialConn &&
          (metaSocialConn.state === "REAUTH_REQUIRED" ||
            metaSocialConn.state === "ERROR") && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800 flex items-center justify-between gap-2"
            >
              <span>
                Meta Social connection requires attention (
                {metaSocialConn.state.replace(/_/g, " ")}):{" "}
                {metaSocialConn.reauthReason ||
                  metaSocialConn.lastError ||
                  "Reconnect in Integrations."}
              </span>
              <Link href="/integrations" className="font-semibold underline shrink-0">
                Reconnect
              </Link>
            </div>
          )}

        {accountsLoading || contextLoading ? (
          <Skeleton variant="text" count={2} />
        ) : accountsError ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center gap-2"
          >
            <AlertCircle size={15} className="shrink-0" />
            <span>{accountsError.message}</span>
          </div>
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={Share2}
            title="No Facebook Pages or Instagram accounts connected"
            description="Connect the META_SOCIAL provider in Integrations to schedule and publish posts."
            button={
              <Link
                href="/integrations"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700"
              >
                Open Integrations
              </Link>
            }
            className="py-6"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {accounts.map((acct) => (
              <div
                key={`${acct.integrationId}-${acct.accountId}`}
                className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-gray-900 truncate">
                    {acct.name || acct.pageName || acct.username || acct.accountId}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      acct.enabled && acct.status === "ACTIVE"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-gray-100 text-gray-600 border-gray-200"
                    }`}
                  >
                    {acct.platform} • {acct.status}
                  </span>
                </div>
                {acct.username && (
                  <p className="text-[11px] text-gray-500">@{acct.username}</p>
                )}
                {acct.missingPermissions && acct.missingPermissions.length > 0 && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
                    Missing scopes: {acct.missingPermissions.join(", ")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* View & Filter Controls + Content List / Calendar View */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="inline-flex rounded-xl border border-gray-200 p-1 bg-gray-50">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === "list"
                  ? "bg-white text-purple-700 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <List size={14} />
              Content List
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              aria-pressed={viewMode === "calendar"}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === "calendar"
                  ? "bg-white text-purple-700 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <CalendarIcon size={14} />
              Calendar View
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Filter by platform"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 bg-white focus:outline-none focus:border-purple-500"
            >
              <option value="ALL">All Platforms</option>
              {MARKETING_PLATFORMS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 bg-white focus:outline-none focus:border-purple-500"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PUBLISHING">Publishing</option>
              <option value="PUBLISHED">Published</option>
              <option value="FAILED">Failed</option>
            </select>

            {viewMode === "list" && campaigns.length > 0 && (
              <select
                aria-label="Filter by campaign"
                value={campaignFilter}
                onChange={(e) => setCampaignFilter(e.target.value)}
                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 bg-white focus:outline-none focus:border-purple-500"
              >
                <option value="ALL">All Campaigns</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* LIST VIEW */}
        {viewMode === "list" ? (
          draftsLoading ? (
            <Skeleton variant="card" count={2} />
          ) : (
            <div className="space-y-4">
              {(draftsError || draftsWarning) && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{draftsError?.message || draftsWarning}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftsError(null);
                      setDraftsWarning(null);
                    }}
                    className="p-1 rounded-lg hover:bg-red-100 text-red-700"
                    aria-label="Dismiss draft error"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {drafts.length === 0 ? (
                <EmptyState
                  icon={Share2}
                  title="No social posts found"
                  description="Create a new social draft or adjust your filters."
                  button={
                    canCreateDraft ? (
                      <button
                        type="button"
                        onClick={openCreateComposer}
                        className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700"
                      >
                        New Social Post
                      </button>
                    ) : undefined
                  }
                  className="py-8"
                />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {drafts.map((draft) => (
                    <article
                      key={draft.id}
                      className="rounded-2xl border border-gray-200/80 bg-gray-50/40 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 text-[11px] font-semibold">
                              {draft.targetPlatform || draft.platform}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                                STATUS_BADGE_STYLES[draft.status]
                              }`}
                            >
                              {draft.status}
                            </span>
                          </div>
                          {draft.scheduledAt && (
                            <span className="text-[11px] text-gray-500">
                              {new Date(draft.scheduledAt).toLocaleString()}
                              {draft.timezone ? ` (${draft.timezone})` : ""}
                            </span>
                          )}
                        </div>

                        <h4 className="text-sm font-bold text-gray-900">
                          {draft.title}
                        </h4>
                        <p className="text-xs text-gray-700 whitespace-pre-line line-clamp-4">
                          {draft.copy}
                        </p>

                        {draft.hashtags && draft.hashtags.length > 0 && (
                          <p className="text-[11px] text-purple-700">
                            {draft.hashtags.join(" ")}
                          </p>
                        )}

                        {draft.status === "PUBLISHED" && draft.externalPostUrl && (
                          <a
                            href={draft.externalPostUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            View Published Post <ExternalLink size={12} />
                          </a>
                        )}

                        {draft.status === "FAILED" && draft.lastError && (
                          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 flex items-start gap-1.5">
                            <ShieldAlert size={13} className="shrink-0 mt-0.5" />
                            <span>
                              <strong>{draft.lastErrorCode || "ERROR"}:</strong>{" "}
                              {draft.lastError}
                            </span>
                          </div>
                        )}
                      </div>

                      {renderPostActions(draft)}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )
        ) : (
          /* CALENDAR VIEW */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWeekOffset((w) => w - 1)}
                  className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50"
                  aria-label="Previous 7 days"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="text-xs font-semibold text-gray-800">
                  {calendarRange.start.toLocaleDateString()} –{" "}
                  {calendarRange.end.toLocaleDateString()} ({browserTimezone})
                </span>
                <button
                  type="button"
                  onClick={() => setWeekOffset((w) => w + 1)}
                  className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-50"
                  aria-label="Next 7 days"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
              {weekOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
                  className="text-xs font-semibold text-purple-700 hover:underline"
                >
                  Jump to Current Week
                </button>
              )}
            </div>

            {(calendarError || calendarWarning) && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{calendarError?.message || calendarWarning}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCalendarError(null);
                    setCalendarWarning(null);
                  }}
                  className="p-1 rounded-lg hover:bg-red-100 text-red-700"
                  aria-label="Dismiss calendar error"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {calendarLoading ? (
              <Skeleton variant="table" count={1} />
            ) : calendarItems.length === 0 ? (
              <EmptyState
                icon={CalendarIcon}
                title="No social posts in this date range"
                description="Schedule a draft or move to another week to view scheduled and published posts."
                className="py-8"
              />
            ) : (
              <div className="space-y-3">
                {calendarItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-gray-200 bg-gray-50/60 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-900">
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 text-[11px] font-semibold">
                          {item.targetPlatform || item.platform}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                            STATUS_BADGE_STYLES[item.status]
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-gray-600">
                        {item.scheduledLocalTime ||
                          (item.scheduledAt
                            ? new Date(item.scheduledAt).toLocaleString()
                            : "Unscheduled")}{" "}
                        ({item.displayTimezone || item.timezone || browserTimezone})
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 line-clamp-2">
                      {item.copy}
                    </p>
                    {renderPostActions(item)}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* COMPOSER / EDIT MODAL */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingDraft ? "Edit Social Draft" : "New Social Post"}
        >
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between sticky top-0 bg-white z-10 pb-3 border-b border-gray-100">
              <h3 className="text-base font-bold text-gray-900">
                {editingDraft ? "Edit Social Draft" : "New Social Post (DRAFT)"}
              </h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1 rounded-lg hover:bg-gray-100"
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {composerError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {composerError}
              </div>
            )}

            <form onSubmit={handleSaveComposer} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Platform
                  </label>
                  <select
                    value={composerForm.platform}
                    onChange={(e) =>
                      setComposerForm({ ...composerForm, platform: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                  >
                    {MARKETING_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Objective
                  </label>
                  <select
                    value={composerForm.objective}
                    onChange={(e) =>
                      setComposerForm({ ...composerForm, objective: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                  >
                    {MARKETING_GOALS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={composerForm.title}
                  onChange={(e) =>
                    setComposerForm({ ...composerForm, title: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Post Copy *
                </label>
                <textarea
                  rows={4}
                  required
                  value={composerForm.copy}
                  onChange={(e) =>
                    setComposerForm({ ...composerForm, copy: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Call to Action *
                  </label>
                  <input
                    type="text"
                    required
                    value={composerForm.cta}
                    onChange={(e) =>
                      setComposerForm({ ...composerForm, cta: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Hashtags
                  </label>
                  <input
                    type="text"
                    placeholder="#marketing #launch"
                    value={composerForm.hashtagsText}
                    onChange={(e) =>
                      setComposerForm({
                        ...composerForm,
                        hashtagsText: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Creative Brief *
                </label>
                <input
                  type="text"
                  required
                  value={composerForm.suggestedCreativeBrief}
                  onChange={(e) =>
                    setComposerForm({
                      ...composerForm,
                      suggestedCreativeBrief: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Media URLs (one per line, optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="https://example.com/image.jpg"
                  value={composerForm.mediaUrlsText}
                  onChange={(e) =>
                    setComposerForm({
                      ...composerForm,
                      mediaUrlsText: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Link URL (optional)
                </label>
                <input
                  type="url"
                  placeholder="https://example.com"
                  value={composerForm.linkUrl}
                  onChange={(e) =>
                    setComposerForm({ ...composerForm, linkUrl: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingComposer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700 disabled:opacity-50"
                >
                  {savingComposer && <Loader2 size={13} className="animate-spin" />}
                  {editingDraft ? "Save Changes" : "Save as DRAFT"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE MODAL */}
      {schedulingDraft && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Schedule Social Post"
        >
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                Schedule Post
              </h3>
              <button
                type="button"
                onClick={() => setSchedulingDraft(null)}
                className="p-1 rounded-lg hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>

            {scheduleError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {scheduleError}
              </div>
            )}

            <form onSubmit={handleConfirmSchedule} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Target Account *
                </label>
                <select
                  value={scheduleAccountId}
                  onChange={(e) => setScheduleAccountId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                >
                  {accounts.map((a) => (
                    <option key={a.accountId} value={a.accountId}>
                      {a.platform}: {a.name || a.pageName || a.username || a.accountId}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Scheduled Date &amp; Time (min 5 min ahead) *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={scheduleDatetime}
                  onChange={(e) => setScheduleDatetime(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  IANA Timezone *
                </label>
                <input
                  type="text"
                  required
                  value={scheduleTimezone}
                  onChange={(e) => setScheduleTimezone(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <label className="flex items-start gap-2 text-xs text-gray-700 pt-1">
                <input
                  type="checkbox"
                  checked={scheduleConfirm}
                  onChange={(e) => setScheduleConfirm(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I confirm scheduling &quot;{schedulingDraft.title}&quot; for publishing at the selected time.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSchedulingDraft(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSchedule}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                >
                  {submittingSchedule && (
                    <Loader2 size={13} className="animate-spin" />
                  )}
                  Confirm Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PUBLISH NOW MODAL */}
      {publishingDraft && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Publish Social Post"
        >
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                Publish Post Now
              </h3>
              <button
                type="button"
                onClick={() => setPublishingDraft(null)}
                className="p-1 rounded-lg hover:bg-gray-100"
              >
                <X size={16} />
              </button>
            </div>

            {publishError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {publishError}
              </div>
            )}

            <form onSubmit={handleConfirmPublish} className="space-y-3">
              {accounts.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Target Account
                  </label>
                  <select
                    value={publishAccountId}
                    onChange={(e) => setPublishAccountId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs"
                  >
                    {accounts.map((a) => (
                      <option key={a.accountId} value={a.accountId}>
                        {a.platform}: {a.name || a.pageName || a.username || a.accountId}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <label className="flex items-start gap-2 text-xs text-gray-700">
                <input
                  type="checkbox"
                  checked={publishConfirm}
                  onChange={(e) => setPublishConfirm(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I explicitly approve publishing &quot;{publishingDraft.title}&quot; live to the selected social account now.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPublishingDraft(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPublish}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-semibold hover:bg-purple-700 disabled:opacity-50"
                >
                  {submittingPublish && (
                    <Loader2 size={13} className="animate-spin" />
                  )}
                  Publish Now
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
