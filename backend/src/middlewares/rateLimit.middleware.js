// simple in-memory rate limiter (no extra packages): counts requests per key in a time window
// over the limit -> 429 Too Many Requests + Retry-After header (seconds)
// limits: lives in the memory of one process, so it resets on restart and is not shared
// between several backend instances; enough for one container (see docs/decisions.md)


function rateLimit({ windowMs, max, key = (req) => req.ip, message = 'Too many requests. Please try again later.' }) {
    const hits = new Map();   // key -> { count, resetAt }

    // forget finished windows, so the map doesn't grow forever
    const cleanup = setInterval(() => {
        const now = Date.now();
        for (const [k, entry] of hits) {
            if (entry.resetAt <= now) hits.delete(k);
        }
    }, windowMs);
    cleanup.unref();   // the timer alone must not keep node running (tests, graceful shutdown)

    return (req, res, next) => {
        const k = key(req);
        const now = Date.now();
        let entry = hits.get(k);
        if (!entry || entry.resetAt <= now) {   // first request or the old window is over
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(k, entry);
        }
        entry.count += 1;
        if (entry.count > max) {
            res.set('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
            return res.status(429).json({ error: message });
        }
        next();
    };
}


// body values can be anything (numbers, objects), the key must always be a short string
function bodyKey(value) {
    return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 100) : '';
}


const MINUTE = 60 * 1000;


// login: per ip + account, so one attacker can't guess passwords of one account,
// and still can't lock other people out of their accounts
const loginLimit = rateLimit({
    windowMs: 15 * MINUTE,
    max: 10,
    key: (req) => `${req.ip}|${bodyKey(req.body?.identifier)}`,
    message: 'Too many login attempts. Please try again in 15 minutes.',
});


const registerLimit = rateLimit({
    windowMs: 60 * MINUTE,
    max: 10,
    message: 'Too many registrations from this address. Please try again later.',
});


// every resend sends a real email: limit per address (protects the inbox) and per ip (protects our mail quota)
const resendPerEmailLimit = rateLimit({
    windowMs: 60 * MINUTE,
    max: 3,
    key: (req) => bodyKey(req.body?.email),
    message: 'Too many confirmation emails requested. Please try again in an hour.',
});


const resendPerIpLimit = rateLimit({
    windowMs: 60 * MINUTE,
    max: 10,
    message: 'Too many confirmation emails requested. Please try again in an hour.',
});


export { rateLimit, loginLimit, registerLimit, resendPerEmailLimit, resendPerIpLimit };
