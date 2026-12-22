"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  Briefcase,
  Building2,
  Calendar,
  CheckSquare,
  Compass,
  CornerDownLeft,
  Database,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Hash,
  IndianRupee,
  Info,
  Loader2,
  Mail,
  Megaphone,
  MessageSquare,
  Phone,
  Plug,
  Search,
  Shield,
  Sparkles,
  StickyNote,
  UserCheck,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRBAC } from "@/hooks/useRBAC";
import {
  ENTITY_LABELS,
  MODULE_LABELS,
  MODULE_ORDER,
  findHighlightParts,
  isSafeInternalRoute,
  mapRecordModuleToCategory,
  universalSearchApi,
  type SearchEntityType,
  type SearchModule,
  type UniversalSearchData,
} from "@/lib/api/universalSearchApi";
import {
  RESULT_CATEGORY_LABELS,
  RESULT_CATEGORY_ORDER,
  searchPlatformNavigation,
  type ResultCategoryKey,
} from "@/lib/search/platformNavigationRegistry";

interface UniversalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement>;
}

interface UnifiedResultItem {
  key: string;
  category: ResultCategoryKey;
  title: string;
  badge: string;
  moduleLabel: string;
  subtitle: string | null;
  snippet: string | null;
  route: string;
  source: "nav" | "record";
  entityType?: SearchEntityType;
}

const DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 2;

function getEntityIcon(item: UnifiedResultItem): LucideIcon {
  if (item.source === "nav") {
    if (item.category === "integrations") return Plug;
    if (item.category === "automation") return Workflow;
    if (item.category === "features") return Sparkles;
    return Compass;
  }
  switch (item.entityType) {
    case "lead":
    case "customer":
    case "contact":
    case "lead_followup":
      return Users;
    case "company":
    case "legal_entity":
      return Building2;
    case "deal":
    case "pipeline":
    case "lead_note":
    case "deal_note":
      return Briefcase;
    case "invoice":
    case "payment":
    case "expense":
    case "quote":
    case "product":
    case "account":
      return IndianRupee;
    case "project":
      return FolderKanban;
    case "task":
    case "task_comment":
    case "reminder":
      return CheckSquare;
    case "employee":
    case "leave_request":
    case "shift":
      return UserCheck;
    case "workspace_page":
    case "workspace_block":
    case "knowledge":
      return FileText;
    case "workspace_database":
      return Database;
    case "note":
      return StickyNote;
    case "document":
      return FileSpreadsheet;
    case "channel":
      return Hash;
    case "message":
    case "whatsapp_conversation":
    case "whatsapp_message":
    case "whatsapp_template":
    case "notification":
      return MessageSquare;
    case "email":
    case "email_template":
      return Mail;
    case "call":
      return Phone;
    case "meeting":
      return Calendar;
    case "campaign":
    case "campaign_template":
    case "social_post_draft":
      return Megaphone;
    case "integration":
    case "synced_record":
      return Plug;
    case "workflow":
      return Workflow;
    case "agent":
      return Bot;
    case "user":
      return Users;
    case "audit_log":
      return Shield;
    default:
      return FileText;
  }
}

function HighlightedText({
  text,
  query,
  className,
}: {
  text: string;
  query: string;
  className?: string;
}) {
  const parts = useMemo(() => findHighlightParts(text, query), [text, query]);
  return (
    <span className={className}>
      {parts.map((part, idx) =>
        part.match ? (
          <mark
            key={idx}
            className="bg-transparent text-text underline decoration-primary/60 decoration-2 underline-offset-2 font-semibold"
          >
            {part.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part.text}</React.Fragment>
        )
      )}
    </span>
  );
}

export function UniversalSearchModal({
  isOpen,
  onClose,
  returnFocusRef,
}: UniversalSearchModalProps) {
  const router = useRouter();
  const { isAdmin, hasAnyPermission } = useRBAC();

  const inputRef = useRef<HTMLInputElement>(null);
  const activeItemRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastRequestKeyRef = useRef<string>("");

  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const [activeModule, setActiveModule] = useState<SearchModule | "ALL">("ALL");
  const [searchData, setSearchData] = useState<UniversalSearchData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [navWarning, setNavWarning] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Focus input on open and restore focus to trigger on close.
  useEffect(() => {
    if (isOpen) {
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 10);
      return () => window.clearTimeout(id);
    }
    abortRef.current?.abort();
    lastRequestKeyRef.current = "";
    setNavWarning(null);
    returnFocusRef?.current?.focus();
  }, [isOpen, returnFocusRef]);

  // Layer A: Instant permission-aware Platform Navigation, Feature & Integration search.
  const navResults = useMemo<UnifiedResultItem[]>(() => {
    if (query.trim().length < MIN_QUERY_LENGTH) return [];
    const matches = searchPlatformNavigation(
      query,
      {
        isAdmin,
        hasAnyPermission: (perms) => hasAnyPermission([...perms]),
      },
      { moduleFilter: activeModule, limit: 12 }
    );
    return matches.map(({ entry }) => ({
      key: `nav:${entry.id}`,
      category: entry.category,
      title: entry.title,
      badge:
        entry.category === "integrations"
          ? "Integration"
          : entry.category === "automation"
            ? "Automation"
            : entry.category === "features"
              ? "Feature"
              : "Page",
      moduleLabel: MODULE_LABELS[entry.module] || entry.module,
      subtitle: entry.description,
      snippet: null,
      route: entry.route,
      source: "nav",
    }));
  }, [query, activeModule, isAdmin, hasAnyPermission]);

  // Layer B: Live backend business record search (GET /api/v1/search).
  const executeSearch = useCallback(
    async (rawQuery: string, mod: SearchModule | "ALL", force = false) => {
      const trimmed = rawQuery.trim();
      if (trimmed.length < MIN_QUERY_LENGTH) {
        abortRef.current?.abort();
        lastRequestKeyRef.current = "";
        setSearchData(null);
        setErrorMsg(null);
        setBackendUnavailable(false);
        setIsLoading(false);
        return;
      }

      const requestKey = `${mod}::${trimmed}`;
      if (!force && requestKey === lastRequestKeyRef.current) {
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastRequestKeyRef.current = requestKey;

      setIsLoading(true);
      setErrorMsg(null);
      setBackendUnavailable(false);
      setNavWarning(null);

      try {
        const data = await universalSearchApi(
          {
            q: trimmed,
            modules: mod === "ALL" ? undefined : [mod],
            limit: 20,
            perTypeLimit: 5,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        setSearchData(data);
        setSelectedIndex(0);
      } catch (err: any) {
        if (
          controller.signal.aborted ||
          err?.name === "CanceledError" ||
          err?.name === "AbortError" ||
          err?.code === "ERR_CANCELED"
        ) {
          return;
        }
        lastRequestKeyRef.current = "";
        const status = err?.response?.status;
        if (status === 404) {
          setBackendUnavailable(true);
          setSearchData(null);
        } else {
          setErrorMsg(
            err?.response?.data?.message ||
              err?.message ||
              "Unable to search live records right now."
          );
          setSearchData(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      void executeSearch(query, activeModule);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen, query, activeModule, executeSearch]);

  // Merge Layer A + Layer B into clean, clearly separated result categories.
  const categorized = useMemo(() => {
    const map = new Map<ResultCategoryKey, UnifiedResultItem[]>();
    const push = (item: UnifiedResultItem) => {
      const list = map.get(item.category);
      if (list) list.push(item);
      else map.set(item.category, [item]);
    };

    for (const navItem of navResults) {
      push(navItem);
    }

    for (const rec of searchData?.results ?? []) {
      push({
        key: `rec:${rec.entityType}:${rec.id}`,
        category: mapRecordModuleToCategory(rec.module),
        title: rec.title,
        badge: ENTITY_LABELS[rec.entityType] || rec.entityType,
        moduleLabel: MODULE_LABELS[rec.module] || rec.module,
        subtitle: rec.subtitle,
        snippet: rec.snippet,
        route: rec.route,
        source: "record",
        entityType: rec.entityType,
      });
    }

    return RESULT_CATEGORY_ORDER.filter((cat) => map.has(cat)).map((cat) => ({
      category: cat,
      label: RESULT_CATEGORY_LABELS[cat],
      items: map.get(cat) || [],
    }));
  }, [navResults, searchData?.results]);

  const flatResults = useMemo(
    () => categorized.flatMap((g) => g.items),
    [categorized]
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, activeModule]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const handleNavigate = useCallback(
    (item: UnifiedResultItem) => {
      if (!isSafeInternalRoute(item.route)) {
        setNavWarning("This result does not have a valid destination page yet.");
        return;
      }
      onClose();
      router.push(item.route);
    },
    [onClose, router]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (flatResults.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(
        (prev) => (prev - 1 + flatResults.length) % flatResults.length
      );
    } else if (e.key === "Enter") {
      const target = flatResults[selectedIndex];
      if (target) {
        e.preventDefault();
        handleNavigate(target);
      }
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    lastRequestKeyRef.current = "";
    setQuery("");
    setSearchData(null);
    setErrorMsg(null);
    setBackendUnavailable(false);
    setNavWarning(null);
    setSelectedIndex(0);
    inputRef.current?.focus();
  };

  const hasPartialFailure =
    Boolean(searchData?.providers) &&
    ((searchData?.providers.failed ?? 0) > 0 ||
      (searchData?.providers.timedOut ?? 0) > 0);

  if (!mounted || !isOpen) return null;

  let runningIndex = 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-start justify-center pt-[10vh] sm:pt-[12vh] px-3 sm:px-4 bg-black/35 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Universal Search"
    >
      <div
        className="w-full max-w-xl rounded-xl border border-border bg-surface shadow-xl overflow-hidden flex flex-col max-h-[72vh]"
        onKeyDown={handleKeyDown}
      >
        {/* Minimal Search Input */}
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-border">
          {isLoading ? (
            <Loader2 size={16} className="shrink-0 animate-spin text-text-muted" />
          ) : (
            <Search size={16} className="shrink-0 text-text-muted" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, integrations, leads, deals, invoices..."
            aria-label="Universal search query"
            className="flex-1 bg-transparent text-sm text-text placeholder:text-text-muted focus:outline-none min-w-0"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="p-1 rounded-md hover:bg-surface-hover text-text-muted hover:text-text transition-colors"
            >
              <X size={14} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="px-1.5 py-0.5 text-[10px] font-medium rounded border border-border text-text-muted hover:text-text hover:bg-surface-hover transition-colors leading-none"
          >
            Esc
          </button>
        </div>

        {/* Subtle Module Scope Strip */}
        <div className="flex items-center gap-1 px-3 py-1.5 border-b border-border overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveModule("ALL")}
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeModule === "ALL"
                ? "bg-surface-hover text-text"
                : "text-text-muted hover:text-text hover:bg-surface-hover/60"
            }`}
          >
            All
          </button>
          {MODULE_ORDER.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => setActiveModule(mod)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                activeModule === mod
                  ? "bg-surface-hover text-text"
                  : "text-text-muted hover:text-text hover:bg-surface-hover/60"
              }`}
            >
              {MODULE_LABELS[mod]}
            </button>
          ))}
        </div>

        {/* Inline Status Notices */}
        {navWarning && (
          <div className="flex items-center gap-2 px-3.5 py-2 border-b border-border bg-background/70 text-[11px] text-text-secondary">
            <AlertTriangle size={13} className="shrink-0 text-warning" />
            <span>{navWarning}</span>
          </div>
        )}

        {backendUnavailable && (
          <div className="flex items-center gap-2 px-3.5 py-2 border-b border-border bg-background/70 text-[11px] text-text-secondary">
            <Info size={13} className="shrink-0 text-text-muted" />
            <span>
              Live record search is unavailable right now — showing pages,
              features, and integrations.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-border bg-background/70 text-[11px] text-text-secondary">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle size={13} className="shrink-0 text-error" />
              <span className="truncate">{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => void executeSearch(query, activeModule, true)}
              className="shrink-0 text-[11px] font-medium text-text hover:underline"
            >
              Retry
            </button>
          </div>
        )}

        {hasPartialFailure && (
          <div className="flex items-center gap-2 px-3.5 py-2 border-b border-border bg-background/70 text-[11px] text-text-secondary">
            <AlertTriangle size={13} className="shrink-0 text-warning" />
            <span>
              Some sources didn&apos;t respond (
              {searchData!.providers.failed + searchData!.providers.timedOut}/
              {searchData!.providers.executed}). Showing available results.
            </span>
          </div>
        )}

        {/* Compact Results List */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-2.5">
          {query.trim().length < MIN_QUERY_LENGTH ? (
            <div className="px-3 py-6 text-center space-y-1">
              <p className="text-xs font-medium text-text-secondary">
                Type at least {MIN_QUERY_LENGTH} characters to search
              </p>
              <p className="text-[11px] text-text-muted">
                Razorpay · Slack · Integrations · Leads · Deals · Invoices ·
                Settings
              </p>
            </div>
          ) : flatResults.length === 0 && isLoading ? (
            <div className="px-3 py-6 flex items-center justify-center gap-2 text-xs text-text-muted">
              <Loader2 size={14} className="animate-spin" />
              <span>Searching...</span>
            </div>
          ) : flatResults.length === 0 ? (
            <div className="px-3 py-6 text-center space-y-1">
              <p className="text-xs font-medium text-text-secondary">
                No results for &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="text-[11px] text-text-muted">
                Try another keyword or select All modules.
              </p>
            </div>
          ) : (
            categorized.map((group) => (
              <section key={group.category} className="space-y-0.5">
                <div className="flex items-center justify-between px-2.5 pt-1 pb-0.5">
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                    {group.label}
                  </h3>
                  <span className="text-[10px] text-text-muted">
                    {group.items.length}
                  </span>
                </div>
                {group.items.map((item) => {
                  const currentIndex = runningIndex++;
                  const isActive = currentIndex === selectedIndex;
                  const Icon = getEntityIcon(item);

                  return (
                    <button
                      key={item.key}
                      ref={isActive ? activeItemRef : undefined}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(currentIndex)}
                      onClick={() => handleNavigate(item)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                        isActive
                          ? "bg-surface-hover text-text"
                          : "hover:bg-surface-hover/70 text-text"
                      }`}
                    >
                      <Icon
                        size={15}
                        className={`shrink-0 ${
                          isActive ? "text-text" : "text-text-muted"
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <HighlightedText
                            text={item.title}
                            query={query}
                            className="text-sm font-medium text-text truncate"
                          />
                          <span className="text-[10px] text-text-muted shrink-0">
                            {item.badge}
                          </span>
                        </div>
                        {(item.snippet || item.subtitle) && (
                          <HighlightedText
                            text={item.snippet || item.subtitle || ""}
                            query={query}
                            className="block text-[11px] text-text-muted truncate"
                          />
                        )}
                      </div>
                      {isActive && (
                        <CornerDownLeft
                          size={13}
                          className="shrink-0 text-text-muted"
                        />
                      )}
                    </button>
                  );
                })}
              </section>
            ))
          )}
        </div>

        {/* Minimal Footer */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-t border-border bg-background/50 text-[10px] text-text-muted">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          <span>
            {flatResults.length} result{flatResults.length === 1 ? "" : "s"}
            {searchData ? ` · ${searchData.tookMs}ms` : ""}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
