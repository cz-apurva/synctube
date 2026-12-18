import assert from 'node:assert/strict';
import test from 'node:test';
import { RoomManager } from '../src/managers/RoomManager';
import { Participant } from '../src/models/Participant';
import { createWatchPartyServer } from '../src/server';
import { extractYouTubeVideoId } from '../src/utils/youtube';

test('extractYouTubeVideoId parses standard, short, embed, shorts, and live URLs', () => {
  assert.equal(extractYouTubeVideoId('aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=30s'),
    'aqz-KE-bpKQ',
  );
  assert.equal(extractYouTubeVideoId('https://youtu.be/aqz-KE-bpKQ?si=abc'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/embed/aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/live/aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://example.com/watch?v=aqz-KE-bpKQ'), null);
  assert.equal(extractYouTubeVideoId('not-a-valid-video'), null);
});

test('Participant role permission matrix enforces strict authorization', () => {
  const host = new Participant({ id: '1', socketId: 's1', username: 'Host', role: 'host' });
  const mod = new Participant({ id: '2', socketId: 's2', username: 'Mod', role: 'moderator' });
  const part = new Participant({ id: '3', socketId: 's3', username: 'Part', role: 'participant' });
  const viewer = new Participant({ id: '4', socketId: 's4', username: 'View', role: 'viewer' });

  assert.equal(host.canControlPlayback(), true);
  assert.equal(mod.canControlPlayback(), true);
  assert.equal(part.canControlPlayback(), true);
  assert.equal(viewer.canControlPlayback(), false);

  assert.equal(host.canApproveRequests(), true);
  assert.equal(mod.canApproveRequests(), true);
  assert.equal(part.canApproveRequests(), false);
  assert.equal(viewer.canApproveRequests(), false);

  assert.equal(host.canAssignRole(part, 'moderator'), true);
  assert.equal(mod.canAssignRole(viewer, 'participant'), true);
  assert.equal(mod.canAssignRole(viewer, 'moderator'), false);
  assert.equal(mod.canKick(host), false);
  assert.equal(mod.canKick(viewer), true);
  assert.equal(part.canKick(viewer), false);
});

test('Room drift compensation, role assignment, host transfer, and auto-promotion', () => {
  const manager = new RoomManager();
  const { room, host } = manager.createRoom({
    videoId: 'aqz-KE-bpKQ',
    hostSocketId: 'sock-host',
    hostUsername: 'Alice',
    title: 'Movie Night',
    settings: { requireJoinApproval: false, defaultJoinRole: 'viewer' },
  });

  const joinRes = manager.joinRoom({
    roomId: room.roomId,
    socketId: 'sock-bob',
    username: 'Bob',
  });
  assert.equal(joinRes.ok, true);
  assert.equal(joinRes.ok && joinRes.status, 'joined');
  if (!joinRes.ok || joinRes.status !== 'joined') return;
  const bob = joinRes.participant;
  assert.equal(bob.role, 'viewer');

  // Drift compensation check
  const startSync = room.updateVideoState({ playState: 'playing', currentTime: 10 });
  const futureTime = room.getEffectiveTime(startSync.lastUpdatedAt + 5500);
  assert.ok(futureTime >= 15.4 && futureTime <= 15.6);

  // Viewer cannot assign roles
  const badAssign = room.assignRole(bob.id, host.id, 'viewer');
  assert.equal(badAssign.ok, false);

  // Host promotes Bob to moderator, then transfers host
  const goodAssign = room.assignRole(host.id, bob.id, 'moderator');
  assert.equal(goodAssign.ok, true);
  assert.equal(bob.role, 'moderator');

  const transfer = room.transferHost(host.id, bob.id);
  assert.equal(transfer.ok, true);
  assert.equal(bob.role, 'host');
  assert.equal(host.role, 'moderator');

  // Bob leaves -> Alice is auto-promoted back to host
  const leaveBob = manager.leaveBySocketId(room.roomId, 'sock-bob');
  assert.equal(leaveBob?.roomDeleted, false);
  assert.equal(leaveBob?.promotedHost?.id, host.id);
  assert.equal(host.role, 'host');

  // Last participant leaves -> room is cleaned up
  const leaveAlice = manager.leaveBySocketId(room.roomId, 'sock-host');
  assert.equal(leaveAlice?.roomDeleted, true);
  assert.equal(manager.getRoomCount(), 0);
});

test('REST endpoints /api/health and /api/rooms/:roomId return expected payloads', async () => {
  const { httpServer, roomManager } = createWatchPartyServer();
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));

  try {
    const address = httpServer.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { status: string; activeRooms: number };
    assert.equal(health.status, 'ok');
    assert.equal(health.activeRooms, 0);

    const { room } = roomManager.createRoom({
      videoId: 'aqz-KE-bpKQ',
      hostSocketId: 's1',
      hostUsername: 'HostUser',
      title: 'Test Party',
    });

    const roomRes = await fetch(`${baseUrl}/api/rooms/${room.roomId}`);
    assert.equal(roomRes.status, 200);
    const summary = (await roomRes.json()) as { roomId: string; title: string; participantCount: number };
    assert.equal(summary.roomId, room.roomId);
    assert.equal(summary.title, 'Test Party');
    assert.equal(summary.participantCount, 1);

    const missingRes = await fetch(`${baseUrl}/api/rooms/NONEXISTENT`);
    assert.equal(missingRes.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) =>
      httpServer.close((err) => (err ? reject(err) : resolve())),
    );
  }
});
