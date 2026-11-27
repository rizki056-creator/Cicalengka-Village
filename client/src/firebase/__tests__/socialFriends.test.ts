import { beforeEach, describe, expect, it } from 'vitest';
import socialConfig from '../../../../functions/src/config/social.json';
import {
  buildFriendPairId,
  computeUsernameCooldownRemainingMs,
  normalizeUsername,
  validateUsernameFormat,
} from '../../../../functions/src/helpers/social';
import { localSimulation } from '../localSimulation';

function setupTestCharacter(username?: string) {
  localSimulation.reset();
  localSimulation.activateNewCharacter('uid_alice', {
    name: 'Teh Alice',
    ...(username ? { username } : {}),
    gender: 'perempuan',
    skinColor: '#e0ac69',
    hairColor: '#1e1b18',
    shirtColor: '#2563eb',
    pantsColor: '#1e293b',
  });
}

describe('Sistem Username Unik, Pertemanan & Blokir (Step 4)', () => {
  beforeEach(() => {
    localSimulation.reset();
  });

  it('memvalidasi & menormalkan format username sesuai config/social.json', () => {
    expect(normalizeUsername('  @Teh.Alice_01  ')).toBe('teh.alice_01');
    expect(validateUsernameFormat('@teh.alice_01', socialConfig)).toEqual({
      ok: true,
      username: 'teh.alice_01',
    });

    // Terlalu pendek / terlalu panjang
    expect(validateUsernameFormat('ab', socialConfig).ok).toBe(false);
    expect(validateUsernameFormat('a'.repeat(19), socialConfig).ok).toBe(false);

    // Karakter terlarang & titik tidak sah
    expect(validateUsernameFormat('teh alice', socialConfig).ok).toBe(false);
    expect(validateUsernameFormat('.alice', socialConfig).ok).toBe(false);
    expect(validateUsernameFormat('alice.', socialConfig).ok).toBe(false);
    expect(validateUsernameFormat('teh..alice', socialConfig).ok).toBe(false);

    // Reserved & kata kasar
    expect(validateUsernameFormat('admin', socialConfig).ok).toBe(false);
    expect(validateUsernameFormat('polsek', socialConfig).ok).toBe(false);
    expect(validateUsernameFormat('anjing.warga', socialConfig).ok).toBe(false);
  });

  it('membentuk pairId teman deterministik & menghitung cooldown ganti username', () => {
    expect(buildFriendPairId('uid_b', 'uid_a')).toBe('uid_a__uid_b');
    expect(buildFriendPairId('uid_a', 'uid_b')).toBe('uid_a__uid_b');

    const now = 1_700_000_000_000;
    expect(computeUsernameCooldownRemainingMs(undefined, now, socialConfig)).toBe(0);
    expect(computeUsernameCooldownRemainingMs(now - 10_000, now, socialConfig)).toBe(
      socialConfig.usernameCooldownMs - 10_000
    );
    expect(
      computeUsernameCooldownRemainingMs(now - socialConfig.usernameCooldownMs - 1, now, socialConfig)
    ).toBe(0);
  });

  it('mengklaim username saat buat karakter maupun sesudahnya dan menegakkan keunikan + cooldown', () => {
    // Tolak jika username sudah dipakai warga lain saat buat karakter
    expect(() => setupTestCharacter('kang.ujang')).toThrow(/sudah dipakai/i);

    setupTestCharacter('teh.alice');
    let snapshot: ReturnType<typeof localSimulation.claimUsername> | undefined;
    const unsub = localSimulation.subscribe((s) => {
      if (s.character?.username) {
        // verify character stores lowercase username
        expect(s.character.username).toBe('teh.alice');
      }
    });
    unsub();

    // Klaim nama yang sama idempoten
    snapshot = localSimulation.claimUsername('@teh.alice');
    expect(snapshot.unchanged).toBe(true);

    // Ganti langsung kena cooldown 24 jam
    expect(() => localSimulation.claimUsername('alice.baru')).toThrow(/jam/i);

    // Buat karakter tanpa username lalu klaim lewat claimUsername
    setupTestCharacter();
    expect(() => localSimulation.claimUsername('teh.siti')).toThrow(/sudah dipakai/i);
    const claimed = localSimulation.claimUsername('@alice.ccl');
    expect(claimed.ok).toBe(true);
    expect(claimed.username).toBe('alice.ccl');
    expect(claimed.unchanged).toBe(false);
  });

  it('mencari pemain berdasarkan prefix/substring username, nama karakter, serta peer online dan menyembunyikan diri sendiri serta pemain terblokir', () => {
    setupTestCharacter('alice.ccl');
    localSimulation.setSocialDirectoryForTest([
      { uid: 'uid_bob', username: 'bob.ccl', characterName: 'Bob' },
      { uid: 'uid_budi', username: 'budi.pasar', characterName: 'Budi' },
      { uid: 'uid_ujang', username: 'kang.ujang', characterName: 'Kang Ujang' },
      { uid: 'uid_blocked_me', username: 'bambang.x', characterName: 'Bambang', blockedByTarget: true },
    ]);

    expect(() => localSimulation.searchPlayers('b')).toThrow(/minimal 2/i);

    const res = localSimulation.searchPlayers('@bu');
    expect(res.results).toEqual([{ uid: 'uid_budi', username: 'budi.pasar', characterName: 'Budi' }]);

    const resBo = localSimulation.searchPlayers('bo');
    expect(resBo.results.map((r) => r.uid)).toEqual(['uid_bob']);

    // Substring pada username ("ujang" -> "kang.ujang") dan pencarian lewat nama karakter ("Kang Ujang")
    const resSub = localSimulation.searchPlayers('ujang');
    expect(resSub.results.map((r) => r.uid)).toEqual(['uid_ujang']);

    const resName = localSimulation.searchPlayers('Kang Ujang');
    expect(resName.results.map((r) => r.uid)).toEqual(['uid_ujang']);

    // Sinkronisasi warga online yang belum punya @username tetap bisa dicari lewat nama
    localSimulation.syncDiscoveredPeers([{ uid: 'uid_warga_online', name: 'Asep Rancaekek' }]);
    const resOnline = localSimulation.searchPlayers('asep');
    expect(resOnline.results).toEqual([
      { uid: 'uid_warga_online', username: '', characterName: 'Asep Rancaekek' },
    ]);

    // Bambang yang memblokir kita tidak muncul pada pencarian "ba"
    const resBa = localSimulation.searchPlayers('ba');
    expect(resBa.results).toEqual([]);

    // Setelah kita blokir Bob, Bob hilang dari hasil pencarian
    localSimulation.toggleBlockPlayer('uid_bob', 'Bob', true);
    expect(localSimulation.searchPlayers('bo').results).toEqual([]);
  });

  it('mengelola kirim permintaan teman, terima/tolak, auto-accept berbalas, dan hapus teman', () => {
    setupTestCharacter('alice.ccl');
    localSimulation.setSocialDirectoryForTest([
      { uid: 'uid_bob', username: 'bob.ccl', characterName: 'Bob' },
      { uid: 'uid_siti', username: 'teh.siti', characterName: 'Teh Siti' },
      { uid: 'uid_charlie', username: 'charlie.st', characterName: 'Charlie' },
    ]);

    // 1. Kirim permintaan keluar lalu batalkan
    const sent = localSimulation.sendFriendRequest({ targetUsername: '@bob.ccl' });
    expect(sent.status).toBe('pending');
    expect(() => localSimulation.sendFriendRequest({ targetUid: 'uid_bob' })).toThrow(/menunggu konfirmasi/i);

    const cancelled = localSimulation.respondFriendRequest(sent.requestId, false);
    expect(cancelled.status).toBe('cancelled');

    // 2. Permintaan masuk dari Siti -> Terima -> menjadi teman
    const incomingSiti = localSimulation.injectIncomingFriendRequestForTest({
      uid: 'uid_siti',
      name: 'Teh Siti',
      username: 'teh.siti',
    });
    const accepted = localSimulation.respondFriendRequest(incomingSiti.id, true);
    expect(accepted.status).toBe('accepted');

    let friendsList: string[] = [];
    const unsub = localSimulation.subscribe((s) => {
      friendsList = s.friends.map((f) => f.friendUid);
    });
    expect(friendsList).toEqual(['uid_siti']);

    // 3. Permintaan berbalas (Charlie kirim ke Alice, lalu Alice kirim ke Charlie -> langsung accepted)
    localSimulation.injectIncomingFriendRequestForTest({
      uid: 'uid_charlie',
      name: 'Charlie',
      username: 'charlie.st',
    });
    const mutual = localSimulation.sendFriendRequest({ targetUsername: 'charlie.st' });
    expect(mutual.status).toBe('accepted');
    expect(friendsList).toContain('uid_charlie');

    // 4. Hapus teman
    localSimulation.removeFriend('uid_siti');
    expect(friendsList).not.toContain('uid_siti');
    unsub();
  });

  it('memutuskan pertemanan dan permintaan teman secara atomik saat memblokir pemain', () => {
    setupTestCharacter('alice.ccl');
    localSimulation.setSocialDirectoryForTest([
      { uid: 'uid_bob', username: 'bob.ccl', characterName: 'Bob' },
      { uid: 'uid_siti', username: 'teh.siti', characterName: 'Teh Siti' },
    ]);

    const inc = localSimulation.injectIncomingFriendRequestForTest({
      uid: 'uid_bob',
      name: 'Bob',
      username: 'bob.ccl',
    });
    localSimulation.respondFriendRequest(inc.id, true);
    localSimulation.sendFriendRequest({ targetUsername: 'teh.siti' });

    let friendCount = 0;
    let reqCount = 0;
    const unsub = localSimulation.subscribe((s) => {
      friendCount = s.friends.length;
      reqCount = s.friendRequests.length;
    });
    expect(friendCount).toBe(1);
    expect(reqCount).toBe(2);

    // Blokir Bob: menghapus Bob dari friends & friendRequests
    localSimulation.toggleBlockPlayer('uid_bob', 'Bob', true);
    expect(friendCount).toBe(0);
    expect(reqCount).toBe(1);

    // Tidak bisa kirim permintaan teman saat terblokir
    expect(() => localSimulation.sendFriendRequest({ targetUid: 'uid_bob' })).toThrow(/blokir/i);

    // Blokir Siti yang masih pending -> pending request terhapus
    localSimulation.toggleBlockPlayer('uid_siti', 'Teh Siti', true);
    expect(reqCount).toBe(0);

    // Buka blokir Bob -> bisa kirim permintaan lagi
    localSimulation.toggleBlockPlayer('uid_bob', 'Bob', false);
    const reSent = localSimulation.sendFriendRequest({ targetUid: 'uid_bob' });
    expect(reSent.status).toBe('pending');
    unsub();
  });
});
