"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Hash,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  Unplug,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useRBAC } from "@/hooks/useRBAC";
import { resolveIntegrationUiPermissions } from "@/lib/utils/integrationPermissions";
import {
  autoSelectSlackDefaultChannelApi,
  connectOAuthApi,
  deleteIntegrationApi,
  deleteSlackUserMappingApi,
  getSlackActivityApi,
  getSlackChannelsApi,
  getSlackOrganizationUsersApi,
  getSlackOverviewApi,
  getSlackUserMappingsApi,
  getSlackUsersApi,
  sendSlackMessageApi,
  updateSlackPreferencesApi,
  upsertSlackUserMappingApi,
  type SlackActivityItem,
  type SlackChannelItem,
  type SlackUserItem,
  type SlackUserMappingItem,
  type SlackWebhookEventItem,
  type SlackWorkspaceOverview,
  type ZyorisOrgUserItem,
} from "@/lib/api/integrationsApi";

type SlackTab = "channels" | "mappings" | "activity";

const EVENT_LABELS: Record<string, string> = {
  "lead.created": "New Lead Created",
  "lead.updated": "Lead Updated",
  "lead.assigned": "Lead Assigned",
  "contact.created": "New Contact Created",
  "company.created": "New Company Created",
  "deal.created": "New Deal Created",
  "deal.stage_changed": "Deal Stage Changed",
  "deal.won": "Deal Won",
  "deal.lost": "Deal Lost",
  "payment.received": "Payment Received (Captured)",
  "payment.authorized": "Payment Authorized (Awaiting Capture)",
  "payment.failed": "Payment Failed",
  "refund.initiated": "Refund Initiated",
  "refund.completed": "Refund Completed",
  "invoice.created": "Invoice Created",
  "zoho.sync_failed": "Zoho Sync Failure",
  "sync.partial_failure": "Partial Sync Failure",
  "sync.completed": "Sync Updates & Recovery",
  "integration.disconnected": "Integration Disconnected",
  "system.error": "Critical Integration Error",
  "automation.notification": "Workflow Notification",
  "automation.reminder": "Workflow Reminder",
};

export function SlackIntegrationDashboard() {
  const searchParams = useSearchParams();
  const integrationIdParam = searchParams.get("integrationId") || undefined;

  const { user, userPermissions } = useAuth();
  const { hasPermission } = useRBAC();
  const { canView, canCreate, canUpdate, canDelete } =
    resolveIntegrationUiPermissions({
      role: user?.role,
      userPermissions,
      hasPermission,
    });

  const [activeTab, setActiveTab] = useState<SlackTab>("channels");
  const [overview, setOverview] = useState<SlackWorkspaceOverview | null>(null);
  const [channels, setChannels] = useState<SlackChannelItem[]>([]);
  const [privateChannelsAccessible, setPrivateChannelsAccessible] = useState(true);
  const [slackUsers, setSlackUsers] = useState<SlackUserItem[]>([]);
  const [orgUsers, setOrgUsers] = useState<ZyorisOrgUserItem[]>([]);
  const [mappings, setMappings] = useState<SlackUserMappingItem[]>([]);
  const [activities, setActivities] = useState<SlackActivityItem[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<SlackWebhookEventItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [isAutoSelecting, setIsAutoSelecting] = useState(false);
  const [isSendingMsg, setIsSendingMsg] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [selectedChannelId, setSelectedChannelId] = useState<string>("");
  const [enabledEvents, setEnabledEvents] = useState<string[]>([]);
  const [testMessageText, setTestMessageText] = useState("");
  const [selectedSlackUserId, setSelectedSlackUserId] = useState("");
  const [targetZyorisUserId, setTargetZyorisUserId] = useState(user?.id || "");

  useEffect(() => {
    if (user?.id && !targetZyorisUserId) {
      setTargetZyorisUserId(user.id);
    }
  }, [user?.id, targetZyorisUserId]);

  const loadAll = useCallback(
    async (silent = false) => {
      if (!canView) {
        setIsLoading(false);
        return;
      }
      if (!silent) setIsLoading(true);
      else setIsRefreshing(true);
      setErrorMsg(null);

      try {
        const ov = await getSlackOverviewApi(integrationIdParam);
        setOverview(ov);
        setSelectedChannelId(ov.workspace?.defaultChannelId || "");
        setEnabledEvents(
          ov.workspace?.notificationPreferences?.enabledEvents ??
            ov.availableEvents ??
            []
        );

        const [chRes, usrRes, orgUsrRes, mapRes, actRes] = await Promise.allSettled([
          getSlackChannelsApi(ov.integrationId),
          getSlackUsersApi(ov.integrationId),
          getSlackOrganizationUsersApi(ov.integrationId),
          getSlackUserMappingsApi(ov.integrationId),
          getSlackActivityApi(ov.integrationId),
        ]);

        if (chRes.status === "fulfilled") {
          setChannels(chRes.value.channels || []);
          setPrivateChannelsAccessible(chRes.value.privateChannelsAccessible);
        }
        if (usrRes.status === "fulfilled") {
          setSlackUsers(usrRes.value.users || []);
        }
        if (orgUsrRes.status === "fulfilled") {
          setOrgUsers(orgUsrRes.value.users || []);
        }
        if (mapRes.status === "fulfilled") {
          setMappings(mapRes.value.mappings || []);
        }
        if (actRes.status === "fulfilled") {
          setActivities(actRes.value.activities || []);
          setWebhookEvents(actRes.value.webhookEvents || []);
        }
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 404) {
          setOverview(null);
        } else {
          setErrorMsg(
            err?.response?.data?.message ||
              err?.message ||
              "Failed to load Slack integration details."
          );
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [canView, integrationIdParam]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleConnectSlack = async () => {
    setIsConnecting(true);
    setErrorMsg(null);
    try {
      const res = await connectOAuthApi("SLACK", {
        returnTo: "/integrations/slack",
      });
      const authUrl = res.authorizationUrl || res.authUrl || res.url;
      if (!authUrl) {
        throw new Error("Slack OAuth authorization URL was not returned.");
      }
      window.location.href = authUrl;
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to initiate Slack OAuth connection."
      );
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!overview?.integrationId) return;
    setIsDisconnecting(true);
    setErrorMsg(null);
    try {
      await deleteIntegrationApi(overview.integrationId);
      setOverview(null);
      setChannels([]);
      setMappings([]);
      setActivities([]);
      setSuccessMsg("Slack workspace disconnected and token revoked.");
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to disconnect Slack workspace."
      );
    } finally {
      setIsDisconnecting(false);
    }
  };

  const handleAutoSelectChannel = async () => {
    if (!overview?.integrationId) return;
    setIsAutoSelecting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const result = await autoSelectSlackDefaultChannelApi(overview.integrationId);
      if (
        result.status === "auto_selected" ||
        result.status === "replaced" ||
        result.status === "preserved"
      ) {
        const label = result.channelName
          ? `#${result.channelName}`
          : result.channelId || "channel";
        const msg =
          result.status === "preserved"
            ? `Existing default channel ${label} is valid and preserved.`
            : result.status === "replaced"
              ? `Previous default channel was unavailable. Replaced with ${label}.`
              : `Automatically selected ${label} as the default notification channel.`;
        setSuccessMsg(msg);
      } else {
        setErrorMsg(
          result.reason ||
            "No eligible Slack channel was found. Select one manually or invite the bot to a channel and retry."
        );
      }
      await loadAll(true);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to auto-select a default Slack channel."
      );
    } finally {
      setIsAutoSelecting(false);
    }
  };

  const handleSavePreferences = async () => {
    if (!overview?.integrationId) return;
    setIsSavingPrefs(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const chosen = channels.find((c) => c.id === selectedChannelId);
      await updateSlackPreferencesApi(overview.integrationId, {
        defaultChannelId: selectedChannelId || null,
        defaultChannelName: chosen?.name || null,
        notificationPreferences: {
          enabledEvents,
          disabledEvents: (overview.availableEvents || []).filter(
            (e) => !enabledEvents.includes(e)
          ),
        },
      });
      setSuccessMsg("Slack notification channel and event preferences saved.");
      await loadAll(true);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to save Slack preferences."
      );
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview?.integrationId || !selectedChannelId || !testMessageText.trim()) {
      return;
    }
    setIsSendingMsg(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await sendSlackMessageApi(overview.integrationId, {
        channel: selectedChannelId,
        text: testMessageText.trim(),
      });
      setTestMessageText("");
      setSuccessMsg("Message sent to Slack channel.");
      await loadAll(true);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to send message to Slack."
      );
    } finally {
      setIsSendingMsg(false);
    }
  };

  const handleAddMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview?.integrationId || !selectedSlackUserId || !targetZyorisUserId.trim()) {
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const slackUser = slackUsers.find((u) => u.id === selectedSlackUserId);
      await upsertSlackUserMappingApi(overview.integrationId, {
        slackUserId: selectedSlackUserId,
        slackUsername: slackUser?.realName || slackUser?.name,
        slackEmail: slackUser?.email || undefined,
        zyorisUserId: targetZyorisUserId.trim(),
      });
      setSuccessMsg("Slack user mapped to Zyoris account.");
      await loadAll(true);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to save Slack user mapping."
      );
    }
  };

  const handleDeleteMapping = async (mappingId: string) => {
    if (!overview?.integrationId) return;
    setErrorMsg(null);
    try {
      await deleteSlackUserMappingApi(overview.integrationId, mappingId);
      setSuccessMsg("Slack user mapping removed.");
      await loadAll(true);
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to delete Slack user mapping."
      );
    }
  };

  const toggleEvent = (eventKey: string) => {
    setEnabledEvents((prev) =>
      prev.includes(eventKey)
        ? prev.filter((item) => item !== eventKey)
        : [...prev, eventKey]
    );
  };

  const groupedEvents = useMemo(() => {
    const events = overview?.availableEvents ?? [];
    return {
      CRM: events.filter(
        (e) =>
          e.startsWith("lead.") ||
          e.startsWith("contact.") ||
          e.startsWith("company.") ||
          e.startsWith("deal.")
      ),
      Finance: events.filter(
        (e) =>
          e.startsWith("payment.") ||
          e.startsWith("refund.") ||
          e.startsWith("invoice.") ||
          e.startsWith("expense.")
      ),
      IntegrationsAndWorkflows: events.filter(
        (e) =>
          e.startsWith("zoho.") ||
          e.startsWith("integration.") ||
          e.startsWith("sync.") ||
          e.startsWith("system.") ||
          e.startsWith("automation.")
      ),
    };
  }, [overview?.availableEvents]);

  if (!canView) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 flex items-center gap-3 text-amber-800">
          <Shield className="w-5 h-5 shrink-0" />
          <p className="text-sm">
            You do not have permission (`integrations.view`) to view the Slack integration.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[360px]">
        <div className="flex items-center gap-3 text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="text-sm font-medium">Loading Slack workspace...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/integrations"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            aria-label="Back to Integrations"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-lg">
            #
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-slate-900">
                Slack Integration
              </h1>
              {overview ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {overview.status}
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                  Disconnected
                </span>
              )}
            </div>
            <p className="text-sm text-slate-500">
              {overview?.workspace?.teamName
                ? `Connected to ${overview.workspace.teamName} (${overview.workspace.teamId})`
                : "Connect a Slack workspace for real-time Zyoris alerts, slash commands, and interactive actions."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overview ? (
            <>
              <button
                type="button"
                onClick={() => void loadAll(true)}
                disabled={isRefreshing}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
              {canCreate && (
                <button
                  type="button"
                  onClick={handleConnectSlack}
                  disabled={isConnecting}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Link2 className="w-4 h-4" />
                  Reconnect
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={handleDisconnect}
                  disabled={isDisconnecting}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                >
                  <Unplug className="w-4 h-4" />
                  {isDisconnecting ? "Disconnecting..." : "Disconnect"}
                </button>
              )}
            </>
          ) : (
            canCreate && (
              <button
                type="button"
                onClick={handleConnectSlack}
                disabled={isConnecting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                {isConnecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4" />
                )}
                Connect Slack Workspace
              </button>
            )
          )}
        </div>
      </div>

      {/* Feedback banners */}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {overview && !overview.workspace?.defaultChannelId && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5 sm:mt-0" />
            <span>
              No eligible default notification channel is configured yet. Retry automatic
              selection or choose a channel under{" "}
              <strong>Channels &amp; Notifications</strong> and click{" "}
              <strong>Save Preferences</strong> to receive Zyoris alerts in Slack.
            </span>
          </div>
          {canUpdate && (
            <button
              type="button"
              onClick={() => void handleAutoSelectChannel()}
              disabled={isAutoSelecting}
              className="inline-flex items-center justify-center gap-1.5 shrink-0 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
            >
              {isAutoSelecting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {isAutoSelecting ? "Selecting..." : "Retry Auto-Select"}
            </button>
          )}
        </div>
      )}

      {/* Disconnected Empty State */}
      {!overview ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">
              No Slack Workspace Connected
            </h2>
            <p className="text-sm text-slate-500">
              Authorize your organization&apos;s Slack workspace to receive CRM, Finance,
              and Workflow alerts and run `/zyoris` slash commands directly in Slack.
            </p>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={handleConnectSlack}
              disabled={isConnecting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              {isConnecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Link2 className="w-4 h-4" />
              )}
              Connect Slack Workspace
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Overview Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Workspace & Bot</p>
              <p className="mt-1 text-base font-semibold text-slate-900 truncate">
                {overview.workspace?.teamName || overview.name}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Bot: {overview.workspace?.botUserId || "Installed"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Messages Sent</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {overview.stats.messagesSent}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Failed: {overview.stats.failedDeliveries}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Events Received</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {overview.stats.eventsReceived}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Last activity:{" "}
                {overview.workspace?.lastActivityAt
                  ? new Date(overview.workspace.lastActivityAt).toLocaleString()
                  : "—"}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Mapped Users</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">
                {overview.stats.mappedUsers}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                RBAC-verified Slack users
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-slate-200 flex gap-6">
            <button
              type="button"
              onClick={() => setActiveTab("channels")}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === "channels"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Bell className="w-4 h-4" />
              Channels & Notifications
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("mappings")}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === "mappings"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Users className="w-4 h-4" />
              User Mappings ({mappings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("activity")}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${
                activeTab === "activity"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              <Activity className="w-4 h-4" />
              Activity Log ({activities.length})
            </button>
          </div>

          {/* Tab 1: Channels & Preferences */}
          {activeTab === "channels" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Default Notification Channel & Events
                    </h2>
                    <p className="text-xs text-slate-500">
                      Select which channel receives Zyoris alerts and which business
                      events are enabled.
                    </p>
                  </div>
                  {!privateChannelsAccessible && (
                    <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
                      Public channels only (`groups:read` not granted)
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-sm font-medium text-slate-700">
                      Default Notification Channel
                    </label>
                    {overview.workspace?.defaultChannelId && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5">
                        <CheckCircle2 className="w-3 h-3" />
                        Active: #{overview.workspace.defaultChannelName || overview.workspace.defaultChannelId}
                      </span>
                    )}
                  </div>
                  <select
                    value={selectedChannelId}
                    onChange={(e) => setSelectedChannelId(e.target.value)}
                    disabled={!canUpdate}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">Select a Slack channel...</option>
                    {channels.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.isPrivate ? "[Private] " : "#"}
                        {ch.name} ({ch.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-4">
                  {(
                    [
                      ["CRM Events", groupedEvents.CRM],
                      ["Finance & Payment Events", groupedEvents.Finance],
                      [
                        "Integrations & Workflow Events",
                        groupedEvents.IntegrationsAndWorkflows,
                      ],
                    ] as const
                  ).map(([groupTitle, list]) => (
                    <div key={groupTitle} className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {groupTitle}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {list.map((evt) => (
                          <label
                            key={evt}
                            className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={enabledEvents.includes(evt)}
                              onChange={() => toggleEvent(evt)}
                              disabled={!canUpdate}
                              className="rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            <span className="text-xs font-medium text-slate-800">
                              {EVENT_LABELS[evt] || evt}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {canUpdate && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleSavePreferences}
                      disabled={isSavingPrefs}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isSavingPrefs && <Loader2 className="w-4 h-4 animate-spin" />}
                      Save Preferences
                    </button>
                  </div>
                )}
              </div>

              {/* Right Column: Channels List + Test Message */}
              <div className="space-y-6">
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Send Message to Channel
                  </h3>
                  <form onSubmit={handleSendTestMessage} className="space-y-3">
                    <textarea
                      rows={3}
                      value={testMessageText}
                      onChange={(e) => setTestMessageText(e.target.value)}
                      placeholder="Write a message to post to the selected Slack channel..."
                      disabled={!canUpdate || !selectedChannelId}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                    <button
                      type="submit"
                      disabled={
                        !canUpdate ||
                        isSendingMsg ||
                        !selectedChannelId ||
                        !testMessageText.trim()
                      }
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isSendingMsg ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      Send to Slack
                    </button>
                  </form>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Discovered Channels ({channels.length})
                  </h3>
                  {channels.length === 0 ? (
                    <p className="text-xs text-slate-500">No channels returned.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                      {channels.map((ch) => (
                        <li
                          key={ch.id}
                          className="py-2 flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-1.5 font-medium text-slate-800 truncate">
                            {ch.isPrivate ? (
                              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            ) : (
                              <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            {ch.name}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">
                            {ch.id}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: User Mappings */}
          {activeTab === "mappings" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {canUpdate && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <h2 className="text-base font-semibold text-slate-900">
                    Link Slack User to Zyoris
                  </h2>
                  <p className="text-xs text-slate-500">
                    Slash commands and interactive actions require a verified mapping
                    so Zyoris RBAC permissions are enforced.
                  </p>
                  <form onSubmit={handleAddMapping} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Slack User
                      </label>
                      <select
                        value={selectedSlackUserId}
                        onChange={(e) => {
                          const nextSlackId = e.target.value;
                          setSelectedSlackUserId(nextSlackId);
                          const chosen = slackUsers.find((u) => u.id === nextSlackId);
                          if (chosen?.email) {
                            const emailMatch = orgUsers.find(
                              (ou) => ou.email.toLowerCase() === chosen.email!.toLowerCase()
                            );
                            if (emailMatch) {
                              setTargetZyorisUserId(emailMatch.id);
                            }
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select Slack user...</option>
                        {slackUsers.map((u) => {
                          const linked = mappings.some((m) => m.slackUserId === u.id);
                          return (
                            <option key={u.id} value={u.id}>
                              {u.realName || u.name} ({u.email || u.id}){linked ? " [Linked]" : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Zyoris Organization User
                      </label>
                      <select
                        value={targetZyorisUserId}
                        onChange={(e) => setTargetZyorisUserId(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select Zyoris user...</option>
                        {orgUsers.map((ou) => (
                          <option key={ou.id} value={ou.id}>
                            {ou.name ? `${ou.name} (${ou.email})` : ou.email}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={!selectedSlackUserId || !targetZyorisUserId.trim()}
                      className="w-full px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
                    >
                      Save Mapping
                    </button>
                  </form>
                </div>
              )}

              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-semibold text-slate-900 mb-3">
                  Active User Mappings
                </h2>
                {mappings.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No Slack users mapped yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500">
                          <th className="py-2 pr-4">Slack User</th>
                          <th className="py-2 pr-4">Slack ID</th>
                          <th className="py-2 pr-4">Zyoris User ID</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {mappings.map((m) => {
                          const orgUser = orgUsers.find((ou) => ou.id === m.zyorisUserId);
                          return (
                            <tr key={m.id}>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">
                                {m.slackUsername || m.slackEmail || m.slackUserId}
                              </td>
                              <td className="py-2.5 pr-4 font-mono text-xs text-slate-500">
                                {m.slackUserId}
                              </td>
                              <td className="py-2.5 pr-4 text-xs text-slate-700">
                                {orgUser
                                  ? `${orgUser.name || orgUser.email} (${orgUser.email})`
                                  : m.zyorisUserId}
                              </td>
                              <td className="py-2.5 text-right">
                                {canUpdate && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteMapping(m.id)}
                                    className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Remove
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Activity Dashboard */}
          {activeTab === "activity" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Messages, Commands & Actions
                </h2>
                {activities.length === 0 ? (
                  <p className="text-sm text-slate-500">No Slack activity recorded yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                    {activities.map((a) => (
                      <li key={a.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">
                            {a.direction} • {a.activityType}
                            {a.eventType ? ` (${a.eventType})` : ""}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                              a.status === "FAILED"
                                ? "bg-red-50 text-red-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {a.status}
                          </span>
                        </div>
                        {a.summary && (
                          <p className="text-xs text-slate-600">{a.summary}</p>
                        )}
                        {a.errorMessage && (
                          <p className="text-xs text-red-600">{a.errorMessage}</p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          {new Date(a.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Inbound Slack Webhook Events
                </h2>
                {webhookEvents.length === 0 ? (
                  <p className="text-sm text-slate-500">No inbound Slack events received yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                    {webhookEvents.map((ev) => (
                      <li key={ev.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">
                            {ev.eventType}
                          </span>
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                              ev.status === "FAILED"
                                ? "bg-red-50 text-red-700"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {ev.status}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-slate-400">
                          {ev.eventId || ev.id}
                        </p>
                        {ev.errorMessage && (
                          <p className="text-xs text-red-600">{ev.errorMessage}</p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          {new Date(ev.receivedAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
