export interface WeeklyBriefingPeriod {
  from?: string;
  to?: string;
  days?: number;
}

export interface WeeklyBriefingData {
  period?: string;
  highlights: string[];
  leadsCreated?: number;
  dealsClosed?: number;
  revenueGenerated?: number;
  topPerformer?: string;
  keyInsights?: string[];
  generatedAt?: string;
  fallback?: boolean;
}

function formatDateLabel(value: string, includeYear: boolean): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value.trim();
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(includeYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/**
 * Normalizes a weekly briefing `period` field (string or `{ from, to, days }`)
 * into a display-safe string so React never attempts to render a plain object.
 */
export function formatWeeklyBriefingPeriod(rawPeriod: unknown): string | undefined {
  if (!rawPeriod) return undefined;
  if (typeof rawPeriod === "string") {
    const trimmed = rawPeriod.trim();
    return trimmed || undefined;
  }
  if (typeof rawPeriod !== "object") return undefined;

  const { from, to, days } = rawPeriod as Record<string, unknown>;
  const fromRaw = typeof from === "string" ? from.trim() : "";
  const toRaw = typeof to === "string" ? to.trim() : "";

  if (fromRaw && toRaw) {
    const fromDate = new Date(fromRaw);
    const toDate = new Date(toRaw);
    const bothValid = !Number.isNaN(fromDate.getTime()) && !Number.isNaN(toDate.getTime());
    const sameYear = bothValid && fromDate.getUTCFullYear() === toDate.getUTCFullYear();
    const fromLabel = formatDateLabel(fromRaw, !sameYear);
    const toLabel = formatDateLabel(toRaw, true);
    return `${fromLabel} – ${toLabel}`;
  }

  if (fromRaw) return formatDateLabel(fromRaw, true);
  if (toRaw) return formatDateLabel(toRaw, true);
  if (typeof days === "number" && Number.isFinite(days)) {
    return `Last ${days} days`;
  }
  return undefined;
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        for (const key of ["text", "title", "description", "message", "summary"]) {
          if (typeof obj[key] === "string" && (obj[key] as string).trim()) {
            return (obj[key] as string).trim();
          }
        }
      }
      return "";
    })
    .filter(Boolean);
}

function toFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/**
 * Normalizes the `/dashboard/briefing?weekly=true` payload into UI-safe primitives.
 */
export function normalizeWeeklyBriefing(payload: unknown): WeeklyBriefingData {
  const envelope =
    payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  const raw =
    envelope.data && typeof envelope.data === "object"
      ? (envelope.data as Record<string, unknown>)
      : envelope;

  const kpis =
    raw.kpis && typeof raw.kpis === "object"
      ? (raw.kpis as Record<string, unknown>)
      : undefined;

  let topPerformerName: string | undefined;
  if (kpis && Array.isArray(kpis.teamPerformance)) {
    let maxDeals = 0;
    for (const member of kpis.teamPerformance) {
      if (!member || typeof member !== "object") continue;
      const entry = member as Record<string, unknown>;
      if (
        typeof entry.dealsWon === "number" &&
        entry.dealsWon > maxDeals &&
        typeof entry.name === "string" &&
        entry.name.trim()
      ) {
        maxDeals = entry.dealsWon;
        topPerformerName = entry.name.trim();
      }
    }
  }

  const rawTopPerformer =
    typeof raw.topPerformer === "string"
      ? raw.topPerformer.trim() || undefined
      : raw.topPerformer && typeof raw.topPerformer === "object"
      ? typeof (raw.topPerformer as Record<string, unknown>).name === "string"
        ? ((raw.topPerformer as Record<string, unknown>).name as string).trim() || undefined
        : undefined
      : undefined;

  const highlights = toStringList(
    Array.isArray(raw.keyAchievements)
      ? raw.keyAchievements
      : Array.isArray(raw.highlights)
      ? raw.highlights
      : raw.summaryBullets
  );

  if (typeof raw.summary === "string" && raw.summary.trim()) {
    highlights.unshift(raw.summary.trim());
  }

  let keyInsights = [
    ...toStringList(raw.strategicPriorities),
    ...toStringList(raw.criticalRisks),
  ];
  if (keyInsights.length === 0) {
    keyInsights = toStringList(raw.keyInsights);
  }

  return {
    period: formatWeeklyBriefingPeriod(kpis?.period ?? raw.period),
    highlights,
    leadsCreated: toFiniteNumber(kpis?.newLeads ?? raw.leadsCreated),
    dealsClosed: toFiniteNumber(kpis?.dealsWon ?? raw.dealsClosed),
    revenueGenerated: toFiniteNumber(kpis?.revenueGenerated ?? raw.revenueGenerated),
    topPerformer: topPerformerName ?? rawTopPerformer,
    keyInsights,
    generatedAt: typeof raw.generatedAt === "string" ? raw.generatedAt : undefined,
    fallback: Boolean(raw.fallback),
  };
}
