import { beforeEach, describe, expect, it } from 'vitest';
import socialConfig from '../../../../functions/src/config/social.json';
import {
  formatLocationShareToken,
  normalizeSocialPrivacy,
  parseLocationShareToken,
  sanitizeSocialMessage,
} from '../../../../functions/src/helpers/social';
import {
  PHONE_APP_REGISTRY,
  getPhoneAppAccess,
  getPhoneAppById,
} from '../../ui/phone/appRegistry';
import {
  buildPhoneNotifications,
  countUnmutedUnreadNotifications,
} from '../../ui/phone/notificationsHelper';
import { localSimulation, type LocalSimulationState } from '../localSimulation';

function setupAliceForPhoneTests() {
  localSimulation.reset();
  localSimulation.activateNewCharacter('uid_alice', {
    name: 'Teh Alice',
    username: 'alice.ccl',
    gender: 'perempuan',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
  });
  localSimulation.setSocialDirectoryForTest([
    {
      uid: 'uid_bob',
      username: 'bob.ccl',
      characterName: 'Bob',
    },
    {
      uid: 'uid_private',
      username: 'priv.warga',
      characterName: 'Warga Privat',
      socialPrivacy: {
        searchable: false,
        allowFriendRequests: 'none',
        allowDmFrom: 'friends',
        showOnlineStatus: false,
        showZoneActivity: false,
      },
    },
    {
      uid: 'uid_dm_friends',
      username: 'dm.teman',
      characterName: 'Kang Dedi',
      socialPrivacy: {
        searchable: true,
        allowFriendRequests: 'everyone',
        allowDmFrom: 'friends',
        showOnlineStatus: true,
        showZoneActivity: true,
      },
    },
  ]);
}

describe('Ponsel In-Game CicalengkaOS (Step 5)', () => {
  beforeEach(() => {
    localSimulation.reset();
  });

  it('menyimpan dan menegakkan privasi sosial (searchable, allowFriendRequests, allowDmFrom)', () => {
    setupAliceForPhoneTests();

    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    // Update privasi diri sendiri
    const updated = localSimulation.updateSocialPrivacy({
      searchable: false,
      allowFriendRequests: 'none',
      allowDmFrom: 'friends',
      showOnlineStatus: false,
      showZoneActivity: false,
    });
    expect(updated.ok).toBe(true);
    expect(state.character?.socialPrivacy).toEqual({
      searchable: false,
      allowFriendRequests: 'none',
      allowDmFrom: 'friends',
      showOnlineStatus: false,
      showZoneActivity: false,
    });

    // searchable=false menyembunyikan warga dari searchPlayers
    const searchPriv = localSimulation.searchPlayers('priv');
    expect(searchPriv.results.length).toBe(0);

    // allowFriendRequests='none' menolak ajakan berteman
    expect(() =>
      localSimulation.sendFriendRequest({
        targetUid: 'uid_private',
        targetUsername: 'priv.warga',
        targetName: 'Warga Privat',
      })
    ).toThrow(/menonaktifkan permintaan teman/i);

    // allowDmFrom='friends' menolak DM dari bukan teman
    expect(() =>
      localSimulation.sendDirectMessage({
        targetUid: 'uid_dm_friends',
        text: 'Halo Kang Dedi!',
      })
    ).toThrow(/hanya menerima pesan pribadi dari teman/i);

    // Setelah berteman, DM menjadi diizinkan
    const req = localSimulation.injectIncomingFriendRequestForTest({
      uid: 'uid_dm_friends',
      name: 'Kang Dedi',
      username: 'dm.teman',
    });
    localSimulation.respondFriendRequest(req.id, true);
    const dmOk = localSimulation.sendDirectMessage({
      targetUid: 'uid_dm_friends',
      text: 'Sekarang sudah berteman!',
      clientMsgId: 'dm_friend_ok',
    });
    expect(dmOk.ok).toBe(true);

    unsub();
  });

  it('menghitung aturan akses aplikasi HP pada mode tahanan, berkendara, dan shift kerja', () => {
    const messagesApp = getPhoneAppById('messages')!;
    const mapApp = getPhoneAppById('map')!;
    const bankApp = getPhoneAppById('bank')!;
    const lawApp = getPhoneAppById('law')!;

    // Normal: semua diizinkan penuh
    for (const app of PHONE_APP_REGISTRY) {
      const access = getPhoneAppAccess(app, {
        isJailed: false,
        isDriving: false,
        isShiftLocked: false,
      });
      expect(access.allowed).toBe(true);
      expect(access.readOnly).toBe(false);
    }

    // Mode tahanan: Pesan & Hukum tetap bisa, Peta & Bank dikunci
    expect(
      getPhoneAppAccess(messagesApp, { isJailed: true, isDriving: false, isShiftLocked: false })
        .allowed
    ).toBe(true);
    expect(
      getPhoneAppAccess(lawApp, { isJailed: true, isDriving: false, isShiftLocked: false }).allowed
    ).toBe(true);
    expect(
      getPhoneAppAccess(mapApp, { isJailed: true, isDriving: false, isShiftLocked: false }).allowed
    ).toBe(false);
    expect(
      getPhoneAppAccess(bankApp, { isJailed: true, isDriving: false, isShiftLocked: false }).allowed
    ).toBe(false);

    // Mode berkendara: Pesan & Peta hanya baca, Bank diblokir
    const msgDriving = getPhoneAppAccess(messagesApp, {
      isJailed: false,
      isDriving: true,
      isShiftLocked: false,
    });
    expect(msgDriving.allowed).toBe(true);
    expect(msgDriving.readOnly).toBe(true);
    expect(
      getPhoneAppAccess(mapApp, { isJailed: false, isDriving: true, isShiftLocked: false })
        .readOnly
    ).toBe(true);
    expect(
      getPhoneAppAccess(bankApp, { isJailed: false, isDriving: true, isShiftLocked: false })
        .allowed
    ).toBe(false);

    // Shift non-rute aktif: Peta & Bank dikunci, Pesan tetap aktif
    expect(
      getPhoneAppAccess(bankApp, { isJailed: false, isDriving: false, isShiftLocked: true })
        .allowed
    ).toBe(false);
    expect(
      getPhoneAppAccess(messagesApp, { isJailed: false, isDriving: false, isShiftLocked: true })
        .allowed
    ).toBe(true);
  });

  it('menggabungkan pusat notifikasi dan menghitung unread yang belum dibisukan/dibaca', () => {
    setupAliceForPhoneTests();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });
    const char = state.character!;
    unsub();
    const items = buildPhoneNotifications({
      character: char,
      friendRequests: [
        {
          id: 'fr_1',
          uids: ['uid_alice', 'uid_bob'],
          fromUid: 'uid_bob',
          fromName: 'Bob',
          fromUsername: 'bob.ccl',
          toUid: 'uid_alice',
          toName: 'Teh Alice',
          status: 'pending',
          createdAtMs: 1000,
          updatedAtMs: 1000,
        },
      ],
      dmThreads: [
        {
          id: 'uid_alice__uid_bob',
          memberUids: ['uid_alice', 'uid_bob'],
          memberMeta: {
            uid_alice: { name: 'Teh Alice' },
            uid_bob: { name: 'Bob', username: 'bob.ccl' },
          },
          lastMessageText: 'Posisi di mana?',
          lastMessageAtMs: 2000,
          lastSenderUid: 'uid_bob',
          unreadCounts: { uid_alice: 2, uid_bob: 0 },
          createdAtMs: 1500,
          updatedAtMs: 2000,
        },
      ],
      myGroupMemberships: [],
      bills: [
        {
          id: 'bill_1',
          uid: 'uid_alice',
          billType: 'rent',
          title: 'Sewa Kontrakan',
          periodIndex: 1,
          baseAmount: 250000,
          lateFee: 0,
          totalDue: 250000,
          dueAtMs: 500,
          status: 'unpaid',
        },
      ],
      offers: [],
      vehicleNotifications: [],
      questLogs: [],
      isJailed: false,
      wantedLevel: 2,
      nowMs: 3000,
    });

    expect(items.length).toBe(4);
    expect(items[0].category).toBe('bills'); // critical overdue urut paling atas
    expect(countUnmutedUnreadNotifications(items, [], [])).toBe(4);
    expect(countUnmutedUnreadNotifications(items, ['bills', 'law'], [])).toBe(2);
    expect(countUnmutedUnreadNotifications(items, [], [items[0].id])).toBe(3);
  });

  it('memformat dan mem-parse token berbagi lokasi tanpa memicu filter tautan', () => {
    const token = formatLocationShareToken({
      zone: 'cicalengka',
      x: 12.34,
      z: -45.67,
      label: 'Alun-Alun Cicalengka',
    });
    expect(token).toBe('[LOKASI|cicalengka|12.3|-45.7|Alun-Alun Cicalengka]');
    expect(sanitizeSocialMessage(token, socialConfig.dmMaxMessageLength)).toBe(token);

    const parsed = parseLocationShareToken(token);
    expect(parsed).toEqual({
      zone: 'cicalengka',
      x: 12.3,
      z: -45.7,
      label: 'Alun-Alun Cicalengka',
    });

    expect(normalizeSocialPrivacy({ searchable: false }).searchable).toBe(false);
    expect(normalizeSocialPrivacy(null)).toEqual(socialConfig.defaultPrivacy);
  });
});
