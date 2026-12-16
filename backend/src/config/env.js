// checks the environment before the server starts, returns a list of problems (empty = ok)
// a missing or weak JWT_SECRET is fatal: anyone who knows the secret can sign a token for any user id


const MIN_SECRET_LENGTH = 32;
const EXAMPLE_SECRET = 'change-me-to-a-long-random-string';   // the value from .env.example is public (it is in git)


function checkEnv(env) {
    const problems = [];
    if (!env.MONGO_URI) {
        problems.push('MONGO_URI is not set (copy .env.example to .env).');
    }
    const secret = env.JWT_SECRET;
    if (!secret) {
        problems.push('JWT_SECRET is not set. Generate one with: openssl rand -hex 32');
    }
    else if (secret === EXAMPLE_SECRET) {
        problems.push('JWT_SECRET still has the example value from .env.example. Generate one with: openssl rand -hex 32');
    }
    else if (secret.length < MIN_SECRET_LENGTH) {
        problems.push(`JWT_SECRET is too short (${secret.length} chars, need at least ${MIN_SECRET_LENGTH}). Generate one with: openssl rand -hex 32`);
    }
    return problems;
}


export { checkEnv, MIN_SECRET_LENGTH };
