import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import User from '../src/models/user.model.js';
import { startApp, stopApp, call } from './helpers.js';


describe('auth', () => {
    before(startApp);
    after(stopApp);

    const user = { login: 'anna', email: 'Anna@Test.com', password: 'secret123', password_confirmation: 'secret123' };
    let token;

    it('registers as unverified without returning a token and blocks login until confirmed', async () => {
        const r = await call('POST', '/auth/register', null, user);
        assert.equal(r.status, 201);
        assert.equal(r.body.token, undefined);
        assert.equal(r.body.user.email, 'anna@test.com');   // stored lowercase
        assert.equal(r.body.user.isVerified, false);
        assert.equal(r.body.user.password, undefined);   // never sent back
        assert.equal(r.body.user.verificationToken, undefined);

        const blocked = await call('POST', '/auth/login', null, { identifier: 'anna', password: 'secret123' });
        assert.equal(blocked.status, 403);
        assert.equal(blocked.body.needsVerification, true);
        assert.equal(blocked.body.email, 'anna@test.com');
    });

    it('rejects bad or expired verification tokens, allows resend and confirms email', async () => {
        assert.equal((await call('POST', '/auth/verify-email/not-a-real-token')).status, 400);

        const beforeResend = await User.findOne({ email: 'anna@test.com' }).select('+verificationToken +verificationTokenExpires');
        const oldToken = beforeResend.verificationToken;
        assert.ok(oldToken);

        beforeResend.verificationTokenExpires = new Date(Date.now() - 1000);
        await beforeResend.save();
        assert.equal((await call('POST', `/auth/verify-email/${oldToken}`)).status, 410);

        const resend = await call('POST', '/auth/resend-verification', null, { email: 'ANNA@test.com' });
        assert.equal(resend.status, 200);

        const afterResend = await User.findOne({ email: 'anna@test.com' }).select('+verificationToken');
        assert.notEqual(afterResend.verificationToken, oldToken);
        assert.equal((await call('POST', `/auth/verify-email/${oldToken}`)).status, 400);

        const ok = await call('POST', `/auth/verify-email/${afterResend.verificationToken}`);
        assert.equal(ok.status, 200);
        assert.equal((await call('POST', `/auth/verify-email/${afterResend.verificationToken}`)).status, 400);
        assert.equal((await call('POST', '/auth/resend-verification', null, { email: 'anna@test.com' })).status, 400);
    });

    it('rejects the same email in other letter case and the same login (409)', async () => {
        assert.equal((await call('POST', '/auth/register', null, { ...user, login: 'other', email: 'ANNA@test.com' })).status, 409);
        assert.equal((await call('POST', '/auth/register', null, { ...user, email: 'x@test.com' })).status, 409);
    });

    it('validates input (400)', async () => {
        const cases = [
            { ...user, login: 'b1', email: 'b1@test.com', password_confirmation: 'other123' },   // passwords differ
            { ...user, login: 'b2', email: 'not-an-email' },
            { ...user, login: 'b3', email: 'b3@test.com', password: 'short', password_confirmation: 'short' },
            { ...user, login: 'b4', email: 'b4@test.com', timezone: 'Mars/Base' },
            { ...user, login: { $ne: '' }, email: 'b5@test.com' },   // NoSQL injection attempt
        ];
        for (const body of cases) {
            assert.equal((await call('POST', '/auth/register', null, body)).status, 400, JSON.stringify(body));
        }
        assert.equal((await call('POST', '/auth/resend-verification', null, { email: '' })).status, 400);
        assert.equal((await call('POST', '/auth/resend-verification', null, { email: { $ne: '' } })).status, 400);
    });

    it('logs in by login or email after verification, creates main calendar and rejects a wrong password', async () => {
        const byLogin = await call('POST', '/auth/login', null, { identifier: 'anna', password: 'secret123' });
        assert.equal(byLogin.status, 200);
        assert.ok(byLogin.body.token);
        assert.equal(byLogin.body.user.isVerified, true);
        token = byLogin.body.token;

        const calendars = await call('GET', '/calendars', token);
        const main = calendars.body.filter(c => c.isMyMain);
        assert.equal(main.length, 1);
        assert.equal(main[0].role, 'owner');

        assert.equal((await call('POST', '/auth/login', null, { identifier: 'ANNA@test.com', password: 'secret123' })).status, 200);
        const wrong = await call('POST', '/auth/login', null, { identifier: 'anna', password: 'wrong1234' });
        assert.equal(wrong.status, 401);
        assert.equal(wrong.body.error, 'Invalid credentials.');
    });

    it('/me needs a valid token', async () => {
        assert.equal((await call('GET', '/auth/me', token)).body.user.login, 'anna');
        assert.equal((await call('GET', '/auth/me')).status, 401);
        assert.equal((await call('GET', '/auth/me', 'abc.def.ghi')).status, 401);
    });
});