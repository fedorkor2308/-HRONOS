import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import CalendarMember from '../src/models/calendarMember.model.js';
import EventMessage from '../src/models/eventMessage.model.js';
import { startApp, stopApp, call, newUser } from './helpers.js';


const WEEK = 'from=2026-12-07T00:00:00Z&to=2026-12-14T00:00:00Z';


describe('events', () => {
    let owner, member, stranger, shared;

    before(async () => {
        await startApp();
        owner = await newUser('owner');
        member = await newUser('member');
        stranger = await newUser('stranger');
        shared = (await call('POST', '/calendars', owner.token, { name: 'Shared', color: '#ff8800' })).body;
        await CalendarMember.create({ calendar: shared._id, user: member.id, role: 'member', color: '#00aa00' });   // same as an accepted invite
    });
    after(stopApp);

    const create = (user, body) => call('POST', '/events', user.token, body);

    it('fills the end by type: arrangement +60 min, all-day +1 day, reminder = start', async () => {
        const a = await create(owner, { type: 'arrangement', calendar: shared._id, title: 'Team meeting', start: '2026-12-10T10:00:00Z' });
        assert.equal(a.status, 201);
        assert.equal(a.body.end, '2026-12-10T11:00:00.000Z');
        const t = await create(owner, { type: 'task', calendar: owner.mainId, title: 'Exam prep', start: '2026-12-12T00:00:00Z', allDay: true, tag: 'Study' });
        assert.equal(t.body.end, '2026-12-13T00:00:00.000Z');
        assert.equal(t.body.tag, 'study');
        assert.equal(t.body.done, false);
        const r = await create(owner, { type: 'reminder', calendar: owner.mainId, title: 'Call mom', start: '2026-12-11T09:00:00Z', end: '2026-12-11T12:00:00Z' });
        assert.equal(r.body.end, r.body.start);
    });

    it('rejects bad input (400) and non-members (403)', async () => {
        const base = { type: 'task', calendar: owner.mainId, title: 'x', start: '2026-12-12T10:00:00Z' };
        assert.equal((await create(owner, { ...base, type: 'meeting' })).status, 400);
        assert.equal((await create(owner, { ...base, title: '' })).status, 400);
        assert.equal((await create(owner, { ...base, start: 'not a date' })).status, 400);
        assert.equal((await create(owner, { ...base, priority: 'urgent' })).status, 400);
        assert.equal((await create(owner, { ...base, type: 'arrangement', end: '2026-12-12T09:00:00Z' })).status, 400);
        assert.equal((await create(stranger, { ...base, calendar: shared._id })).status, 403);
    });

    it('lists events overlapping the range, sorted, with filters', async () => {
        const all = await call('GET', `/events?${WEEK}`, owner.token);
        assert.deepEqual(all.body.map(e => e.title), ['Team meeting', 'Call mom', 'Exam prep']);
        assert.equal((await call('GET', `/events?${WEEK}&types=task,reminder`, owner.token)).body.length, 2);
        assert.equal((await call('GET', `/events?${WEEK}&tag=study`, owner.token)).body.length, 1);
        assert.equal((await call('GET', `/events?${WEEK}&calendars=${shared._id}`, owner.token)).body.length, 1);
        const midDay = await call('GET', '/events?from=2026-12-12T12:00:00Z&to=2026-12-12T13:00:00Z', owner.token);
        assert.deepEqual(midDay.body.map(e => e.title), ['Exam prep']);   // all-day event overlaps a short range
    });

    it('searches titles safely and validates the range', async () => {
        assert.equal((await call('GET', '/events?q=MEET', owner.token)).body.length, 1);
        assert.equal((await call('GET', '/events?q=c%2B%2B(', owner.token)).status, 200);   // regex characters are plain text
        assert.equal((await call('GET', '/events', owner.token)).status, 400);   // no range and no search
        assert.equal((await call('GET', '/events?from=2026-01-01&to=2028-01-01', owner.token)).status, 400);   // > 400 days
        assert.equal((await call('GET', `/events?${WEEK}`, stranger.token)).body.length, 0);
    });

    it('creator or owner can edit; type and calendar cannot change', async () => {
        const [meeting] = (await call('GET', `/events?${WEEK}&calendars=${shared._id}`, owner.token)).body;
        assert.equal((await call('PATCH', `/events/${meeting._id}`, member.token, { title: 'hacked' })).status, 403);
        const view = await call('GET', `/events/${meeting._id}`, member.token);
        assert.equal(view.body.canEdit, false);

        const mine = await create(member, { type: 'task', calendar: shared._id, title: 'Member task', start: '2026-12-10T08:00:00Z' });
        assert.equal(mine.body.color, '#00aa00');   // member's own color
        const moved = await call('PATCH', `/events/${mine.body._id}`, member.token, { start: '2026-12-11T08:00:00Z', type: 'reminder', calendar: owner.mainId });
        assert.equal(moved.body.type, 'task');
        assert.equal(moved.body.calendar, shared._id);
        assert.equal((await call('DELETE', `/events/${mine.body._id}`, owner.token)).status, 204);   // owner deletes anyone's
    });

    it('shares an individual event by link, copies it to another calendar and revokes the link', async () => {
        const [meeting] = (await call('GET', `/events?${WEEK}&calendars=${shared._id}`, owner.token)).body;
        assert.equal((await call('POST', `/events/${meeting._id}/share`, member.token)).status, 403);
        assert.equal((await call('POST', `/events/${meeting._id}/share`, stranger.token)).status, 403);

        const sharedRes = await call('POST', `/events/${meeting._id}/share`, owner.token);
        assert.equal(sharedRes.status, 200);
        const { shareToken } = sharedRes.body;
        assert.ok(shareToken);
        assert.equal((await call('POST', `/events/${meeting._id}/share`, owner.token)).body.shareToken, shareToken);

        assert.equal((await call('GET', `/events/${meeting._id}`, owner.token)).body.shareToken, shareToken);
        assert.equal((await call('GET', `/events/${meeting._id}`, member.token)).body.shareToken, undefined);

        assert.equal((await call('POST', `/events/${meeting._id}/share/email`, owner.token, { email: 'bad' })).status, 400);
        const mailed = await call('POST', `/events/${meeting._id}/share/email`, owner.token, { email: 'guest@test.com' });
        assert.equal(mailed.status, 200);
        assert.equal(mailed.body.shareToken, shareToken);

        const pub = await call('GET', `/events/shared/${shareToken}`);
        assert.equal(pub.status, 200);
        assert.equal(pub.body.title, 'Team meeting');
        assert.equal(pub.body.calendar.name, 'Shared');
        assert.equal(pub.body.shareToken, undefined);

        assert.equal((await call('POST', `/events/shared/${shareToken}/copy`)).status, 401);
        assert.equal((await call('POST', `/events/shared/${shareToken}/copy`, stranger.token, { calendar: shared._id })).status, 403);

        const copied = await call('POST', `/events/shared/${shareToken}/copy`, stranger.token);
        assert.equal(copied.status, 201);
        assert.equal(copied.body.title, 'Team meeting');
        assert.equal(copied.body.calendar, stranger.mainId);

        assert.equal((await call('DELETE', `/events/${meeting._id}/share`, member.token)).status, 403);
        assert.equal((await call('DELETE', `/events/${meeting._id}/share`, owner.token)).status, 204);
        assert.equal((await call('GET', `/events/shared/${shareToken}`)).status, 404);
        assert.equal((await call('POST', `/events/shared/${shareToken}/copy`, stranger.token)).status, 404);

        const second = await create(owner, { type: 'reminder', calendar: owner.mainId, title: 'Second', start: '2026-12-11T15:00:00Z' });
        await call('POST', `/events/${second.body._id}/share`, owner.token);
        assert.equal((await call('DELETE', `/events/${second.body._id}/share`, owner.token)).status, 204);
    });

    it('supports chat inside a shared event and via share link, and cleans up messages on delete', async () => {
        const [meeting] = (await call('GET', `/events?${WEEK}&calendars=${shared._id}`, owner.token)).body;
        assert.equal((await call('GET', `/events/${meeting._id}`, owner.token)).body.isShared, true);

        const priv = await create(owner, { type: 'task', calendar: owner.mainId, title: 'Private', start: '2026-12-12T15:00:00Z' });
        assert.equal((await call('GET', `/events/${priv.body._id}`, owner.token)).body.isShared, false);

        assert.equal((await call('GET', `/events/${meeting._id}/messages`, stranger.token)).status, 403);
        assert.equal((await call('POST', `/events/${meeting._id}/messages`, owner.token, { text: '   ' })).status, 400);

        const m1 = await call('POST', `/events/${meeting._id}/messages`, owner.token, { text: 'See you at 10!' });
        assert.equal(m1.status, 201);
        assert.equal(m1.body.sender.login, 'owner');
        assert.equal(m1.body.canDelete, true);

        const m2 = await call('POST', `/events/${meeting._id}/messages`, member.token, { text: 'On my way' });
        assert.equal(m2.status, 201);

        const list = await call('GET', `/events/${meeting._id}/messages`, member.token);
        assert.equal(list.status, 200);
        assert.deepEqual(list.body.map(m => m.text), ['See you at 10!', 'On my way']);
        assert.equal(list.body[0].canDelete, false);
        assert.equal(list.body[1].canDelete, true);

        assert.equal((await call('DELETE', `/events/${meeting._id}/messages/${m1.body._id}`, member.token)).status, 403);
        assert.equal((await call('DELETE', `/events/${meeting._id}/messages/${m2.body._id}`, owner.token)).status, 204);

        const { shareToken } = (await call('POST', `/events/${meeting._id}/share`, owner.token)).body;
        assert.equal((await call('GET', `/events/shared/${shareToken}/messages`)).status, 401);
        assert.equal((await call('GET', '/events/shared/bad-token/messages', stranger.token)).status, 404);

        const m3 = await call('POST', `/events/shared/${shareToken}/messages`, stranger.token, { text: 'Hello from link!' });
        assert.equal(m3.status, 201);
        const sharedList = await call('GET', `/events/shared/${shareToken}/messages`, stranger.token);
        assert.deepEqual(sharedList.body.map(m => m.text), ['See you at 10!', 'Hello from link!']);
        assert.equal((await call('DELETE', `/events/shared/${shareToken}/messages/${m3.body._id}`, stranger.token)).status, 204);

        await call('POST', `/events/${priv.body._id}/messages`, owner.token, { text: 'Note' });
        await call('DELETE', `/events/${priv.body._id}`, owner.token);
        assert.equal(await EventMessage.countDocuments({ event: priv.body._id }), 0);
    });

    it('creates share link automatically for invited arrangements and shares chat across copied events', async () => {
        const invited = await create(owner, {
            type: 'arrangement',
            calendar: owner.mainId,
            title: 'Lunch together',
            start: '2026-12-12T12:00:00Z',
            invitees: [stranger.email],
        });
        assert.equal(invited.status, 201);

        const ownerView = await call('GET', `/events/${invited.body._id}`, owner.token);
        assert.equal(ownerView.body.isShared, true);
        assert.ok(ownerView.body.shareToken);

        const copy = await call('POST', `/events/shared/${ownerView.body.shareToken}/copy`, stranger.token);
        assert.equal(copy.status, 201);
        assert.equal(copy.body.sourceEvent, invited.body._id);

        const strangerView = await call('GET', `/events/${copy.body._id}`, stranger.token);
        assert.equal(strangerView.body.isShared, true);

        const fromOwner = await call('POST', `/events/${invited.body._id}/messages`, owner.token, { text: 'Bring coffee' });
        assert.equal(fromOwner.status, 201);

        const fromStranger = await call('POST', `/events/${copy.body._id}/messages`, stranger.token, { text: 'Sure!' });
        assert.equal(fromStranger.status, 201);

        const ownerMsgs = await call('GET', `/events/${invited.body._id}/messages`, owner.token);
        const strangerMsgs = await call('GET', `/events/${copy.body._id}/messages`, stranger.token);
        assert.deepEqual(ownerMsgs.body.map(m => m.text), ['Bring coffee', 'Sure!']);
        assert.deepEqual(strangerMsgs.body.map(m => m.text), ['Bring coffee', 'Sure!']);

        assert.equal((await call('DELETE', `/events/${copy.body._id}/messages/${fromOwner.body._id}`, stranger.token)).status, 403);
        assert.equal((await call('DELETE', `/events/${copy.body._id}/messages/${fromStranger.body._id}`, stranger.token)).status, 204);
    });

    it('deleting a calendar deletes its events', async () => {
        const [meeting] = (await call('GET', `/events?${WEEK}&calendars=${shared._id}`, owner.token)).body;
        await call('DELETE', `/calendars/${shared._id}`, owner.token);
        assert.equal((await call('GET', `/events/${meeting._id}`, owner.token)).status, 404);
    });

    it('lists a virtual holidays calendar and works when the holidays API is down', async () => {
        const calendars = (await call('GET', '/calendars', owner.token)).body;
        assert.equal(calendars.at(-1)._id, 'holidays');
        const december = await call('GET', '/events?from=2026-12-01T00:00:00Z&to=2027-01-01T00:00:00Z', owner.token);
        assert.equal(december.status, 200);   // the api is unreachable in tests -> no holidays, no error
    });

    it('lists and filters tasks in /events/tasks without a date range', async () => {
        const t1 = await create(owner, { type: 'task', calendar: owner.mainId, title: 'High task', start: '2026-12-10T10:00:00Z', priority: 'high', tag: 'work' });
        const t2 = await create(owner, { type: 'task', calendar: owner.mainId, title: 'Done task', start: '2026-12-09T10:00:00Z', priority: 'low', done: true });
        assert.equal(t1.status, 201);
        assert.equal(t2.status, 201);

        const all = await call('GET', '/events/tasks', owner.token);
        assert.equal(all.status, 200);
        assert.ok(all.body.every(t => t.type === 'task'));
        assert.equal(all.body.at(-1).title, 'Done task');
        assert.equal(all.body[0].canEdit, true);
        assert.ok(all.body[0].calendarName);

        const todo = await call('GET', '/events/tasks?status=todo', owner.token);
        assert.ok(todo.body.every(t => t.done === false));

        const done = await call('GET', '/events/tasks?status=done', owner.token);
        assert.deepEqual(done.body.map(t => t.title), ['Done task']);

        const highWork = await call('GET', '/events/tasks?priority=high&tag=work&mine=true', owner.token);
        assert.deepEqual(highWork.body.map(t => t.title), ['High task']);

        assert.equal((await call('GET', '/events/tasks?status=bad', owner.token)).status, 400);
        assert.equal((await call('GET', '/events/tasks?priority=urgent', owner.token)).status, 400);
        assert.equal((await call('GET', `/events/tasks?calendar=${stranger.mainId}`, owner.token)).status, 403);
    });

    it('strips leading # from tags and lists distinct user tags in /events/tags', async () => {
        const hashed = await create(owner, {
            type: 'arrangement',
            calendar: owner.mainId,
            title: 'Doctor visit',
            start: '2026-12-13T10:00:00Z',
            tag: '  ##Health ',
        });
        assert.equal(hashed.status, 201);
        assert.equal(hashed.body.tag, 'health');

        const filtered = await call('GET', '/events?from=2026-12-13T00:00:00Z&to=2026-12-14T00:00:00Z&tag=%23HEALTH', owner.token);
        assert.equal(filtered.status, 200);
        assert.deepEqual(filtered.body.map(e => e.title), ['Doctor visit']);

        const ownerTags = await call('GET', '/events/tags', owner.token);
        assert.equal(ownerTags.status, 200);
        assert.ok(ownerTags.body.includes('health'));
        assert.ok(ownerTags.body.includes('work'));
        assert.ok(ownerTags.body.includes('study'));
        assert.deepEqual(ownerTags.body, [...ownerTags.body].sort((a, b) => a.localeCompare(b)));

        const strangerTags = await call('GET', '/events/tags', stranger.token);
        assert.equal(strangerTags.status, 200);
        assert.equal(strangerTags.body.includes('health'), false);
    });
});