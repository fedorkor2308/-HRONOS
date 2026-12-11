import mongoose from 'mongoose';


// tests use their own database, so they never touch the data you see in the app
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://localhost:27017/chronos_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.SMTP_HOST = '127.0.0.1';   // nothing listens on port 1 -> emails fail at once, no real or ethereal mail
process.env.SMTP_PORT = '1';
process.env.HOLIDAYS_API_URL = 'http://127.0.0.1:1';   // holidays api "down" -> tests don't depend on the internet


let server;
let base;


// starts the real express app on a free port (0 = the OS picks one) with an empty test database
async function startApp() {
    const { default: app } = await import('../src/app.js');   // imported after the env above is set
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map(m => m.syncIndexes()));   // unique indexes must exist for the tests
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api`;
}


async function stopApp() {
    server.close();
    await mongoose.disconnect();
}


// small fetch wrapper: call('POST', '/events', token, body) -> { status, body }
async function call(method, path, token, body) {
    const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
}


// registers a user and returns { token, id, email, mainId }
async function newUser(login, extra = {}) {
    const email = `${login}@test.com`;
    const r = await call('POST', '/auth/register', null, {
        login, email, password: 'secret123', password_confirmation: 'secret123', ...extra,
    });
    const { default: User } = await import('../src/models/user.model.js');
    const created = await User.findById(r.body.user._id).select('+verificationToken');
    await call('POST', `/auth/verify-email/${created.verificationToken}`);
    const loggedIn = await call('POST', '/auth/login', null, { identifier: login, password: 'secret123' });
    const calendars = await call('GET', '/calendars', loggedIn.body.token);
    return { token: loggedIn.body.token, id: loggedIn.body.user._id, email: loggedIn.body.user.email, mainId: calendars.body.find(c => c.isMyMain)._id };
}


export { startApp, stopApp, call, newUser };