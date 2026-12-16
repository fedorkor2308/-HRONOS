import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { checkDue, MAX_ATTEMPTS } from '../src/services/notification.service.js';
import Event from '../src/models/event.model.js';
import { startApp, stopApp, call, newUser } from './helpers.js';


const inSeconds = (s) => new Date(Date.now() + s * 1000).toISOString();


// stands in for trySendEmail: remembers subjects and answers like a working (true) or broken (false) smtp
function fakeMailer(works) {
    const subjects = [];
    const mailer = async (message) => {
        subjects.push(message.subject);
        return { sent: works, previewUrl: null };
    };
    mailer.subjects = subjects;
    return mailer;
}


describe('email reminders', () => {
    let user;

    before(async () => {
        await startApp();
        user = await newUser('remi');
    });
    after(stopApp);

    const create = (body) => call('POST', '/events', user.token, { calendar: user.mainId, ...body });
    const get = async (id) => (await call('GET', `/events/${id}`, user.token)).body;

    it('calculates notifyAt from notifyBefore, remindAt wins', async () => {
        const a = (await create({ type: 'arrangement', title: 'A', start: '2030-01-01T10:00:00Z', notifyBefore: 15 })).body;
        assert.equal(a.notifyAt, '2030-01-01T09:45:00.000Z');
        const r = (await create({ type: 'reminder', title: 'R', start: '2030-01-01T10:00:00Z', remindAt: '2030-01-01T08:00:00Z', notifyBefore: 0 })).body;
        assert.equal(r.notifyAt, '2030-01-01T08:00:00.000Z');
        const none = (await create({ type: 'task', title: 'T', start: '2030-01-01T10:00:00Z' })).body;
        assert.equal(none.notifyAt, undefined);
        assert.equal((await create({ type: 'task', title: 'X', start: '2030-01-01T10:00:00Z', notifyBefore: -5 })).status, 400);
    });

    it('marks events that already started as done (no email for the past)', async () => {
        const old = (await create({ type: 'arrangement', title: 'Old', start: inSeconds(-7200), notifyBefore: 15 })).body;
        assert.ok(old.notifiedAt);
    });

    it('the job picks due reminders once, even if the time passed a moment ago', async () => {
        const soon = (await create({ type: 'reminder', title: 'Soon', start: inSeconds(1), notifyBefore: 0 })).body;
        const hour = (await create({ type: 'arrangement', title: 'In 1h', start: inSeconds(3600), notifyBefore: 60 })).body;   // due right now
        const later = (await create({ type: 'arrangement', title: 'Later', start: inSeconds(7200), notifyBefore: 15 })).body;
        await new Promise(r => setTimeout(r, 1500));
        const mailer = fakeMailer(true);
        await checkDue({ mailer });
        await checkDue({ mailer });   // second run must not send them again
        assert.deepEqual(mailer.subjects.sort(), ['Reminder: In 1h', 'Reminder: Soon']);
        assert.ok((await get(soon._id)).notifiedAt);
        assert.ok((await get(hour._id)).notifiedAt);
        assert.equal((await get(later._id)).notifiedAt, undefined);
    });

    it('a failed email is not marked as sent and is retried later', async () => {
        const e = (await create({ type: 'arrangement', title: 'Flaky', start: inSeconds(3600), notifyBefore: 60 })).body;   // due now
        await checkDue({ mailer: fakeMailer(false) });   // smtp down
        let saved = await get(e._id);
        assert.equal(saved.notifiedAt, null);
        assert.equal(saved.notifyAttempts, 1);
        assert.ok(new Date(saved.notifyRetryAt) > new Date());

        const ok = fakeMailer(true);
        await checkDue({ mailer: ok });   // retry time has not come yet
        assert.deepEqual(ok.subjects, []);

        await Event.updateOne({ _id: e._id }, { $set: { notifyRetryAt: new Date(Date.now() - 1000) } });
        await checkDue({ mailer: ok });
        assert.deepEqual(ok.subjects, ['Reminder: Flaky']);
        saved = await get(e._id);
        assert.ok(saved.notifiedAt);
    });

    it('gives up after the last attempt and never marks it as sent', async () => {
        const e = (await create({ type: 'arrangement', title: 'Hopeless', start: inSeconds(3600), notifyBefore: 60 })).body;
        await Event.updateOne({ _id: e._id }, { $set: { notifyAttempts: MAX_ATTEMPTS - 1 } });
        await checkDue({ mailer: fakeMailer(false) });
        await Event.updateOne({ _id: e._id }, { $set: { notifyRetryAt: new Date(Date.now() - 1000) } });
        const ok = fakeMailer(true);
        await checkDue({ mailer: ok });
        assert.deepEqual(ok.subjects, []);
        const saved = await get(e._id);
        assert.equal(saved.notifyAttempts, MAX_ATTEMPTS);
        assert.equal(saved.notifiedAt, null);

        const moved = (await call('PATCH', `/events/${e._id}`, user.token, { start: inSeconds(7200) })).body;   // new time = new chances
        assert.equal(moved.notifyAttempts, 0);
    });

    it('skips (and does not retry) reminders of users who turned emails off', async () => {
        await call('PATCH', '/auth/me/notifications', user.token, { emailNotifications: false });
        const e = (await create({ type: 'arrangement', title: 'Muted', start: inSeconds(3600), notifyBefore: 60 })).body;
        const mailer = fakeMailer(true);
        await checkDue({ mailer });
        assert.deepEqual(mailer.subjects, []);
        assert.ok((await get(e._id)).notifiedAt);
        await call('PATCH', '/auth/me/notifications', user.token, { emailNotifications: true });
    });

    it('moving an event re-arms the reminder, renaming does not, null turns it off', async () => {
        const e = (await create({ type: 'arrangement', title: 'Move me', start: inSeconds(-3600), notifyBefore: 15 })).body;
        let r = (await call('PATCH', `/events/${e._id}`, user.token, { start: inSeconds(7200), end: inSeconds(9000) })).body;
        assert.ok(r.notifyAt);
        assert.equal(r.notifiedAt, undefined);
        r = (await call('PATCH', `/events/${e._id}`, user.token, { title: 'Renamed' })).body;
        assert.equal(r.notifiedAt, undefined);
        r = (await call('PATCH', `/events/${e._id}`, user.token, { notifyBefore: null })).body;
        assert.equal(r.notifyAt, undefined);
    });

    it('saves user notification settings and applies defaultNotifyBefore on new events', async () => {
        assert.equal((await call('PATCH', '/auth/me/notifications', null, { emailNotifications: false })).status, 401);
        assert.equal((await call('PATCH', '/auth/me/notifications', user.token, { emailNotifications: 'yes' })).status, 400);
        assert.equal((await call('PATCH', '/auth/me/notifications', user.token, { defaultNotifyBefore: -10 })).status, 400);
        assert.equal((await call('PATCH', '/auth/me/notifications', user.token, { defaultNotifyBefore: '15' })).status, 400);

        const updated = await call('PATCH', '/auth/me/notifications', user.token, { emailNotifications: true, defaultNotifyBefore: 30 });
        assert.equal(updated.status, 200);
        assert.equal(updated.body.user.emailNotifications, true);
        assert.equal(updated.body.user.defaultNotifyBefore, 30);

        const withDefault = (await create({ type: 'arrangement', title: 'Auto', start: '2030-01-01T10:00:00Z' })).body;
        assert.equal(withDefault.notifyBefore, 30);
        assert.equal(withDefault.notifyAt, '2030-01-01T09:30:00.000Z');

        const optedOut = (await create({ type: 'arrangement', title: 'Manual off', start: '2030-01-01T10:00:00Z', notifyBefore: null })).body;
        assert.equal(optedOut.notifyAt, undefined);

        const disabled = await call('PATCH', '/auth/me/notifications', user.token, { emailNotifications: false });
        assert.equal(disabled.status, 200);
        assert.equal(disabled.body.user.emailNotifications, false);

        const whileOff = (await create({ type: 'arrangement', title: 'No default while off', start: '2030-01-01T10:00:00Z' })).body;
        assert.equal(whileOff.notifyAt, undefined);

        const reset = await call('PATCH', '/auth/me/notifications', user.token, { emailNotifications: true, defaultNotifyBefore: null });
        assert.equal(reset.status, 200);
        assert.equal(reset.body.user.defaultNotifyBefore, null);
    });
});