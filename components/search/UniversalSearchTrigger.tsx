"use client";

import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";

interface UniversalSearchTriggerProps {
  onClick: () => void;
  buttonRef?: React.RefObject<HTMLButtonElement>;
}

export function UniversalSearchTrigger({
  onClick,
  buttonRef,
}: UniversalSearchTriggerProps) {
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMac(/mac/i.test(navigator.platform || navigator.userAgent));
    }
  }, []);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label="Open Universal Search"
      aria-keyshortcuts="Meta+K Control+K"
      className="group flex items-center gap-2 w-full max-w-[180px] xs:max-w-[230px] sm:max-w-xs md:w-80 pl-3 pr-2 py-2 bg-background hover:bg-surface-hover border border-border rounded-lg text-xs sm:text-sm text-text-muted transition-colors text-left focus:outline-none focus:ring-2 focus:ring-primary/30"
    >
      <Search
        size={15}
        className="shrink-0 text-text-muted group-hover:text-text-secondary transition-colors"
      />
      <span className="flex-1 truncate">
        <span className="hidden sm:inline">Search Zyoris...</span>
        <span className="sm:hidden">Search...</span>
      </span>
      <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium text-text-muted bg-surface border border-border rounded shrink-0 leading-none">
        {isMac ? "⌘K" : "Ctrl K"}
      </kbd>
    </button>
  );
}
