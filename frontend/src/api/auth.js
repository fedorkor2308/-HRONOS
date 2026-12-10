import api from './client';


const register = (body) => api.post('/auth/register', body).then(r => r.data);   // { token, user }


const login = (identifier, password) => api.post('/auth/login', { identifier, password }).then(r => r.data);   // { token, user }


const getMe = () => api.get('/auth/me').then(r => r.data.user);


const logout = () => api.post('/auth/logout').then(r => r.data);


export { register, login, getMe, logout };