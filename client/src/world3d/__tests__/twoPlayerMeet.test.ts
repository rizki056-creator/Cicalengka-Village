import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CharacterDoc, RTDBLocalChat, RTDBPlayer, RTDBPresence } from '../../types/game';
import {
  computeLocalChatBubbles,
  computeVisibleRemotePlayers,
  REMOTE_PLAYER_STALE_MS,
} from '../multiplayerCulling';
import {
  buildWorldPresenceWritePayload,
  mapWorldPresenceDoc,
} from '../worldPresenceFirestore';
import {
  computeNearbyPlayers,
  getMeetingGreetingText,
  getMeetingQuickPhrases,
} from '../nearbyPlayers';
import { mergeLocalChatMessages } from '../../ui/chatStateHelpers';

function makeCharacter(uid: string, name: string, overrides: Partial<CharacterDoc> = {}): CharacterDoc {
  const now = 1_750_000_000_000;
  return {
    uid,
    name,
    nameLower: name.toLowerCase(),
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    money: 150_000,
    health: 95,
    hygiene: 90,
    mood: 80,
    currentZone: 'cicalengka',
    skills: { komunikasi: 2, fisik: 2, hitung: 2, teknis: 2 },
    currentJob: null,
    activeShift: null,
    activeTrip: null,
    activeClinic: null,
    activeCourse: null,
    faintedCount: 0,
    lastPosition: { x: 0, y: 0.5, z: -20, rotY: 0 },
    reputation: 50,
    homeless: false,
    currentHomeId: 'prop_kos_1',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeRtdbPlayer(
  uid: string,
  name: string,
  x: number,
  z: number,
  updatedAt: number,
  overrides: Partial<RTDBPlayer & { roomId?: string }> = {}
): RTDBPlayer & { roomId?: string } {
  return {
    uid,
    name,
    gender: 'laki-laki',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
    x,
    y: 0.5,
    z,
    rotY: 0,
    anim: 'idle',
    zone: 'stasiun',
    currentZone: 'cicalengka',
    updatedAt,
    ...overrides,
  };
}

describe('Uji Pertemuan 2 Player (RTDB + Fallback Firestore Live Presence)', () => {
  it('1. Dua pemain di zona yang sama & jarak <= 50m saling melihat secara timbal balik', () => {
    const now = 1_750_000_000_000;
    const p1 = makeRtdbPlayer('uid_player_1', 'Asep', 4, -18, now);
    const p2 = makeRtdbPlayer('uid_player_2', 'Budi', 10, -18, now);
    const rawPlayers = { [p1.uid]: p1, [p2.uid]: p2 };
    const presenceMap: Record<string, RTDBPresence> = {
      [p1.uid]: { online: true, lastSeen: now, currentZone: 'cicalengka' },
      [p2.uid]: { online: true, lastSeen: now, currentZone: 'cicalengka' },
    };

    const viewFromP1 = computeVisibleRemotePlayers({
      myUid: p1.uid,
      myZone: 'cicalengka',
      myX: p1.x,
      myZ: p1.z,
      nowMs: now,
      rawPlayers,
      presenceMap,
    });
    const viewFromP2 = computeVisibleRemotePlayers({
      myUid: p2.uid,
      myZone: 'cicalengka',
      myX: p2.x,
      myZ: p2.z,
      nowMs: now,
      rawPlayers,
      presenceMap,
    });

    expect(viewFromP1.onlineCount).toBe(2);
    expect(viewFromP1.remotePlayers.map((p) => p.uid)).toEqual(['uid_player_2']);
    expect(viewFromP1.appearances['uid_player_2']?.name).toBe('Budi');

    expect(viewFromP2.onlineCount).toBe(2);
    expect(viewFromP2.remotePlayers.map((p) => p.uid)).toEqual(['uid_player_1']);
    expect(viewFromP2.appearances['uid_player_1']?.name).toBe('Asep');
  });

  it('2. Jarak > 50m di-cull dari render 3D lalu muncul saat salah satu berjalan mendekat <= 50m', () => {
    const now = 1_750_000_000_000;
    const p1 = makeRtdbPlayer('uid_p1', 'Asep', 0, 0, now);
    const p2Far = makeRtdbPlayer('uid_p2', 'Budi', 51, 0, now);

    const farView = computeVisibleRemotePlayers({
      myUid: p1.uid,
      myZone: 'cicalengka',
      myX: p1.x,
      myZ: p1.z,
      nowMs: now,
      rawPlayers: { [p1.uid]: p1, [p2Far.uid]: p2Far },
    });
    expect(farView.onlineCount).toBe(2);
    expect(farView.remotePlayers).toHaveLength(0);

    const p2Near = makeRtdbPlayer('uid_p2', 'Budi', 49.5, 0, now + 2000);
    const nearView = computeVisibleRemotePlayers({
      myUid: p1.uid,
      myZone: 'cicalengka',
      myX: p1.x,
      myZ: p1.z,
      nowMs: now + 2000,
      rawPlayers: { [p1.uid]: p1, [p2Near.uid]: p2Near },
    });
    expect(nearView.remotePlayers.map((p) => p.uid)).toEqual(['uid_p2']);
  });

  it('3. Zona berbeda terisolasi hingga pemain kedua tiba di zona yang sama', () => {
    const now = 1_750_000_000_000;
    const p1 = makeRtdbPlayer('uid_p1', 'Asep', 2, -20, now, { currentZone: 'cicalengka' });
    const p2Bandung = makeRtdbPlayer('uid_p2', 'Budi', 2, -20, now, { currentZone: 'bandung' });

    const diffZoneView = computeVisibleRemotePlayers({
      myUid: p1.uid,
      myZone: 'cicalengka',
      myX: p1.x,
      myZ: p1.z,
      nowMs: now,
      rawPlayers: { [p1.uid]: p1, [p2Bandung.uid]: p2Bandung },
    });
    expect(diffZoneView.onlineCount).toBe(2);
    expect(diffZoneView.remotePlayers).toHaveLength(0);

    const p2Arrived = makeRtdbPlayer('uid_p2', 'Budi', 4, -20, now + 5000, {
      currentZone: 'cicalengka',
    });
    const sameZoneView = computeVisibleRemotePlayers({
      myUid: p1.uid,
      myZone: 'cicalengka',
      myX: p1.x,
      myZ: p1.z,
      nowMs: now + 5000,
      rawPlayers: { [p1.uid]: p1, [p2Arrived.uid]: p2Arrived },
    });
    expect(sameZoneView.remotePlayers.map((p) => p.uid)).toEqual(['uid_p2']);
  });

  it('4. Pemain diam > 90 detik tetap terlihat bila heartbeat berjalan, dan hilang bila putus koneksi', () => {
    const t0 = 1_750_000_000_000;
    const t120s = t0 + 120_000;
    const p1 = makeRtdbPlayer('uid_p1', 'Asep', 0, -20, t120s);

    // Tanpa heartbeat (updatedAt masih t0 -> > 90s stale): otomatis dianggap tidak aktif
    const p2Stale = makeRtdbPlayer('uid_p2', 'Budi', 2, -20, t0);
    const staleRes = computeVisibleRemotePlayers({
      myUid: p1.uid,
      myZone: 'cicalengka',
      myX: p1.x,
      myZ: p1.z,
      nowMs: t120s,
      rawPlayers: { [p1.uid]: p1, [p2Stale.uid]: p2Stale },
    });
    expect(staleRes.remotePlayers).toHaveLength(0);
    expect(staleRes.onlineCount).toBe(1);

    // Dengan heartbeat 15s (updatedAt di-refresh pada t0 + 105s walaupun diam di tempat)
    const p2IdleHeartbeat = makeRtdbPlayer('uid_p2', 'Budi', 2, -20, t120s - 15_000);
    const aliveRes = computeVisibleRemotePlayers({
      myUid: p1.uid,
      myZone: 'cicalengka',
      myX: p1.x,
      myZ: p1.z,
      nowMs: t120s,
      rawPlayers: { [p1.uid]: p1, [p2IdleHeartbeat.uid]: p2IdleHeartbeat },
    });
    expect(aliveRes.remotePlayers.map((p) => p.uid)).toEqual(['uid_p2']);
    expect(aliveRes.onlineCount).toBe(2);
    expect(REMOTE_PLAYER_STALE_MS).toBe(90_000);
  });

  it('5. Dua pemain bertemu di dalam instance bangunan publik yang sama, namun terisolasi antar instance & eksterior', () => {
    const now = 1_750_000_000_000;
    const p1Outside = makeRtdbPlayer('uid_p1', 'Asep', 12, -16, now);
    const p2InWarung1 = makeRtdbPlayer('uid_p2', 'Budi', 0, 2, now, { roomId: 'warung__i1' });
    const p3InWarung2 = makeRtdbPlayer('uid_p3', 'Cici', 0, 2, now, { roomId: 'warung__i2' });
    const p4InWarung1 = makeRtdbPlayer('uid_p4', 'Dedi', 1, 1, now, { roomId: 'warung__i1' });

    const presenceMap: Record<string, RTDBPresence> = {
      uid_p1: { online: true, lastSeen: now, currentZone: 'cicalengka' },
      uid_p2: { online: true, lastSeen: now, currentZone: 'cicalengka', inInteriorId: 'warung__i1' },
      uid_p3: { online: true, lastSeen: now, currentZone: 'cicalengka', inInteriorId: 'warung__i2' },
      uid_p4: { online: true, lastSeen: now, currentZone: 'cicalengka', inInteriorId: 'warung__i1' },
    };

    // P1 di eksterior tidak boleh melihat P2/P3/P4 yang sedang di dalam bangunan
    const extView = computeVisibleRemotePlayers({
      myUid: 'uid_p1',
      myZone: 'cicalengka',
      myX: p1Outside.x,
      myZ: p1Outside.z,
      nowMs: now,
      rawPlayers: {
        uid_p1: p1Outside,
        uid_p2: makeRtdbPlayer('uid_p2', 'Budi', 12, -16, now),
      },
      presenceMap,
    });
    expect(extView.remotePlayers).toHaveLength(0);

    // P2 di warung__i1 melihat P4 di warung__i1, tetapi tidak melihat P3 di warung__i2 maupun P1 di luar
    const insideView = computeVisibleRemotePlayers({
      myUid: 'uid_p2',
      myZone: 'cicalengka',
      myX: p2InWarung1.x,
      myZ: p2InWarung1.z,
      interiorRoomId: 'warung__i1',
      nowMs: now,
      rawPlayers: { uid_p1: p1Outside, uid_p2: p2InWarung1, uid_p3: p3InWarung2, uid_p4: p4InWarung1 },
      rawInteriorPlayers: { uid_p2: p2InWarung1, uid_p3: p3InWarung2, uid_p4: p4InWarung1 },
      presenceMap,
    });
    expect(insideView.remotePlayers.map((p) => p.uid)).toEqual(['uid_p4']);
  });

  it('6. Pemain di rumah pribadi, interior bisnis, atau di kereta tersembunyi dari eksterior (anti-ghosting)', () => {
    const now = 1_750_000_000_000;
    const p1 = makeRtdbPlayer('uid_p1', 'Asep', 0, -20, now);
    const pHome = makeRtdbPlayer('uid_home', 'Budi', 1, -20, now);
    const pBiz = makeRtdbPlayer('uid_biz', 'Cici', 2, -20, now);
    const pTrain = makeRtdbPlayer('uid_train', 'Dedi', 3, -20, now);

    const presenceMap: Record<string, RTDBPresence> = {
      uid_p1: { online: true, lastSeen: now, currentZone: 'cicalengka' },
      uid_home: { online: true, lastSeen: now, currentZone: 'cicalengka', inHomeId: 'prop_1' },
      uid_biz: { online: true, lastSeen: now, currentZone: 'cicalengka', inBusinessId: 'biz_warung_1' },
      uid_train: { online: true, lastSeen: now, currentZone: 'cicalengka', inTrain: true },
    };

    const rawPlayers = {
      uid_p1: p1,
      uid_home: pHome,
      uid_biz: pBiz,
      uid_train: pTrain,
    };

    const extView = computeVisibleRemotePlayers({
      myUid: 'uid_p1',
      myZone: 'cicalengka',
      myX: 0,
      myZ: -20,
      nowMs: now,
      rawPlayers,
      presenceMap,
    });
    expect(extView.onlineCount).toBe(4);
    expect(extView.remotePlayers).toHaveLength(0);

    // Pemain yang berada di dalam interior bisnis tidak melihat pemain eksterior menembus dinding
    const insideBizView = computeVisibleRemotePlayers({
      myUid: 'uid_biz',
      myZone: 'cicalengka',
      myX: 2,
      myZ: -20,
      inBusinessId: 'biz_warung_1',
      nowMs: now,
      rawPlayers,
      presenceMap,
    });
    expect(insideBizView.remotePlayers).toHaveLength(0);
    expect(insideBizView.onlineCount).toBe(4);
  });

  it('7. Fallback Firestore world_presence (saat RTDB null / AI Studio live) menyinkronkan 2 pemain & chat lokal', () => {
    const now = 1_750_000_000_000;
    const char1 = makeCharacter('uid_live_1', 'Raka Putra');
    const char2 = makeCharacter('uid_live_2', 'Siti Aminah', { gender: 'perempuan' });

    const doc1 = buildWorldPresenceWritePayload({
      character: char1,
      x: 5,
      y: 0.5,
      z: -22,
      rotY: 0.4,
      anim: 'walk',
      online: true,
      inTrain: false,
      chatText: 'Halo Siti, ketemu di Alun-Alun yuk!',
      chatAtMs: now - 1000,
      updatedAtValue: { toMillis: () => now },
    });
    const doc2 = buildWorldPresenceWritePayload({
      character: char2,
      x: 8,
      y: 0.5,
      z: -22,
      rotY: -1.1,
      anim: 'idle',
      online: true,
      inTrain: false,
      updatedAtValue: { toMillis: () => now },
    });

    // Pastikan koordinat luar batas di-clamp & schema blueprint terpenuhi
    expect(doc1.x).toBe(5);
    expect(doc1.currentZone).toBe('cicalengka');
    expect(doc1.skinColor).toMatch(/^#[0-9a-fA-F]{6}$/);

    const mapped1 = mapWorldPresenceDoc(char1.uid, doc1 as unknown as Record<string, unknown>, now)!;
    const mapped2 = mapWorldPresenceDoc(char2.uid, doc2 as unknown as Record<string, unknown>, now)!;

    const p2View = computeVisibleRemotePlayers({
      myUid: char2.uid,
      myZone: 'cicalengka',
      myX: mapped2.player.x,
      myZ: mapped2.player.z,
      nowMs: now,
      rawPlayers: {
        [mapped1.uid]: mapped1.player,
        [mapped2.uid]: mapped2.player,
      },
      presenceMap: {
        [mapped1.uid]: mapped1.presence,
        [mapped2.uid]: mapped2.presence,
      },
    });
    expect(p2View.onlineCount).toBe(2);
    expect(p2View.remotePlayers.map((p) => p.uid)).toEqual(['uid_live_1']);

    const p2Bubbles = computeLocalChatBubbles({
      messages: mapped1.chatMsg ? [mapped1.chatMsg] : [],
      myX: mapped2.player.x,
      myZ: mapped2.player.z,
      nowMs: now,
    });
    expect(p2Bubbles['uid_live_1']).toBe('Halo Siti, ketemu di Alun-Alun yuk!');
  });

  it('8. Chat lokal hanya menjangkau jarak <= 35m atau ruangan interior yang sama dalam 7 detik', () => {
    const now = 1_750_000_000_000;
    const msgs: RTDBLocalChat[] = [
      {
        senderUid: 'u_near',
        senderName: 'Dekat',
        message: 'Halo dekat!',
        x: 10,
        z: 0,
        interiorId: null,
        createdAt: now - 2000,
      },
      {
        senderUid: 'u_far',
        senderName: 'Jauh',
        message: 'Tidak terdengar',
        x: 40,
        z: 0,
        interiorId: null,
        createdAt: now - 2000,
      },
      {
        senderUid: 'u_expired',
        senderName: 'Lama',
        message: 'Sudah lewat TTL',
        x: 2,
        z: 0,
        interiorId: null,
        createdAt: now - 8500,
      },
      {
        senderUid: 'u_room',
        senderName: 'Klinik',
        message: 'Di ruang klinik',
        x: 1,
        z: 1,
        interiorId: 'klinik__i1',
        createdAt: now - 1000,
      },
    ];

    const extBubbles = computeLocalChatBubbles({
      messages: msgs,
      myX: 0,
      myZ: 0,
      interiorRoomId: null,
      nowMs: now,
    });
    expect(extBubbles).toEqual({ u_near: 'Halo dekat!' });

    const roomBubbles = computeLocalChatBubbles({
      messages: msgs,
      myX: 0,
      myZ: 0,
      interiorRoomId: 'klinik__i1',
      nowMs: now,
    });
    expect(roomBubbles).toEqual({ u_room: 'Di ruang klinik' });
  });

  it('9. Aturan RTDB database.rules.json mengizinkan reset posisi saat data sebelumnya basi (> 3000ms)', () => {
    const rulesRaw = fs.readFileSync(path.resolve(process.cwd(), 'database.rules.json'), 'utf8');
    const parsed = JSON.parse(rulesRaw) as {
      rules: {
        players: { $uid: { '.validate': string } };
        interiors: { $roomId: { players: { $uid: { '.validate': string } } } };
      };
    };

    const playerValidate = parsed.rules.players.$uid['.validate'];
    const interiorValidate = parsed.rules.interiors.$roomId.players.$uid['.validate'];

    expect(playerValidate).toContain("(now - data.child('updatedAt').val()) > 3000");
    expect(interiorValidate).toContain("(now - data.child('updatedAt').val()) > 3000");
  });

  it('10. Deteksi pertemuan 2 player (nearbyPlayers) menghormati radius 8m, histeresis, blokir, boncengan, dan bubble terbaru', () => {
    const now = 1_750_000_000_000;
    const budi = makeRtdbPlayer('uid_budi', 'Budi Santoso', 3, 0, now);
    const cici = makeRtdbPlayer('uid_cici', 'Cici', 6.5, 0, now);
    const farDedi = makeRtdbPlayer('uid_dedi', 'Dedi', 12, 0, now);
    const blockedEko = makeRtdbPlayer('uid_eko', 'Eko', 2, 0, now);
    const tandemRider = makeRtdbPlayer('uid_fajar', 'Fajar', 18, 0, now, { anim: 'passenger' });

    const nearby = computeNearbyPlayers({
      myUid: 'uid_self',
      myX: 0,
      myZ: 0,
      remotePlayers: [cici, farDedi, budi, blockedEko, tandemRider],
      blockedUids: ['uid_eko'],
      sameVehicleUids: ['uid_fajar'],
      localBubbles: {
        uid_budi: 'Halo kang!',
      },
    });

    expect(nearby.map((p) => p.uid)).toEqual(['uid_fajar', 'uid_budi', 'uid_cici']);
    expect(nearby[0].sameVehicle).toBe(true);
    expect(nearby[1].latestBubble).toBe('Halo kang!');
    expect(nearby[1].distanceMeters).toBe(3);

    // Histeresis: Cici bergeser ke 8.9m (masih tetap terdaftar bila sebelumnya sudah dekat)
    const ciciSlightlyAway = makeRtdbPlayer('uid_cici', 'Cici', 8.9, 0, now + 1000);
    const keptByHysteresis = computeNearbyPlayers({
      myUid: 'uid_self',
      myX: 0,
      myZ: 0,
      remotePlayers: [ciciSlightlyAway],
      previousNearbyUids: ['uid_cici'],
    });
    expect(keptByHysteresis.map((p) => p.uid)).toEqual(['uid_cici']);

    // Di luar radius + histeresis (> 9.5m) otomatis hilang
    const ciciTooFar = makeRtdbPlayer('uid_cici', 'Cici', 10.0, 0, now + 2000);
    const leftMeeting = computeNearbyPlayers({
      myUid: 'uid_self',
      myX: 0,
      myZ: 0,
      remotePlayers: [ciciTooFar],
      previousNearbyUids: ['uid_cici'],
    });
    expect(leftMeeting).toHaveLength(0);

    expect(getMeetingGreetingText(nearby[1])).toBe('Halo Budi!');
    expect(getMeetingQuickPhrases(false)).toContain('Halo!');
    expect(getMeetingQuickPhrases(true)).toContain('Pegangan ya!');
  });

  it('11. mergeLocalChatMessages mencegah duplikasi antara riwayat lokal ber-clientMsgId dan gema world_presence', () => {
    const now = 1_750_000_000_000;
    const merged = mergeLocalChatMessages({
      scopedHistory: [
        {
          id: 'sim_u1_1',
          clientMsgId: 'u1_abc',
          senderUid: 'u1',
          senderName: 'Asep',
          message: 'Halo Budi!',
          x: 0,
          z: 0,
          createdAt: now,
        },
        {
          // Gema balik dari Firestore world_presence (tanpa clientMsgId)
          senderUid: 'u1',
          senderName: 'Asep',
          message: 'Halo Budi!',
          x: 0,
          z: 0,
          createdAt: now + 350,
        },
        {
          senderUid: 'u2',
          senderName: 'Budi',
          message: 'Halo juga Asep!',
          x: 2,
          z: 0,
          createdAt: now + 900,
        },
      ],
      optimistic: [
        {
          key: 'opt:u1_abc',
          clientMsgId: 'u1_abc',
          senderUid: 'u1',
          senderName: 'Asep',
          message: 'Halo Budi!',
          channel: 'local',
          createdAtMs: now,
          status: 'sent',
        },
      ],
      blockedUids: new Set(),
      mutedUids: new Set(),
    });

    expect(merged).toHaveLength(2);
    expect(merged.map((m) => `${m.senderName}: ${m.message}`)).toEqual([
      'Asep: Halo Budi!',
      'Budi: Halo juga Asep!',
    ]);
  });
});
