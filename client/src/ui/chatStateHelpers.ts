import chatConfig from '../../../functions/src/config/chat.json';
import { censorProfanity } from '../../../functions/src/helpers/profanity';
import type { ChatLogDoc, RTDBLocalChat } from '../types/game';

export type ChatDeliveryStatus = 'pending' | 'sent' | 'failed';

export interface DisplayChatMessage {
  key: string;
  id?: string;
  clientMsgId?: string;
  senderUid: string;
  senderName: string;
  message: string;
  channel: 'global' | 'local';
  createdAtMs: number;
  status: ChatDeliveryStatus;
  errorText?: string;
}

export interface GlobalChatQueryDescriptor {
  collection: 'chat_logs';
  channel: 'global';
  orderByField: 'createdAt';
  orderDirection: 'desc';
  pageSize: number;
}

export const GLOBAL_CHAT_QUERY_SPEC: GlobalChatQueryDescriptor = {
  collection: 'chat_logs',
  channel: 'global',
  orderByField: 'createdAt',
  orderDirection: 'desc',
  pageSize: chatConfig.globalPageSize,
};

export function createClientMsgId(uid: string): string {
  const safeUid = (uid || 'u').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'u';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${safeUid}_${Date.now().toString(36)}_${rand}`;
}

export function toChatMillis(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function isScrollNearBottom(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  thresholdPx = 48
): boolean {
  return scrollHeight - (scrollTop + clientHeight) <= thresholdPx;
}

export function mergeGlobalChatMessages(params: {
  liveDocs: ChatLogDoc[];
  olderDocs: ChatLogDoc[];
  optimistic: DisplayChatMessage[];
  blockedUids: Set<string>;
  mutedUids: Set<string>;
  maxItems?: number;
}): DisplayChatMessage[] {
  const {
    liveDocs,
    olderDocs,
    optimistic,
    blockedUids,
    mutedUids,
    maxItems = chatConfig.maxRenderedMessages,
  } = params;

  const byKey = new Map<string, DisplayChatMessage>();
  const seenClientIds = new Set<string>();

  const pushServerDoc = (doc: ChatLogDoc) => {
    if (blockedUids.has(doc.senderUid) || mutedUids.has(doc.senderUid)) return;
    const cid = doc.clientMsgId;
    if (cid) {
      seenClientIds.add(`${doc.senderUid}:${cid}`);
    }
    const key = cid ? `c:${doc.senderUid}:${cid}` : doc.id ? `id:${doc.id}` : `m:${doc.senderUid}:${toChatMillis(doc.createdAt)}`;
    byKey.set(key, {
      key,
      id: doc.id,
      clientMsgId: cid,
      senderUid: doc.senderUid,
      senderName: doc.senderName,
      message: censorProfanity(doc.message || ''),
      channel: 'global',
      createdAtMs: toChatMillis(doc.createdAt),
      status: 'sent',
    });
  };

  for (const d of olderDocs) pushServerDoc(d);
  for (const d of liveDocs) pushServerDoc(d);

  for (const opt of optimistic) {
    if (opt.channel !== 'global') continue;
    if (opt.clientMsgId && seenClientIds.has(`${opt.senderUid}:${opt.clientMsgId}`)) {
      continue; // Sudah dikonfirmasi oleh snapshot server
    }
    byKey.set(opt.key, { ...opt, message: censorProfanity(opt.message) });
  }

  const sorted = Array.from(byKey.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
  return sorted.length > maxItems ? sorted.slice(-maxItems) : sorted;
}

export function isMatchingLocalEcho(
  a: { senderUid: string; message: string; createdAtMs: number },
  b: { senderUid: string; message: string; createdAtMs: number },
  windowMs = 10_000
): boolean {
  return (
    a.senderUid === b.senderUid &&
    a.message.trim() === b.message.trim() &&
    Math.abs(a.createdAtMs - b.createdAtMs) <= windowMs
  );
}

export function mergeLocalChatMessages(params: {
  scopedHistory: RTDBLocalChat[];
  optimistic: DisplayChatMessage[];
  blockedUids: Set<string>;
  mutedUids: Set<string>;
  maxItems?: number;
}): DisplayChatMessage[] {
  const {
    scopedHistory,
    optimistic,
    blockedUids,
    mutedUids,
    maxItems = chatConfig.maxLocalHistoryItems,
  } = params;

  const byKey = new Map<string, DisplayChatMessage>();
  const seenClientIds = new Set<string>();

  for (const msg of scopedHistory) {
    if (blockedUids.has(msg.senderUid) || mutedUids.has(msg.senderUid)) continue;
    const cid = msg.clientMsgId;
    if (cid) {
      seenClientIds.add(`${msg.senderUid}:${cid}`);
    }
    const candidate: DisplayChatMessage = {
      key: cid
        ? `c:${msg.senderUid}:${cid}`
        : msg.id
          ? `id:${msg.id}`
          : `m:${msg.senderUid}:${msg.createdAt}:${msg.message}`,
      id: msg.id,
      clientMsgId: cid,
      senderUid: msg.senderUid,
      senderName: msg.senderName,
      message: censorProfanity(msg.message || ''),
      channel: 'local',
      createdAtMs: msg.createdAt,
      status: 'sent',
    };

    // Cegah duplikasi antara riwayat simulasi/RTDB (ber-clientMsgId) & gema Firestore world_presence (tanpa clientMsgId)
    let matchedExistingKey: string | null = null;
    for (const [k, existing] of byKey.entries()) {
      if (isMatchingLocalEcho(existing, candidate)) {
        matchedExistingKey = k;
        break;
      }
    }
    if (matchedExistingKey) {
      const existing = byKey.get(matchedExistingKey)!;
      if (!existing.clientMsgId && candidate.clientMsgId) {
        byKey.delete(matchedExistingKey);
        byKey.set(candidate.key, candidate);
      }
      continue;
    }

    byKey.set(candidate.key, candidate);
  }

  for (const opt of optimistic) {
    if (opt.channel !== 'local') continue;
    if (opt.clientMsgId && seenClientIds.has(`${opt.senderUid}:${opt.clientMsgId}`)) {
      continue;
    }
    let echoed = false;
    for (const existing of byKey.values()) {
      if (isMatchingLocalEcho(existing, opt)) {
        echoed = true;
        break;
      }
    }
    if (echoed) continue;
    byKey.set(opt.key, { ...opt, message: censorProfanity(opt.message) });
  }

  const sorted = Array.from(byKey.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
  return sorted.length > maxItems ? sorted.slice(-maxItems) : sorted;
}

export function countUnreadSince(
  items: DisplayChatMessage[],
  lastSeenAtMs: number,
  selfUid: string
): number {
  let count = 0;
  for (const item of items) {
    if (item.status === 'sent' && item.senderUid !== selfUid && item.createdAtMs > lastSeenAtMs) {
      count += 1;
    }
  }
  return count;
}
