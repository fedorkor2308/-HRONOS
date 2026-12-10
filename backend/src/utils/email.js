import nodemailer from 'nodemailer';


let transporter;
let isTestAccount = false;


// real smtp if SMTP_HOST is set in .env, otherwise a free ethereal test inbox (like in usof)
// ethereal doesn't deliver anything, it gives a preview link where you can see the email
async function getTransporter() {
    if (transporter) return transporter;
    if (process.env.SMTP_HOST) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT) || 587,
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        });
    }
    else {
        const testAccount = await nodemailer.createTestAccount();
        transporter = nodemailer.createTransport({
            host: 'smtp.ethereal.email',
            port: 587,
            auth: { user: testAccount.user, pass: testAccount.pass },
        });
        isTestAccount = true;
    }
    return transporter;
}


// returns the preview url (ethereal) or null (real smtp)
async function sendEmail({ to, subject, html }) {
    const t = await getTransporter();
    const info = await t.sendMail({ from: process.env.MAIL_FROM || '"Chronos" <no-reply@chronos.local>', to, subject, html });
    const previewUrl = isTestAccount ? nodemailer.getTestMessageUrl(info) : null;
    if (previewUrl) console.log('Email preview URL:', previewUrl);
    return previewUrl;
}


// sending must never break the request: on error log it and return { sent: false }
async function trySendEmail(message) {
    try {
        const previewUrl = await sendEmail(message);
        return { sent: true, previewUrl };
    }
    catch (err) {
        console.error(`Email to ${message.to} failed:`, err.message);
        return { sent: false, previewUrl: null };
    }
}


// user text goes into html emails, so < > & " ' must be escaped (otherwise someone can inject html/links)
function escapeHtml(text = '') {
    return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}


export { sendEmail, trySendEmail, escapeHtml };