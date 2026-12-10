import type { WhatsAppConversation, WhatsAppMessage } from "@/lib/api/whatsappApi";

export interface ParsedWhatsAppSocketMessage {
    conversationId: string;
    organizationId?: string;
    direction: "INBOUND" | "OUTBOUND";
    phoneNumber: string;
    customerName?: string;
    message: WhatsAppMessage;
    timestamp: string;
}

function toEpochMs(isoOrRaw: string | undefined): number {
    if (!isoOrRaw) return 0;
    const ms = Date.parse(isoOrRaw);
    return Number.isFinite(ms) ? ms : 0;
}

function isUsefulName(name: string | undefined, phone: string): boolean {
    if (!name || !name.trim()) return false;
    const digits = name.replace(/\D/g, "");
    const phoneDigits = phone.replace(/\D/g, "");
    if (digits && phoneDigits && digits === phoneDigits) return false;
    return true;
}

/**
 * Deduplicates messages by stable `id` or `metaId` and sorts chronologically.
 */
export function dedupeAndSortMessages(
    existing: WhatsAppMessage[],
    incoming: WhatsAppMessage[],
): WhatsAppMessage[] {
    const byKey = new Map<string, WhatsAppMessage>();
    const metaToKey = new Map<string, string>();

    const upsert = (msg: WhatsAppMessage) => {
        if (!msg || !msg.id) return;
        const metaKey = msg.metaId ? `meta:${msg.metaId}` : null;
        const existingKey =
            (byKey.has(msg.id) ? msg.id : undefined) ??
            (metaKey ? metaToKey.get(metaKey) : undefined);

        if (existingKey) {
            const prev = byKey.get(existingKey)!;
            const merged: WhatsAppMessage = {
                ...prev,
                ...msg,
                // Prefer non-optimistic ID over optimistic_* placeholder
                id: prev.id.startsWith("optimistic_") ? msg.id : prev.id,
                text: msg.text && msg.text.trim() ? msg.text : prev.text,
                metaId: msg.metaId || prev.metaId,
                status: msg.status || prev.status,
            };
            byKey.delete(existingKey);
            byKey.set(merged.id, merged);
            if (metaKey) metaToKey.set(metaKey, merged.id);
        } else {
            byKey.set(msg.id, msg);
            if (metaKey) metaToKey.set(metaKey, msg.id);
        }
    };

    for (const m of existing) upsert(m);
    for (const m of incoming) upsert(m);

    return Array.from(byKey.values()).sort(
        (a, b) => toEpochMs(a.timestamp) - toEpochMs(b.timestamp),
    );
}

/**
 * Validates and normalizes an incoming `whatsapp:message` Socket.IO payload.
 * Returns null if malformed or belonging to a different organization.
 */
export function parseWhatsAppSocketMessage(
    payload: unknown,
    expectedOrganizationId?: string | null,
): ParsedWhatsAppSocketMessage | null {
    if (!payload || typeof payload !== "object") return null;
    const raw = payload as Record<string, any>;

    const conversationId =
        typeof raw.conversationId === "string" ? raw.conversationId.trim() : "";
    if (!conversationId) return null;

    const payloadOrgId =
        typeof raw.organizationId === "string" ? raw.organizationId.trim() : undefined;
    if (
        expectedOrganizationId &&
        payloadOrgId &&
        payloadOrgId !== expectedOrganizationId.trim()
    ) {
        return null;
    }

    const messageId =
        typeof raw.messageId === "string" && raw.messageId.trim()
            ? raw.messageId.trim()
            : typeof raw.id === "string" && raw.id.trim()
            ? raw.id.trim()
            : "";
    const metaId =
        typeof raw.metaId === "string" && raw.metaId.trim()
            ? raw.metaId.trim()
            : undefined;
    if (!messageId && !metaId) return null;

    const rawDir = String(raw.direction || "").toUpperCase();
    const direction: "INBOUND" | "OUTBOUND" =
        rawDir === "OUTBOUND" || rawDir === "OUTGOING" ? "OUTBOUND" : "INBOUND";

    const timestamp =
        (typeof raw.timestamp === "string" && raw.timestamp.trim()) ||
        (typeof raw.createdAt === "string" && raw.createdAt.trim()) ||
        new Date().toISOString();

    const phoneNumber =
        typeof raw.phoneNumber === "string" ? raw.phoneNumber.trim() : "";
    const customerName =
        typeof raw.customerName === "string" && raw.customerName.trim()
            ? raw.customerName.trim()
            : undefined;

    const mediaType =
        typeof raw.mediaType === "string" ? raw.mediaType.toUpperCase() : undefined;
    let text = typeof raw.message === "string" ? raw.message : "";
    if (!text.trim() && mediaType) {
        if (mediaType === "IMAGE") text = "📷 Photo";
        else if (mediaType === "DOCUMENT") text = "📄 Document";
        else if (mediaType === "AUDIO") text = "🎵 Voice Message";
        else if (mediaType === "VIDEO") text = "🎥 Video";
        else if (mediaType === "STICKER") text = "🎨 Sticker";
    }
    if (!text.trim() && direction === "INBOUND") {
        text = "💬 Incoming WhatsApp Message";
    }

    return {
        conversationId,
        organizationId: payloadOrgId,
        direction,
        phoneNumber,
        customerName,
        timestamp,
        message: {
            id: messageId || metaId!,
            metaId,
            text,
            sender: direction === "OUTBOUND" ? "user" : "contact",
            timestamp,
            status: typeof raw.status === "string" ? raw.status : undefined,
        },
    };
}

/**
 * Applies a validated Socket.IO `whatsapp:message` event to the conversations list
 * without duplicating messages or leaking across conversations.
 */
export function applyIncomingSocketMessage(
    conversations: WhatsAppConversation[],
    event: ParsedWhatsAppSocketMessage,
    selectedConversationId: string | null,
): WhatsAppConversation[] {
    const idx = conversations.findIndex((c) => c.id === event.conversationId);
    const isSelected = event.conversationId === selectedConversationId;

    if (idx === -1) {
        const created: WhatsAppConversation = {
            id: event.conversationId,
            contactName: event.customerName || event.phoneNumber || "Unknown Contact",
            contactPhone: event.phoneNumber || "",
            unreadCount: event.direction === "INBOUND" && !isSelected ? 1 : 0,
            messages: [event.message],
            updatedAt: event.timestamp,
            pinned: false,
            archived: false,
            labels: [],
        };
        return [created, ...conversations];
    }

    const existing = conversations[idx];
    const alreadyExists = existing.messages.some(
        (m) =>
            m.id === event.message.id ||
            (Boolean(event.message.metaId) && m.metaId === event.message.metaId),
    );
    const nextMessages = dedupeAndSortMessages(existing.messages, [event.message]);
    const nextName =
        event.customerName && !isUsefulName(existing.contactName, existing.contactPhone)
            ? event.customerName
            : existing.contactName;

    const updatedConv: WhatsAppConversation = {
        ...existing,
        contactName: nextName,
        contactPhone: existing.contactPhone || event.phoneNumber,
        messages: nextMessages,
        updatedAt:
            toEpochMs(event.timestamp) >= toEpochMs(existing.updatedAt)
                ? event.timestamp
                : existing.updatedAt,
        unreadCount:
            isSelected
                ? 0
                : event.direction === "INBOUND" && !alreadyExists
                ? (existing.unreadCount || 0) + 1
                : existing.unreadCount || 0,
    };

    const rest = conversations.filter((_, i) => i !== idx);
    return [updatedConv, ...rest];
}

export interface ParsedWhatsAppStatusEvent {
    organizationId?: string;
    conversationId?: string;
    messageId?: string;
    metaId?: string;
    status: string;
    timestamp?: string;
}

const STATUS_PROGRESS_RANK: Record<string, number> = {
    API_ACCEPTED: 0,
    PENDING: 0,
    QUEUED: 0,
    SENT: 1,
    DELIVERED: 2,
    READ: 3,
    FAILED: 4,
};

/**
 * Validates and normalizes an incoming `whatsapp:message-status` Socket.IO payload.
 */
export function parseWhatsAppMessageStatusEvent(
    payload: unknown,
    expectedOrganizationId?: string | null,
): ParsedWhatsAppStatusEvent | null {
    if (!payload || typeof payload !== "object") return null;
    const raw = payload as Record<string, any>;

    const payloadOrgId =
        typeof raw.organizationId === "string" ? raw.organizationId.trim() : undefined;
    if (
        expectedOrganizationId &&
        payloadOrgId &&
        payloadOrgId !== expectedOrganizationId.trim()
    ) {
        return null;
    }

    const status = typeof raw.status === "string" ? raw.status.trim().toUpperCase() : "";
    if (!status) return null;

    const messageId =
        typeof raw.messageId === "string" && raw.messageId.trim()
            ? raw.messageId.trim()
            : undefined;
    const metaId =
        typeof raw.metaId === "string" && raw.metaId.trim()
            ? raw.metaId.trim()
            : typeof raw.metaMessageId === "string" && raw.metaMessageId.trim()
            ? raw.metaMessageId.trim()
            : undefined;
    if (!messageId && !metaId) return null;

    return {
        organizationId: payloadOrgId,
        conversationId:
            typeof raw.conversationId === "string" && raw.conversationId.trim()
                ? raw.conversationId.trim()
                : undefined,
        messageId,
        metaId,
        status,
        timestamp:
            typeof raw.timestamp === "string" && raw.timestamp.trim()
                ? raw.timestamp.trim()
                : undefined,
    };
}

/**
 * Updates matching message delivery status without regressing monotonic status progression.
 */
export function applyMessageStatusUpdate(
    conversations: WhatsAppConversation[],
    event: ParsedWhatsAppStatusEvent,
): WhatsAppConversation[] {
    let changed = false;
    const next = conversations.map((conv) => {
        if (event.conversationId && conv.id !== event.conversationId) {
            return conv;
        }
        let convChanged = false;
        const nextMsgs = conv.messages.map((m) => {
            const matchesId = Boolean(event.messageId && m.id === event.messageId);
            const matchesMeta = Boolean(event.metaId && m.metaId === event.metaId);
            if (!matchesId && !matchesMeta) return m;

            const currentRank = STATUS_PROGRESS_RANK[(m.status || "").toUpperCase()] ?? -1;
            const nextRank = STATUS_PROGRESS_RANK[event.status] ?? -1;
            if (currentRank >= 0 && nextRank >= 0 && nextRank < currentRank) {
                return m;
            }
            if ((m.status || "").toUpperCase() === event.status) {
                return m;
            }
            convChanged = true;
            return { ...m, status: event.status };
        });
        if (!convChanged) return conv;
        changed = true;
        return { ...conv, messages: nextMsgs };
    });
    return changed ? next : conversations;
}

/**
 * Merges server-fetched conversation summaries (`GET /whatsapp/conversations`, which
 * includes only the latest message) into client state without discarding already-loaded
 * full conversation history.
 */
export function mergeServerConversations(
    fresh: WhatsAppConversation[],
    prev: WhatsAppConversation[],
    selectedConversationId: string | null,
): WhatsAppConversation[] {
    return fresh.map((newConv) => {
        const existing = prev.find((p) => p.id === newConv.id);
        if (!existing) return newConv;

        const mergedMessages = dedupeAndSortMessages(
            existing.messages || [],
            newConv.messages || [],
        );
        const isCurrentlySelected = newConv.id === selectedConversationId;
        return {
            ...newConv,
            unreadCount: isCurrentlySelected
                ? 0
                : existing.unreadCount || newConv.unreadCount || 0,
            pinned: newConv.pinned ?? existing.pinned ?? false,
            archived: newConv.archived ?? existing.archived ?? false,
            labels: newConv.labels ?? existing.labels ?? [],
            messages: mergedMessages,
        };
    });
}

/**
 * Parses raw recipient input from BroadcastComposerModal, validates E.164-ish numbers,
 * and deduplicates equivalent formatted variants (e.g. "+919322124234" vs "919322124234").
 */
export function parseAndDedupeBroadcastRecipients(rawRecipients: string): {
    valid: string[];
    invalid: string[];
    totalCount: number;
    duplicateCount: number;
} {
    if (!rawRecipients || !rawRecipients.trim()) {
        return { valid: [], invalid: [], totalCount: 0, duplicateCount: 0 };
    }

    const tokens = rawRecipients
        .split(/[\n,\s;]+/)
        .map((t) => t.trim())
        .filter(Boolean);

    const e164Regex = /^\+?[1-9]\d{1,14}$/;
    const valid: string[] = [];
    const invalid: string[] = [];
    const seenIndexByDigits = new Map<string, number>();
    let duplicateCount = 0;

    for (const num of tokens) {
        const cleanNum = num.replace(/[^\d+]/g, "");
        if (!e164Regex.test(cleanNum)) {
            if (!invalid.includes(num)) {
                invalid.push(num);
            }
            continue;
        }

        const digitsKey = cleanNum.replace(/^\+/, "");
        const existingIndex = seenIndexByDigits.get(digitsKey);
        if (existingIndex !== undefined) {
            duplicateCount += 1;
            // Prefer explicit E.164 '+' variant when both bare digits and '+' appear
            if (cleanNum.startsWith("+") && !valid[existingIndex].startsWith("+")) {
                valid[existingIndex] = cleanNum;
            }
            continue;
        }

        seenIndexByDigits.set(digitsKey, valid.length);
        valid.push(cleanNum);
    }

    return { valid, invalid, totalCount: valid.length, duplicateCount };
}
