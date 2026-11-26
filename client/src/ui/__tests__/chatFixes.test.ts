import { describe, expect, it, vi } from 'vitest';
import chatConfig from '../../../../functions/src/config/chat.json';
import {
  normalizeSpamComparison,
  sanitizeAndFilterMessage,
} from '../../../../functions/src/helpers/profanity';
import type { ChatLogDoc, RTDBLocalChat } from '../../types/game';
import { clearKeysRecord, isTextInputElement } from '../../world3d/inputGuard';
import {
  computeLocalChatBubbles,
  computeVisibleLocalChatHistory,
} from '../../world3d/multiplayerCulling';
import { createMultiplayerListenerTracker } from '../../world3d/useMultiplayerSync';
import { mapWorldPresenceDoc } from '../../world3d/worldPresenceFirestore';
import {
  countUnreadSince,
  createClientMsgId,
  type DisplayChatMessage,
  GLOBAL_CHAT_QUERY_SPEC,
  isScrollNearBottom,
  mergeGlobalChatMessages,
  mergeLocalChatMessages,
} from '../chatStateHelpers';

describe('Langkah 2: Perbaikan Chat & Listener Stabil', () => {
  it('query chat global memakai orderBy createdAt desc dan pagination tidak menghilangkan pesan terbaru (>150 pesan)', () => {
    expect(GLOBAL_CHAT_QUERY_SPEC.collection).toBe('chat_logs');
    expect(GLOBAL_CHAT_QUERY_SPEC.channel).toBe('global');
    expect(GLOBAL_CHAT_QUERY_SPEC.orderByField).toBe('createdAt');
    expect(GLOBAL_CHAT_QUERY_SPEC.orderDirection).toBe('desc');
    expect(GLOBAL_CHAT_QUERY_SPEC.pageSize).toBe(chatConfig.globalPageSize);

    // Simulasi 180 pesan global: 50 terbaru di liveDocs + 50 sebelumnya di olderDocs
    const baseMs = 1_700_000_000_000;
    const allDocs: ChatLogDoc[] = Array.from({ length: 180 }, (_, idx) => ({
      id: `doc_${idx}`,
      senderUid: idx % 2 === 0 ? 'u1' : 'u2',
      senderName: idx % 2 === 0 ? 'Kang Asep' : 'Teh Nining',
      message: `Pesan ke-${idx}`,
      channel: 'global',
      createdAt: baseMs + idx * 1000,
    }));

    const liveNewestFirst = allDocs.slice(-50).reverse();
    const olderPage = allDocs.slice(-100, -50).reverse();

    const merged = mergeGlobalChatMessages({
      liveDocs: liveNewestFirst,
      olderDocs: olderPage,
      optimistic: [],
      blockedUids: new Set(),
      mutedUids: new Set(),
      maxItems: 100,
    });

    expect(merged).toHaveLength(100);
    // Urutan kronologis lama -> baru, dan pesan terbaru (179) PASTI ada di akhir
    expect(merged[0].message).toBe('Pesan ke-80');
    expect(merged[merged.length - 1].message).toBe('Pesan ke-179');
  });

  it('optimistic send deduplikasi lewat clientMsgId dan retry mempertahankan clientMsgId tanpa duplikat', () => {
    const cid = createClientMsgId('u1');
    expect(cid.startsWith('u1_')).toBe(true);

    const optPending: DisplayChatMessage = {
      key: `opt:${cid}`,
      clientMsgId: cid,
      senderUid: 'u1',
      senderName: 'Kang Asep',
      message: 'Halo Stasiun!',
      channel: 'global',
      createdAtMs: 1000,
      status: 'pending',
    };

    // 1) Sebelum snapshot server tiba: pesan optimistik tampil 1x
    const beforeServer = mergeGlobalChatMessages({
      liveDocs: [],
      olderDocs: [],
      optimistic: [optPending],
      blockedUids: new Set(),
      mutedUids: new Set(),
    });
    expect(beforeServer).toHaveLength(1);
    expect(beforeServer[0].status).toBe('pending');

    // 2) Saat snapshot server tiba membawa clientMsgId yang sama: tetap 1x (sent) tanpa duplikat
    const afterServer = mergeGlobalChatMessages({
      liveDocs: [
        {
          id: `g_u1_${cid}`,
          clientMsgId: cid,
          senderUid: 'u1',
          senderName: 'Kang Asep',
          message: 'Halo Stasiun!',
          channel: 'global',
          createdAt: 1050,
        },
      ],
      olderDocs: [],
      optimistic: [optPending],
      blockedUids: new Set(),
      mutedUids: new Set(),
    });
    expect(afterServer).toHaveLength(1);
    expect(afterServer[0].status).toBe('sent');
    expect(afterServer[0].id).toBe(`g_u1_${cid}`);

    // 3) Jalur lokal gagal -> retry tetap memakai key & clientMsgId yang sama
    const failedLocal: DisplayChatMessage = {
      key: `opt:${cid}`,
      clientMsgId: cid,
      senderUid: 'u1',
      senderName: 'Kang Asep',
      message: 'Punten kang',
      channel: 'local',
      createdAtMs: 2000,
      status: 'failed',
      errorText: 'Koneksi lambat',
    };
    const mergedFailed = mergeLocalChatMessages({
      scopedHistory: [],
      optimistic: [failedLocal],
      blockedUids: new Set(),
      mutedUids: new Set(),
    });
    expect(mergedFailed).toHaveLength(1);
    expect(mergedFailed[0].status).toBe('failed');
    expect(mergedFailed[0].clientMsgId).toBe(cid);
  });

  it('chat lokal terisolasi oleh radius, zona, ruangan interior, rumah, usaha, serta blokir', () => {
    const now = 100_000;
    const msgs: RTDBLocalChat[] = [
      {
        id: 'm1',
        senderUid: 'u2',
        senderName: 'Dekat Luar',
        message: 'Wilujeng enjing!',
        x: 10,
        z: -30,
        zone: 'cicalengka',
        interiorId: null,
        homeId: null,
        businessId: null,
        createdAt: now - 2000,
      },
      {
        id: 'm2',
        senderUid: 'u3',
        senderName: 'Jauh Luar',
        message: 'Tidak terdengar',
        x: 70,
        z: 70,
        zone: 'cicalengka',
        interiorId: null,
        homeId: null,
        businessId: null,
        createdAt: now - 2000,
      },
      {
        id: 'm3',
        senderUid: 'u4',
        senderName: 'Zona Lain',
        message: 'Di Rancaekek',
        x: 10,
        z: -30,
        zone: 'rancaekek',
        interiorId: null,
        homeId: null,
        businessId: null,
        createdAt: now - 2000,
      },
      {
        id: 'm4',
        senderUid: 'u5',
        senderName: 'Di Interior Polsek',
        message: 'Lapor pak',
        x: 0,
        z: 0,
        zone: 'cicalengka',
        interiorId: 'polsek',
        homeId: null,
        businessId: null,
        createdAt: now - 1500,
      },
      {
        id: 'm5',
        senderUid: 'u6',
        senderName: 'Di Rumah Kos',
        message: 'Pesan di dalam rumah',
        x: 0,
        z: 0,
        zone: 'cicalengka',
        interiorId: null,
        homeId: 'kos_1',
        businessId: null,
        createdAt: now - 1200,
      },
      {
        id: 'm6',
        senderUid: 'u7',
        senderName: 'Pemain Diblokir',
        message: 'Pesan spam',
        x: 12,
        z: -31,
        zone: 'cicalengka',
        interiorId: null,
        homeId: null,
        businessId: null,
        createdAt: now - 1000,
      },
    ];

    // Saat berada di luar ruangan (Cicalengka, posisi x=10, z=-30)
    const outsideHistory = computeVisibleLocalChatHistory({
      messages: msgs,
      myX: 10,
      myZ: -30,
      myZone: 'cicalengka',
      blockedUids: new Set(['u7']),
      nowMs: now,
    });
    expect(outsideHistory.map((m) => m.id)).toEqual(['m1']);

    const outsideBubbles = computeLocalChatBubbles({
      messages: msgs,
      myX: 10,
      myZ: -30,
      myZone: 'cicalengka',
      blockedUids: new Set(['u7']),
      nowMs: now,
    });
    expect(Object.keys(outsideBubbles)).toEqual(['u2']);

    // Saat masuk ke interior polsek, hanya pesan interior polsek yang tampil
    const interiorHistory = computeVisibleLocalChatHistory({
      messages: msgs,
      myX: 0,
      myZ: 0,
      myZone: 'cicalengka',
      interiorRoomId: 'polsek',
      nowMs: now,
    });
    expect(interiorHistory.map((m) => m.id)).toEqual(['m4']);

    // Saat masuk ke rumah kos_1, hanya pesan rumah kos_1 yang tampil
    const homeHistory = computeVisibleLocalChatHistory({
      messages: msgs,
      myX: 0,
      myZ: 0,
      myZone: 'cicalengka',
      inHomeId: 'kos_1',
      nowMs: now,
    });
    expect(homeHistory.map((m) => m.id)).toEqual(['m5']);
  });

  it('mapWorldPresenceDoc memetakan zone, homeId, dan businessId untuk isolasi chat mode fallback', () => {
    const now = 500_000;
    const mapped = mapWorldPresenceDoc(
      'u2',
      {
        uid: 'u2',
        name: 'Teh Nining',
        gender: 'perempuan',
        skinColor: '#e0ac69',
        hairColor: '#1e1b18',
        shirtColor: '#2563eb',
        pantsColor: '#1e293b',
        x: 5,
        y: 0.5,
        z: -40,
        rotY: 0,
        anim: 'idle',
        zone: 'stasiun',
        currentZone: 'cicalengka',
        online: true,
        inTrain: false,
        inBusinessId: 'biz_warung_1',
        chatText: 'Silakan masuk warung!',
        chatAtMs: now - 1000,
        updatedAt: { toMillis: () => now - 500 },
      },
      now
    );

    expect(mapped).not.toBeNull();
    expect(mapped?.chatMsg?.zone).toBe('cicalengka');
    expect(mapped?.chatMsg?.businessId).toBe('biz_warung_1');
    expect(mapped?.chatMsg?.homeId).toBeNull();
  });

  it('lifecycle listener stabil per uid dan tidak pasang-lepas saat stat/posisi berubah', () => {
    const tracker = createMultiplayerListenerTracker();
    const unsubFn = vi.fn();
    const subscribe = vi.fn(() => unsubFn);

    // Mount pertama untuk uid 'player_1'
    const cleanup1 = tracker.syncKey('player_1', subscribe);
    expect(cleanup1).toBeTypeOf('function');
    expect(tracker.getCounts()).toEqual({ attachCount: 1, detachCount: 0, activeKey: 'player_1' });

    // Simulasi ratusan pembaruan objek character (lapar, uang, koordinat) dengan uid yang sama
    for (let i = 0; i < 20; i++) {
      const noOp = tracker.syncKey('player_1', subscribe);
      expect(noOp).toBeNull();
    }
    expect(tracker.getCounts()).toEqual({ attachCount: 1, detachCount: 0, activeKey: 'player_1' });
    expect(unsubFn).not.toHaveBeenCalled();

    // Unmount bersih saat keluar / ganti akun
    cleanup1?.();
    expect(unsubFn).toHaveBeenCalledTimes(1);
    expect(tracker.getCounts()).toEqual({ attachCount: 1, detachCount: 1, activeKey: null });
  });

  it('lencana belum dibaca & smart autoscroll bekerja akurat', () => {
    const items: DisplayChatMessage[] = [
      {
        key: '1',
        senderUid: 'self',
        senderName: 'Saya',
        message: 'Halo',
        channel: 'local',
        createdAtMs: 5000,
        status: 'sent',
      },
      {
        key: '2',
        senderUid: 'u2',
        senderName: 'Budi',
        message: 'Hai!',
        channel: 'local',
        createdAtMs: 6000,
        status: 'sent',
      },
      {
        key: '3',
        senderUid: 'u3',
        senderName: 'Siti',
        message: 'Apa kabar?',
        channel: 'local',
        createdAtMs: 7000,
        status: 'pending', // belum sent
      },
    ];
    expect(countUnreadSince(items, 4000, 'self')).toBe(1);
    expect(isScrollNearBottom(460, 600, 100)).toBe(true); // sisa 40px <= 48px
    expect(isScrollNearBottom(300, 600, 100)).toBe(false); // user sedang baca riwayat lama
  });

  it('filter profanity, tautan spam, huruf berulang, dan proteksi input WASD berjalan aman', () => {
    expect(sanitizeAndFilterMessage('Halo warga   Cicalengka!')).toBe('Halo warga Cicalengka!');
    expect(sanitizeAndFilterMessage('Cek https://promo-palsu.xyz segera!')).toBe(
      'Cek [tautan] segera!'
    );
    expect(() => sanitizeAndFilterMessage('https://promo-palsu.xyz')).toThrow();
    expect(sanitizeAndFilterMessage('dasar g.o.b.l.o.k')).toContain('*');
    expect(sanitizeAndFilterMessage('haaaaaaaaaaaalo')).toBe('haaaalo');
    expect(normalizeSpamComparison('HALO!!!  Warga')).toBe('halo warga');

    expect(isTextInputElement({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isTextInputElement({ tagName: 'textarea' } as unknown as EventTarget)).toBe(true);
    expect(isTextInputElement({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isTextInputElement({ tagName: 'CANVAS' } as unknown as EventTarget)).toBe(false);

    const keys: Record<string, boolean> = { KeyW: true, KeyA: true, KeyS: false };
    clearKeysRecord(keys);
    expect(keys).toEqual({ KeyW: false, KeyA: false, KeyS: false });
  });
});
