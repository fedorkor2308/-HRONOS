import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { rateLimit } from '../src/middlewares/rateLimit.middleware.js';
import { startApp, stopApp, call, newUser } from './helpers.js';


describe('rate limit middleware', () => {
    let server;
    let url;

    before(() => {
        const app = express();
        app.get('/limited', rateLimit({ windowMs: 300, max: 2, key: (req) => req.query.k || 'none' }), (req, res) => res.json({ ok: true }));
        server = app.listen(0);
        url = `http://127.0.0.1:${server.address().port}/limited`;
    });
    after(() => server.close());

    it('answers 429 with Retry-After over the limit, keys are counted separately, the window resets', async () => {
        assert.equal((await fetch(`${url}?k=a`)).status, 200);
        assert.equal((await fetch(`${url}?k=a`)).status, 200);
        const blocked = await fetch(`${url}?k=a`);
        assert.equal(blocked.status, 429);
        assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
        assert.ok((await blocked.json()).error);

        assert.equal((await fetch(`${url}?k=b`)).status, 200);   // another key is not affected

        await new Promise(r => setTimeout(r, 350));
        assert.equal((await fetch(`${url}?k=a`)).status, 200);   // new window
    });
});


describe('rate limits on auth routes', () => {
    before(async () => {
        await startApp();
        await newUser('victim');
    });
    after(stopApp);

    it('blocks password guessing for one account after 10 attempts, other accounts still work', async () => {
        for (let i = 0; i < 9; i++) {   // + the login inside newUser() = 10 attempts
            assert.equal((await call('POST', '/auth/login', null, { identifier: 'victim', password: `guess${i}xx` })).status, 401);
        }
        assert.equal((await call('POST', '/auth/login', null, { identifier: 'VICTIM', password: 'secret123' })).status, 429);   // same account, other case
        assert.equal((await call('POST', '/auth/login', null, { identifier: 'someone', password: 'secret123' })).status, 401);
    });

    it('limits confirmation emails per address', async () => {
        for (let i = 0; i < 3; i++) {
            assert.equal((await call('POST', '/auth/resend-verification', null, { email: 'nobody@test.com' })).status, 404);
        }
        assert.equal((await call('POST', '/auth/resend-verification', null, { email: 'nobody@test.com' })).status, 429);
        assert.equal((await call('POST', '/auth/resend-verification', null, { email: 'other@test.com' })).status, 404);
    });
});
