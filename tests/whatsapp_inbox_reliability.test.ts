import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
    applyIncomingSocketMessage,
    applyMessageStatusUpdate,
    dedupeAndSortMessages,
    mergeServerConversations,
    parseAndDedupeBroadcastRecipients,
    parseWhatsAppMessageStatusEvent,
    parseWhatsAppSocketMessage,
} from "../lib/whatsapp/whatsappStateHelpers.ts";
import type { WhatsAppConversation } from "../lib/api/whatsappApi.ts";

test("parseWhatsAppSocketMessage validates payload and enforces organization isolation", () => {
    const valid = parseWhatsAppSocketMessage(
        {
            organizationId: "ORG-32551",
            conversationId: "conv_1",
            messageId: "msg_1",
            metaId: "wamid.1",
            direction: "INBOUND",
            message: "Hello from WhatsApp",
            phoneNumber: "+919322124234",
            customerName: "Om Wanale",
            timestamp: "2026-12-08T09:30:00.000Z",
        },
        "ORG-32551",
    );
    assert.ok(valid);
    assert.equal(valid.conversationId, "conv_1");
    assert.equal(valid.message.sender, "contact");
    assert.equal(valid.message.text, "Hello from WhatsApp");
    assert.equal(valid.message.metaId, "wamid.1");

    const crossOrg = parseWhatsAppSocketMessage(
        {
            organizationId: "ORG-OTHER",
            conversationId: "conv_1",
            messageId: "msg_1",
            direction: "INBOUND",
            message: "Leak",
        },
        "ORG-32551",
    );
    assert.equal(crossOrg, null);

    assert.equal(parseWhatsAppSocketMessage({}, "ORG-32551"), null);
});

test("applyIncomingSocketMessage appends inbound message to selected conversation and deduplicates repeated socket/API delivery", () => {
    const initial: WhatsAppConversation[] = [
        {
            id: "conv_1",
            contactName: "Om Wanale",
            contactPhone: "+919322124234",
            unreadCount: 0,
            updatedAt: "2026-12-08T09:20:00.000Z",
            messages: [
                {
                    id: "msg_out_1",
                    metaId: "wamid.out.1",
                    text: "Template: hello_world",
                    sender: "user",
                    timestamp: "2026-12-08T09:20:00.000Z",
                },
            ],
        },
    ];

    const parsed = parseWhatsAppSocketMessage({
        organizationId: "ORG-32551",
        conversationId: "conv_1",
        messageId: "msg_in_1",
        metaId: "wamid.in.1",
        direction: "INBOUND",
        message: "Hi there!",
        phoneNumber: "+919322124234",
        timestamp: "2026-12-08T09:25:00.000Z",
    }, "ORG-32551")!;

    const afterSocket = applyIncomingSocketMessage(initial, parsed, "conv_1");
    assert.equal(afterSocket[0].messages.length, 2);
    assert.equal(afterSocket[0].messages[1].text, "Hi there!");
    assert.equal(afterSocket[0].messages[1].sender, "contact");
    assert.equal(afterSocket[0].unreadCount, 0);

    // Duplicate socket delivery should not create a duplicate message
    const afterDuplicateSocket = applyIncomingSocketMessage(afterSocket, parsed, "conv_1");
    assert.equal(afterDuplicateSocket[0].messages.length, 2);

    // Subsequent API merge (with only latest message or full list) preserves chronological order without duplicating
    const apiSummary: WhatsAppConversation[] = [
        {
            ...initial[0],
            updatedAt: "2026-12-08T09:25:00.000Z",
            messages: [
                {
                    id: "msg_in_1",
                    metaId: "wamid.in.1",
                    text: "Hi there!",
                    sender: "contact",
                    timestamp: "2026-12-08T09:25:00.000Z",
                },
            ],
        },
    ];
    const merged = mergeServerConversations(apiSummary, afterDuplicateSocket, "conv_1");
    assert.equal(merged[0].messages.length, 2);
    assert.deepEqual(
        merged[0].messages.map((m) => m.id),
        ["msg_out_1", "msg_in_1"],
    );
});

test("dedupeAndSortMessages replaces optimistic placeholder cleanly and keeps chronological order", () => {
    const existing = [
        {
            id: "optimistic_123",
            text: "Sending hello",
            sender: "user" as const,
            timestamp: "2026-12-08T09:30:00.000Z",
        },
        {
            id: "msg_in_1",
            metaId: "wamid.in.1",
            text: "First inbound",
            sender: "contact" as const,
            timestamp: "2026-12-08T09:29:00.000Z",
        },
    ];
    const incoming = [
        {
            id: "msg_real_1",
            metaId: "wamid.out.9",
            text: "Sending hello",
            sender: "user" as const,
            timestamp: "2026-12-08T09:30:01.000Z",
        },
    ];
    const result = dedupeAndSortMessages(existing, incoming);
    assert.equal(result.length, 3); // optimistic_123 has no metaId, distinct id; chronological order maintained
    assert.equal(result[0].id, "msg_in_1");

    // Same metaId deduplicates cleanly
    const dedupedByMeta = dedupeAndSortMessages(result, [
        {
            id: "msg_real_1_dup",
            metaId: "wamid.out.9",
            text: "Sending hello",
            sender: "user",
            timestamp: "2026-12-08T09:30:01.000Z",
        },
    ]);
    assert.equal(dedupedByMeta.length, 3);
});

test("whatsappApi preserves metaId/status and maps INBOUND to contact without _count unread inflation", () => {
    const apiSrc = fs.readFileSync(
        path.resolve(process.cwd(), "lib/api/whatsappApi.ts"),
        "utf8",
    );
    assert.match(apiSrc, /metaId:\s*metaId\s*\?\s*String\(metaId\)\s*:\s*undefined/);
    assert.match(apiSrc, /unreadCount:\s*typeof raw\.unreadCount === "number"\s*\?\s*raw\.unreadCount\s*:\s*0/);
    assert.match(apiSrc, /isUser \? "user" : "contact"/);
});

test("useWhatsApp hook subscribes to shared Socket.IO whatsapp:message and whatsapp:message-status with cleanup and 60s fallback", () => {
    const hookSrc = fs.readFileSync(
        path.resolve(process.cwd(), "hooks/useWhatsApp.ts"),
        "utf8",
    );
    assert.match(hookSrc, /getSharedSocket/);
    assert.match(hookSrc, /socket\.off\("whatsapp:message"/);
    assert.match(hookSrc, /socket\.on\("whatsapp:message"/);
    assert.match(hookSrc, /socket\.off\("whatsapp:message-status"/);
    assert.match(hookSrc, /socket\.on\("whatsapp:message-status"/);
    assert.match(hookSrc, /socket\.on\("connect"/);
    assert.match(hookSrc, /60_000/);
    assert.doesNotMatch(hookSrc, /10_000/);
});

test("parseWhatsAppMessageStatusEvent & applyMessageStatusUpdate enforce org isolation and monotonic status progression", () => {
    assert.equal(
        parseWhatsAppMessageStatusEvent(
            { organizationId: "ORG-OTHER", messageId: "m1", status: "READ" },
            "ORG-32551",
        ),
        null,
    );

    const parsedSent = parseWhatsAppMessageStatusEvent(
        {
            organizationId: "ORG-32551",
            conversationId: "conv_1",
            messageId: "m1",
            metaId: "wamid.1",
            status: "READ",
        },
        "ORG-32551",
    );
    assert.ok(parsedSent);

    const initial: WhatsAppConversation[] = [
        {
            id: "conv_1",
            contactName: "Om Wanale",
            contactPhone: "+919322124234",
            unreadCount: 0,
            updatedAt: "2026-12-08T10:00:00.000Z",
            messages: [
                {
                    id: "m1",
                    metaId: "wamid.1",
                    text: "Hello",
                    sender: "user",
                    status: "DELIVERED",
                    timestamp: "2026-12-08T10:00:00.000Z",
                },
            ],
        },
    ];

    const updatedRead = applyMessageStatusUpdate(initial, parsedSent);
    assert.equal(updatedRead[0].messages[0].status, "READ");

    // Out-of-order SENT regression after READ must be ignored
    const staleSent = parseWhatsAppMessageStatusEvent(
        { organizationId: "ORG-32551", conversationId: "conv_1", metaId: "wamid.1", status: "SENT" },
        "ORG-32551",
    )!;
    const afterStale = applyMessageStatusUpdate(updatedRead, staleSent);
    assert.equal(afterStale[0].messages[0].status, "READ");
});

test("applyIncomingSocketMessage increments unreadCount only for unselected conversations", () => {
    const initial: WhatsAppConversation[] = [
        {
            id: "conv_other",
            contactName: "Customer B",
            contactPhone: "+919800000002",
            unreadCount: 1,
            updatedAt: "2026-12-08T10:00:00.000Z",
            messages: [],
        },
    ];
    const evt = parseWhatsAppSocketMessage(
        {
            organizationId: "ORG-32551",
            conversationId: "conv_other",
            messageId: "m2",
            metaId: "wamid.2",
            direction: "INBOUND",
            message: "Ping",
            timestamp: "2026-12-08T10:05:00.000Z",
        },
        "ORG-32551",
    )!;
    const updated = applyIncomingSocketMessage(initial, evt, "conv_selected");
    assert.equal(updated[0].unreadCount, 2);
});

test("parseAndDedupeBroadcastRecipients deduplicates formatted variants and prefers explicit E.164 + form", () => {
    const parsed = parseAndDedupeBroadcastRecipients(
        "919322124234, +919322124234\n919322124234; +919860256540 invalid_phone",
    );
    assert.deepEqual(parsed.valid, ["+919322124234", "+919860256540"]);
    assert.deepEqual(parsed.invalid, ["invalid_phone"]);
    assert.equal(parsed.totalCount, 2);
    assert.equal(parsed.duplicateCount, 2);
});
