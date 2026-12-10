import mongoose from 'mongoose';


async function connectDB(uri) {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });   // fail after 5s instead of 30s if mongo is down
}


async function disconnectDB() {
    await mongoose.disconnect();
}


export { connectDB, disconnectDB };