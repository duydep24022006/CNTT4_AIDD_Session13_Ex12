import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

describe('Booking API refactor behavior preservation', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('sorts GET /api/bookings?owner=... by date ASC, start_time ASC, id ASC', async () => {
    const afternoon = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Lan',
        title: 'Họp chiều',
        date: '2030-06-10',
        startTime: '14:00',
        endTime: '15:00',
      }),
    });
    assert.equal(afternoon.status, 201);

    const morning = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Lan',
        title: 'Họp sáng',
        date: '2030-06-10',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(morning.status, 201);

    const res = await server.api('/api/bookings?owner=Lan');
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.map((b) => b.startTime),
      ['09:00', '14:00'],
    );
  });

  it('preserves raw owner and title strings without trimming on single POST /api/bookings', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: ' Minh ',
        title: '  Họp dự án  ',
        date: '2030-06-11',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const trimmedLookup = await server.api('/api/bookings?owner=Minh');
    assert.equal(trimmedLookup.status, 200);
    assert.equal(trimmedLookup.body.length, 0);

    const all = await server.api('/api/bookings');
    const saved = all.body.find((b) => b.date === '2030-06-11');
    assert.ok(saved);
    assert.equal(saved.owner, ' Minh ');
    assert.equal(saved.title, '  Họp dự án  ');
  });

  it('accepts HTTP POST on /api/bookings/:id/cancel as well as PATCH', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Hủy bằng POST',
        date: '2030-06-12',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const target = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Hủy bằng POST' && b.date === '2030-06-12',
    );
    assert.ok(target);

    const cancelRes = await server.api(`/api/bookings/${target.id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.status, 'cancelled');
    assert.deepEqual(cancelRes.body.cancelledIds, [target.id]);
  });

  it('stays idempotent (200 with empty cancelledIds) when cancelling an already-cancelled future single booking', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Hủy hai lần',
        date: '2030-06-13',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const target = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Hủy hai lần' && b.date === '2030-06-13',
    );
    assert.ok(target);

    const firstCancel = await server.api(`/api/bookings/${target.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(firstCancel.status, 200);
    assert.deepEqual(firstCancel.body.cancelledIds, [target.id]);

    const secondCancel = await server.api(`/api/bookings/${target.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(secondCancel.status, 200);
    assert.equal(secondCancel.body.ok, true);
    assert.equal(secondCancel.body.status, 'cancelled');
    assert.deepEqual(secondCancel.body.cancelledIds, []);
  });

  it('cancels remaining future occurrences when scope=following starts from an already-cancelled occurrence', async () => {
    const seriesRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Chuỗi hủy từ buổi đã hủy',
        date: '2030-07-01',
        startTime: '09:00',
        endTime: '10:00',
        repeatWeekly: true,
        weeks: 3,
      }),
    });
    assert.equal(seriesRes.status, 201);

    const items = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(items.length, 3);

    const cancelFirst = await server.api(`/api/bookings/${items[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });
    assert.equal(cancelFirst.status, 200);

    const cancelFollowing = await server.api(`/api/bookings/${items[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(cancelFollowing.status, 200);
    assert.deepEqual(cancelFollowing.body.cancelledIds, [items[1].id, items[2].id]);

    const updated = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.deepEqual(
      updated.map((b) => b.status),
      ['cancelled', 'cancelled', 'cancelled'],
    );
  });
});
