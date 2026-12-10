import { verifyToken } from '../utils/token.js';


function authenticate(req, res, next) {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'No valid token provided.' });
    }
    const token = header.split(' ')[1];   // take only the token (the second part, after "Bearer ")
    try {
        req.user = verifyToken(token);   // { id, iat, exp }
        next();
    }
    catch { return res.status(401).json({ error: 'Invalid or expired token.' }); }
}


export { authenticate };