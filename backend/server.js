import app from './src/app.js';
import { connectDB, disconnectDB } from './src/config/db.js';
import { startNotificationJob, stopNotificationJob } from './src/services/notification.service.js';


const PORT = process.env.PORT || 3000;


async function start() {
    if (!process.env.MONGO_URI) {
        console.error('MONGO_URI is not set (copy .env.example to .env).');
        process.exit(1);
    }
    try {
        await connectDB(process.env.MONGO_URI);
        console.log('Database connection established');
        const server = app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });
        startNotificationJob();   // email reminders, checks every minute
        const shutdown = async () => {   // ctrl+c or docker stop -> close server and db
            stopNotificationJob();
            server.close();
            await disconnectDB();
            process.exit(0);
        };
        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
    }
    catch (err) {
        console.error('Unable to connect to the database:', err.message);
        process.exit(1);
    }
}


start();