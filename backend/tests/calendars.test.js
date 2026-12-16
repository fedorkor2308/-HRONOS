import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import Invitation from '../src/models/invitation.model.js';
import { startApp, stopApp, call, newUser } from './helpers.js';


describe('calendars, sharing and rights', () => {
    let owner, member, stranger, cal;

    before(async () => {
        await startApp();
        owner = await newUser('owner');
        member = await newUser('member');
        stranger = await newUser('stranger');
    });
    after(stopApp);

    it('creates a calendar and ignores fields that must not be set (isMain, owner)', async () => {
        const r = await call('POST', '/calendars', owner.token, { name: 'Family', color: '#aa00aa', isMain: true, owner: member.id });
        assert.equal(r.status, 201);
        assert.equal(r.body.isMain, false);
        assert.equal(r.body.owner, owner.id);
        cal = r.body;
    });

    it('validates name and color (400)', async () => {
        assert.equal((await call('POST', '/calendars', owner.token, { color: '#aa00aa' })).status, 400);
        assert.equal((await call('POST', '/calendars', owner.token, { name: 'X', color: 'red' })).status, 400);
    });

    it('invites by email, the invited user accepts and becomes a member', async () => {
        const invite = await call('POST', `/calendars/${cal._id}/invitations`, owner.token, { email: member.email });
        assert.equal(invite.status, 201);
        assert.equal(invite.body.token, undefined);   // the token is only in the email
        assert.equal(invite.body.emailSent, false);   // smtp is switched off in tests, the invite still exists
        const { token } = await Invitation.findOne({ email: member.email });

        assert.equal((await call('GET', `/invitations/${token}`)).body.calendar.name, 'Family');   // public
        assert.equal((await call('POST', `/invitations/${token}/accept`, stranger.token)).status, 403);   // other account
        assert.equal((await call('POST', `/invitations/${token}/accept`, member.token)).body.status, 'accepted');
        assert.equal((await call('POST', `/invitations/${token}/accept`, member.token)).status, 409);   // only once

        const list = await call('GET', '/calendars', member.token);
        const shared = list.body.find(c => c._id === cal._id);
        assert.equal(shared.role, 'member');
        assert.equal(shared.isMyMain, false);
    });

    it('inviting the same email again renews the link and keeps a real expiry date', async () => {
        const email = 'again@test.com';
        await call('POST', `/calendars/${cal._id}/invitations`, owner.token, { email });
        const first = await Invitation.collection.findOne({ email });   // raw driver read: no mongoose defaults filled in
        assert.equal((await call('POST', `/calendars/${cal._id}/invitations`, owner.token, { email })).status, 201);
        const renewed = await Invitation.collection.findOne({ email });
        assert.notEqual(renewed.token, first.token);   // the old link stops working
        assert.ok(renewed.expiresAt instanceof Date, 'expiresAt must be stored, otherwise the TTL index never deletes it');
        const daysLeft = (renewed.expiresAt - Date.now()) / (24 * 60 * 60 * 1000);
        assert.ok(daysLeft > 6.9 && daysLeft <= 7, `expected ~7 days, got ${daysLeft}`);

        await Invitation.collection.updateOne({ email }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
        assert.equal((await call('GET', `/invitations/${renewed.token}`)).status, 410);   // expired link is refused
    });

    it('only the owner can edit, invite or delete', async () => {
        assert.equal((await call('PATCH', `/calendars/${cal._id}`, member.token, { name: 'Hacked' })).status, 403);
        assert.equal((await call('POST', `/calendars/${cal._id}/invitations`, member.token, { email: 'x@test.com' })).status, 403);
        assert.equal((await call('DELETE', `/calendars/${cal._id}`, member.token)).status, 403);
        assert.equal((await call('GET', `/calendars/${cal._id}`, stranger.token)).status, 403);
        assert.equal((await call('GET', `/calendars/${cal._id}`)).status, 401);
    });

    it('member settings (color, hidden) are per user', async () => {
        const r = await call('PATCH', `/calendars/${cal._id}/me`, member.token, { color: '#00aa00', hidden: true });
        assert.equal(r.body.color, '#00aa00');
        assert.equal(r.body.calendarColor, '#aa00aa');
        const ownerView = await call('GET', `/calendars/${cal._id}`, owner.token);
        assert.equal(ownerView.body.color, '#aa00aa');
        assert.equal(ownerView.body.hidden, false);
    });

    it('my main calendar cannot be hidden or deleted', async () => {
        assert.equal((await call('PATCH', `/calendars/${owner.mainId}/me`, owner.token, { hidden: true })).status, 400);
        assert.equal((await call('DELETE', `/calendars/${owner.mainId}`, owner.token)).status, 400);
    });

    it('a member can leave, the owner cannot', async () => {
        assert.equal((await call('DELETE', `/calendars/${cal._id}/members/${owner.id}`, owner.token)).status, 400);
        assert.equal((await call('DELETE', `/calendars/${cal._id}/members/${owner.id}`, member.token)).status, 403);
        assert.equal((await call('DELETE', `/calendars/${cal._id}/members/${member.id}`, member.token)).status, 204);
        assert.equal((await call('GET', `/calendars/${cal._id}`, member.token)).status, 403);
    });

    it('deleting a calendar removes it with its invitations', async () => {
        await call('POST', `/calendars/${cal._id}/invitations`, owner.token, { email: 'later@test.com' });
        assert.equal((await call('DELETE', `/calendars/${cal._id}`, owner.token)).status, 204);
        assert.equal((await call('GET', `/calendars/${cal._id}`, owner.token)).status, 404);
        assert.equal(await Invitation.countDocuments({ calendar: cal._id }), 0);
    });

    it('answers 400 for an invalid id instead of crashing', async () => {
        assert.equal((await call('GET', '/calendars/abc', owner.token)).status, 400);
    });
});