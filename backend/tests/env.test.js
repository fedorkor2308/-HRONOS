import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkEnv } from '../src/config/env.js';


const MONGO_URI = 'mongodb://localhost:27017/chronos';
const GOOD_SECRET = 'a'.repeat(64);


describe('environment check on startup', () => {
    it('accepts a complete config', () => {
        assert.deepEqual(checkEnv({ MONGO_URI, JWT_SECRET: GOOD_SECRET }), []);
    });

    it('requires MONGO_URI', () => {
        assert.match(checkEnv({ JWT_SECRET: GOOD_SECRET }).join(), /MONGO_URI/);
    });

    it('requires JWT_SECRET', () => {
        assert.match(checkEnv({ MONGO_URI }).join(), /JWT_SECRET is not set/);
        assert.match(checkEnv({ MONGO_URI, JWT_SECRET: '' }).join(), /JWT_SECRET is not set/);
    });

    it('rejects the public example value and short secrets', () => {
        assert.match(checkEnv({ MONGO_URI, JWT_SECRET: 'change-me-to-a-long-random-string' }).join(), /example value/);
        assert.match(checkEnv({ MONGO_URI, JWT_SECRET: 'secret' }).join(), /too short/);
    });
});
