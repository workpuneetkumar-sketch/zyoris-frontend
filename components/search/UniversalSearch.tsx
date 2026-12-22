"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

/**
 * Native inline header search with an anchored dropdown panel directly beneath the input.
 * Preserves the original Zyoris CRM search interaction while powering both Layer A
 * (73 navigation/feature/integration entries) and Layer B (48 backend record providers).
 */
export function UniversalSearch() {
  const router = useRouter();
  const { isAdmin, hasAnyPermission } = useRBAC();

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeItemRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastRequestKeyRef = useRef<string>("");

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeModule, setActiveModule] = useState<SearchModule | "ALL">("ALL");
  const [searchData, setSearchData] = useState<UniversalSearchData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [navWarning, setNavWarning] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMac(/mac/i.test(navigator.platform || navigator.userAgent));
    }
  }, []);

  // Single global Ctrl+K / Cmd+K shortcut: focus the inline header search input.
  useEffect(() => {
    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setIsOpen(true);
      }
    };
    window.addEventListener("keydown", handleGlobalShortcut);
    return () => window.removeEventListener("keydown", handleGlobalShortcut);
  }, []);

  // Close dropdown when clicking outside the search container.
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Cancel any in-flight request on unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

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

  // Merge Layer A + Layer B into clean, clearly separated categories.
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
        setNavWarning("This result does not have a valid destination page.");
        return;
      }
      setIsOpen(false);
      router.push(item.route);
    },
    [router]
  );

  const handleClear = () => {
    abortRef.current?.abort();
    lastRequestKeyRef.current = "";
    setQuery("");
    setSearchData(null);
    setErrorMsg(null);
    setBackendUnavailable(false);
    setNavWarning(null);
    setSelectedIndex(0);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setIsOpen(false);
      inputRef.current?.focus();
      return;
    }

    if (!isOpen && query.trim().length >= MIN_QUERY_LENGTH) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        setIsOpen(true);
        return;
      }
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

  const hasPartialFailure =
    Boolean(searchData?.providers) &&
    ((searchData?.providers.failed ?? 0) > 0 ||
      (searchData?.providers.timedOut ?? 0) > 0);

  const showDropdown = isOpen && query.trim().length >= MIN_QUERY_LENGTH;
  let runningIndex = 0;

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[180px] xs:max-w-[230px] sm:max-w-xs md:w-80"
    >
      {/* Inline Header Search Bar */}
      <div className="relative">
        <Search
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-controls="universal-search-listbox"
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setIsOpen(val.trim().length >= MIN_QUERY_LENGTH);
          }}
          onFocus={() => {
            if (query.trim().length >= MIN_QUERY_LENGTH) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search Zyoris..."
          aria-label="Universal Search"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          aria-keyshortcuts="Meta+K Control+K"
          className="w-full pl-9 pr-14 sm:pr-16 py-2 bg-background border border-border rounded-lg text-xs sm:text-sm text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors truncate"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {isLoading ? (
            <Loader2 size={14} className="text-text-muted animate-spin" />
          ) : query ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="p-0.5 rounded text-text-muted hover:text-text transition-colors"
            >
              <X size={14} />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium text-text-muted bg-surface border border-border rounded leading-none select-none">
              {isMac ? "⌘K" : "Ctrl K"}
            </kbd>
          )}
        </div>
      </div>

      {/* Anchored Dropdown Panel Directly Below Search Bar (No Modal / No Backdrop) */}
      {showDropdown && (
        <div
          id="universal-search-listbox"
          role="listbox"
          aria-label="Search results"
          className="absolute top-full left-0 mt-1.5 w-[min(calc(100vw-2rem),420px)] bg-surface border border-border rounded-xl shadow-lg z-50 max-h-[min(68vh,460px)] flex flex-col overflow-hidden"
        >
          {/* Subtle Module Filter Strip */}
          <div className="flex items-center gap-1 px-2.5 py-1.5 border-b border-border overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setActiveModule("ALL")}
              className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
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
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setActiveModule(mod)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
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
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-background/70 text-[11px] text-text-secondary shrink-0">
              <AlertTriangle size={12} className="shrink-0 text-warning" />
              <span>{navWarning}</span>
            </div>
          )}

          {backendUnavailable && (
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-background/70 text-[11px] text-text-secondary shrink-0">
              <Info size={12} className="shrink-0 text-text-muted" />
              <span>
                Live record search is unavailable — showing pages, features, and
                integrations.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-border bg-background/70 text-[11px] text-text-secondary shrink-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle size={12} className="shrink-0 text-error" />
                <span className="truncate">{errorMsg}</span>
              </div>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void executeSearch(query, activeModule, true)}
                className="shrink-0 font-medium text-text hover:underline"
              >
                Retry
              </button>
            </div>
          )}

          {hasPartialFailure && (
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-background/70 text-[11px] text-text-secondary shrink-0">
              <AlertTriangle size={12} className="shrink-0 text-warning" />
              <span>
                Some sources didn&apos;t respond (
                {searchData!.providers.failed + searchData!.providers.timedOut}/
                {searchData!.providers.executed}). Showing available results.
              </span>
            </div>
          )}

          {/* Scrollable Grouped Results */}
          <div className="flex-1 overflow-y-auto px-1.5 py-1.5 space-y-2">
            {flatResults.length === 0 && isLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-text-muted">
                <Loader2 size={14} className="animate-spin" />
                <span>Searching...</span>
              </div>
            ) : flatResults.length === 0 ? (
              <div className="py-6 px-3 text-center space-y-0.5">
                <p className="text-xs font-medium text-text-secondary">
                  No results for &ldquo;{query.trim()}&rdquo;
                </p>
                <p className="text-[11px] text-text-muted">
                  Try another keyword or select All.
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
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setSelectedIndex(currentIndex)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleNavigate(item)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                          isActive
                            ? "bg-surface-hover text-text"
                            : "hover:bg-surface-hover/70 text-text"
                        }`}
                      >
                        <Icon
                          size={14}
                          className={`shrink-0 ${
                            isActive ? "text-text" : "text-text-muted"
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <HighlightedText
                              text={item.title}
                              query={query}
                              className="text-xs sm:text-sm font-medium text-text truncate"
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
                            size={12}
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
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-t border-border bg-background/50 text-[10px] text-text-muted shrink-0">
            <span>↑↓ Navigate · ↵ Open · Esc Close</span>
            <span>
              {flatResults.length} result{flatResults.length === 1 ? "" : "s"}
              {searchData ? ` · ${searchData.tookMs}ms` : ""}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
