import { beforeEach, describe, expect, it } from 'vitest';
import socialConfig from '../../../../functions/src/config/social.json';
import {
  buildDmThreadId,
  sanitizeSocialMessage,
  validateGroupName,
} from '../../../../functions/src/helpers/social';
import { localSimulation, type LocalSimulationState } from '../localSimulation';

function setupAliceWithFriends() {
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
    { uid: 'uid_bob', username: 'bob.ccl', characterName: 'Bob' },
    { uid: 'uid_siti', username: 'teh.siti', characterName: 'Teh Siti' },
    { uid: 'uid_stranger', username: 'stranger.x', characterName: 'Orang Asing' },
    { uid: 'uid_blocked_by', username: 'blocked.me', characterName: 'Dedi', blockedByTarget: true },
  ]);

  const r1 = localSimulation.injectIncomingFriendRequestForTest({
    uid: 'uid_bob',
    name: 'Bob',
    username: 'bob.ccl',
  });
  localSimulation.respondFriendRequest(r1.id, true);

  const r2 = localSimulation.injectIncomingFriendRequestForTest({
    uid: 'uid_siti',
    name: 'Teh Siti',
    username: 'teh.siti',
  });
  localSimulation.respondFriendRequest(r2.id, true);
}

describe('Sistem Pesan Pribadi (DM), Grup Obrolan & HP Warga (Step 5)', () => {
  beforeEach(() => {
    localSimulation.reset();
  });

  it('memvalidasi helper buildDmThreadId, validateGroupName, dan sanitizeSocialMessage', () => {
    expect(buildDmThreadId('uid_z', 'uid_a')).toBe('uid_a__uid_z');
    expect(buildDmThreadId('uid_a', 'uid_z')).toBe('uid_a__uid_z');

    expect(validateGroupName('  RT 02   Cicalengka ', socialConfig)).toEqual({
      ok: true,
      name: 'RT 02 Cicalengka',
    });
    expect(validateGroupName('ab', socialConfig).ok).toBe(false);
    expect(validateGroupName('A'.repeat(33), socialConfig).ok).toBe(false);
    expect(validateGroupName('Grup Anjing', socialConfig).ok).toBe(false);

    expect(sanitizeSocialMessage('Halo   warga!', socialConfig.dmMaxMessageLength)).toBe('Halo warga!');
    expect(() =>
      sanitizeSocialMessage('cek https://spam.example.com', socialConfig.dmMaxMessageLength)
    ).toThrow(/tautan/i);
  });

  it('mengirim DM, menduplikasi aman lewat clientMsgId, menandai baca, dan memblokir DM saat diblokir', () => {
    setupAliceWithFriends();

    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    const sent = localSimulation.sendDirectMessage({
      targetUid: 'uid_bob',
      text: 'Halo Bob, lagi di alun-alun?',
      clientMsgId: 'msg_dm_1',
    });
    expect(sent.ok).toBe(true);
    expect(sent.threadId).toBe('uid_alice__uid_bob');

    // Kirim ulang clientMsgId sama -> idempoten
    const dup = localSimulation.sendDirectMessage({
      targetUid: 'uid_bob',
      text: 'Halo Bob, lagi di alun-alun?',
      clientMsgId: 'msg_dm_1',
    });
    expect(dup.deduped).toBe(true);
    expect(state.dmMessages['uid_alice__uid_bob'].length).toBe(1);

    // Simulasikan balasan masuk dari Bob -> unreadCount milik Alice naik
    localSimulation.simulateIncomingDm({ uid: 'uid_bob', name: 'Bob', username: 'bob.ccl' }, 'Ya nih!');
    expect(state.dmThreads[0].unreadCounts.uid_alice).toBe(1);
    expect(state.dmMessages['uid_alice__uid_bob'].length).toBe(2);

    // Buka chat -> markChatRead mereset unreadCount Alice ke 0
    localSimulation.markChatRead('dm', 'uid_alice__uid_bob');
    expect(state.dmThreads[0].unreadCounts.uid_alice).toBe(0);

    // Ditolak jika diblokir oleh target atau memblokir target
    expect(() =>
      localSimulation.sendDirectMessage({ targetUid: 'uid_blocked_by', text: 'Tes' })
    ).toThrow(/blokir/i);

    localSimulation.toggleBlockPlayer('uid_bob', 'Bob', true);
    expect(() =>
      localSimulation.sendDirectMessage({ targetUid: 'uid_bob', text: 'Masih masuk?' })
    ).toThrow(/blokir/i);

    unsub();
  });

  it('membuat grup hanya dari teman, mengirim pesan grup, menambah/mengeluarkan anggota, dan membubarkan jika kosong', () => {
    setupAliceWithFriends();

    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    // Tidak bisa mengundang non-teman saat buat grup
    expect(() =>
      localSimulation.createGroup({ name: 'Tim Kurir', memberUids: ['uid_stranger'] })
    ).toThrow(/hanya teman/i);

    const created = localSimulation.createGroup({
      name: 'Komunitas Stasiun',
      memberUids: ['uid_bob'],
    });
    expect(created.ok).toBe(true);
    expect(created.memberCount).toBe(2);

    const groupId = created.groupId;
    expect(state.groupMembers[groupId].map((m) => m.uid)).toEqual(['uid_alice', 'uid_bob']);

    // Tambah Siti (teman) ke grup
    const added = localSimulation.manageGroupMember({
      groupId,
      action: 'add',
      targetUid: 'uid_siti',
    });
    expect(added.memberCount).toBe(3);

    // Kirim pesan grup & verifikasi pesan masuk + markChatRead
    localSimulation.sendGroupMessage({
      groupId,
      text: 'Kumpul di depan Stasiun Cicalengka jam 8!',
      clientMsgId: 'grp_msg_1',
    });
    expect(state.groupMessages[groupId].some((m) => m.text.includes('Stasiun Cicalengka'))).toBe(true);

    localSimulation.simulateIncomingGroupMessage(
      groupId,
      { uid: 'uid_siti', name: 'Teh Siti', username: 'teh.siti' },
      'Siap meluncur!'
    );
    const aliceMemberBefore = state.groupMembers[groupId].find((m) => m.uid === 'uid_alice');
    expect(aliceMemberBefore?.unreadCount).toBe(1);

    localSimulation.markChatRead('group', groupId);
    const aliceMemberAfter = state.groupMembers[groupId].find((m) => m.uid === 'uid_alice');
    expect(aliceMemberAfter?.unreadCount).toBe(0);

    // Owner mengeluarkan Bob
    const removed = localSimulation.manageGroupMember({
      groupId,
      action: 'remove',
      targetUid: 'uid_bob',
    });
    expect(removed.memberCount).toBe(2);

    // Alice keluar -> Siti dipromosikan menjadi owner
    const leftHandoff = localSimulation.manageGroupMember({ groupId, action: 'leave' });
    expect(leftHandoff.disbanded).toBe(false);
    expect(state.groups.find((g) => g.id === groupId)?.ownerUid).toBe('uid_siti');

    // Grup tunggal dibubarkan saat anggota terakhir keluar
    const solo = localSimulation.createGroup({ name: 'Catatan Pribadi', memberUids: [] });
    const soloLeave = localSimulation.manageGroupMember({ groupId: solo.groupId, action: 'leave' });
    expect(soloLeave.disbanded).toBe(true);
    expect(state.groups.some((g) => g.id === solo.groupId)).toBe(false);

    unsub();
  });

  it('menyimpan dan membersihkan status mengetik sementara di room', () => {
    setupAliceWithFriends();
    let state!: LocalSimulationState;
    const unsub = localSimulation.subscribe((s) => {
      state = s;
    });

    const roomId = 'dm_uid_alice__uid_bob';
    localSimulation.setTypingState(roomId, true, { uid: 'uid_bob', name: 'Bob' });
    expect(state.typingByRoom[roomId]?.uid_bob?.name).toBe('Bob');

    localSimulation.setTypingState(roomId, false, { uid: 'uid_bob', name: 'Bob' });
    expect(state.typingByRoom[roomId]?.uid_bob).toBeUndefined();

    unsub();
  });
});
