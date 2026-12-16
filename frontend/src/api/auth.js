import api from './client';


const register = (body) => api.post('/auth/register', body).then(r => r.data);


const verifyEmail = (token) => api.post(`/auth/verify-email/${token}`).then(r => r.data);


const resendVerification = (email) => api.post('/auth/resend-verification', { email }).then(r => r.data);


const login = (identifier, password) => api.post('/auth/login', { identifier, password }).then(r => r.data);   // { token, user }


const getMe = () => api.get('/auth/me').then(r => r.data.user);


const updateNotificationSettings = (body) => api.patch('/auth/me/notifications', body).then(r => r.data.user);


const logout = () => api.post('/auth/logout').then(r => r.data);


export { register, verifyEmail, resendVerification, login, getMe, updateNotificationSettings, logout };