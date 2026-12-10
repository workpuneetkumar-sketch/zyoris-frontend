"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Clock, Copy, Globe } from "lucide-react";

export type ClockTimezoneId =
  | "Asia/Kolkata"
  | "Europe/Berlin"
  | "America/New_York"
  | "America/Los_Angeles"
  | "UTC";

interface TimezoneOption {
  id: ClockTimezoneId;
  label: string;
  region: string;
  shortTag: string;
  flag: string;
}

const TIMEZONE_OPTIONS: TimezoneOption[] = [
  {
    id: "Asia/Kolkata",
    label: "India Standard Time",
    region: "India • Mumbai / Delhi",
    shortTag: "IST",
    flag: "🇮🇳",
  },
  {
    id: "Europe/Berlin",
    label: "European Time",
    region: "Central Europe • Berlin / Paris",
    shortTag: "CET",
    flag: "🇪🇺",
  },
  {
    id: "America/New_York",
    label: "American Time (Eastern)",
    region: "USA • New York",
    shortTag: "ET",
    flag: "🇺🇸",
  },
  {
    id: "America/Los_Angeles",
    label: "American Time (Pacific)",
    region: "USA • San Francisco",
    shortTag: "PT",
    flag: "🇺🇸",
  },
  {
    id: "UTC",
    label: "Coordinated Universal Time",
    region: "Server / Log Reference",
    shortTag: "UTC",
    flag: "🌐",
  },
];

const STORAGE_KEY = "zyoris-clock-timezone";
const DEFAULT_TIMEZONE: ClockTimezoneId = "Asia/Kolkata";

function isValidTimezoneId(val: unknown): val is ClockTimezoneId {
  return TIMEZONE_OPTIONS.some((tz) => tz.id === val);
}

function formatForTimezone(date: Date, timeZone: ClockTimezoneId) {
  const fullDate = date.toLocaleDateString("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const compactDate = date.toLocaleDateString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
  });

  const timeWithSeconds = date.toLocaleTimeString("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  const tzPart =
    Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "short",
    })
      .formatToParts(date)
      .find((part) => part.type === "timeZoneName")?.value ?? "";

  // Normalize GMT+5:30 -> IST so IST always reads cleanly across browsers
  const displayTz =
    timeZone === "Asia/Kolkata" && (!tzPart || tzPart.includes("GMT"))
      ? "IST"
      : tzPart;

  return {
    fullDate,
    compactDate,
    timeWithSeconds,
    displayTz,
    iso: date.toISOString(),
  };
}

export function HeaderClock() {
  const [now, setNow] = useState<Date | null>(null);
  const [selectedTz, setSelectedTz] =
    useState<ClockTimezoneId>(DEFAULT_TIMEZONE);
  const [isOpen, setIsOpen] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [copied, setCopied] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hydrate saved timezone (defaults to IST) and start 1-second live tick
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (isValidTimezoneId(saved)) {
        setSelectedTz(saved);
      }
    } catch {
      // Ignore storage errors
    }

    setNow(new Date());
    const interval = setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => {
      clearInterval(interval);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Close popover on outside click or Escape
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setIsPinned(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        setIsPinned(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    if (isPinned) return;
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 160);
  };

  const handleToggleClick = () => {
    if (isOpen && isPinned) {
      setIsPinned(false);
      setIsOpen(false);
    } else {
      setIsPinned(true);
      setIsOpen(true);
    }
  };

  const handleSelectTimezone = (tzId: ClockTimezoneId) => {
    setSelectedTz(tzId);
    try {
      localStorage.setItem(STORAGE_KEY, tzId);
    } catch {
      // Ignore storage errors
    }
  };

  const handleCopyLogTimestamp = async () => {
    if (!now) return;
    const formatted = formatForTimezone(now, selectedTz);
    const text = `${formatted.fullDate} ${formatted.timeWithSeconds} ${formatted.displayTz} | UTC: ${formatted.iso}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard errors
    }
  };

  if (!now) {
    return (
      <div
        aria-hidden="true"
        className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border bg-surface-hover h-[34px] w-[220px] animate-pulse"
      />
    );
  }

  const activeOption =
    TIMEZONE_OPTIONS.find((t) => t.id === selectedTz) ?? TIMEZONE_OPTIONS[0];
  const activeFormatted = formatForTimezone(now, selectedTz);

  return (
    <div
      ref={containerRef}
      className="relative inline-block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Main Header Clock Trigger Pill */}
      <button
        type="button"
        onClick={handleToggleClick}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={`Clock (${activeOption.shortTag}): ${activeFormatted.fullDate}, ${activeFormatted.timeWithSeconds}. Click or hover to switch timezone.`}
        className={`group flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs transition-all select-none shrink-0 shadow-2xs ${
          isOpen
            ? "bg-indigo-50/90 dark:bg-indigo-950/80 border-indigo-300 dark:border-indigo-700 ring-2 ring-indigo-500/15"
            : "bg-surface hover:bg-surface-hover border-border hover:border-border-hover"
        }`}
      >
        {/* Live pulsing clock icon badge */}
        <span className="relative flex items-center justify-center w-5 h-5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 shrink-0">
          <Clock size={12} />
          <span className="absolute -top-0.5 -right-0.5 flex h-1.5 w-1.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
          </span>
        </span>

        {/* Date */}
        <span className="hidden lg:inline font-medium text-text-secondary">
          {activeFormatted.fullDate}
        </span>
        <span className="hidden sm:inline lg:hidden font-medium text-text-secondary">
          {activeFormatted.compactDate}
        </span>
        <span className="hidden sm:inline text-border-hover" aria-hidden="true">
          •
        </span>

        {/* Live Time with Seconds */}
        <span className="font-bold text-text tabular-nums tracking-tight">
          {activeFormatted.timeWithSeconds}
        </span>

        {/* Active Timezone Chip */}
        <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/90 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-[10px] font-bold tracking-wide">
          {activeOption.shortTag}
        </span>

        <ChevronDown
          size={13}
          className={`text-text-muted transition-transform duration-200 hidden xs:inline ${
            isOpen ? "rotate-180 text-indigo-600 dark:text-indigo-400" : ""
          }`}
        />
      </button>

      {/* World Clock & Timezone Selector Popover */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="World Clock and Timezone Selector"
          className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-surface dark:bg-[#131929] border border-border shadow-2xl p-3 z-[9996] text-text"
        >
          {/* Header Banner */}
          <div className="rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white p-3.5 mb-2.5 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-100">
                <Globe size={12} />
                {activeOption.flag} {activeOption.label}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold tracking-wider">
                {activeFormatted.displayTz || activeOption.shortTag}
              </span>
            </div>

            <p className="text-xl font-extrabold tracking-tight tabular-nums">
              {activeFormatted.timeWithSeconds}
            </p>
            <p className="text-[11px] text-indigo-100 mt-0.5">
              {activeFormatted.fullDate}
            </p>
          </div>

          {/* Selectable Timezone List */}
          <div className="px-1 pb-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5 px-1">
              Select Primary Header Clock
            </p>
            <div className="space-y-1">
              {TIMEZONE_OPTIONS.map((tz) => {
                const isSelected = tz.id === selectedTz;
                const formatted = formatForTimezone(now, tz.id);
                return (
                  <button
                    key={tz.id}
                    type="button"
                    onClick={() => handleSelectTimezone(tz.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-all ${
                      isSelected
                        ? "bg-indigo-50/90 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-700"
                        : "bg-transparent border-transparent hover:bg-surface-hover hover:border-border-light"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-base leading-none shrink-0">
                        {tz.flag}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-text truncate flex items-center gap-1.5">
                          {tz.label}
                          {tz.id === DEFAULT_TIMEZONE && (
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.2 rounded bg-background-secondary text-text-muted">
                              Default
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-text-muted truncate">
                          {tz.region} • {formatted.compactDate}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-xs font-bold text-text tabular-nums">
                          {formatted.timeWithSeconds}
                        </p>
                        <p className="text-[10px] text-text-muted">
                          {tz.shortTag}
                        </p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                          isSelected
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "border-border"
                        }`}
                      >
                        {isSelected && <Check size={10} />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Log Timestamp Copy Footer */}
          <div className="mt-2 pt-2 border-t border-border-light flex items-center justify-between gap-2 px-1">
            <span className="text-[10px] font-mono text-text-muted truncate">
              UTC: {activeFormatted.iso.slice(11, 19)}Z
            </span>
            <button
              type="button"
              onClick={handleCopyLogTimestamp}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-background-secondary hover:bg-surface-hover border border-border text-[11px] font-semibold text-text transition-colors shrink-0"
            >
              {copied ? (
                <>
                  <Check size={11} className="text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy size={11} />
                  Copy Log Time
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
