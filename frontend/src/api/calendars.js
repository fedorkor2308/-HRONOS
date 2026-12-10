import api from './client';


const getCalendars = () => api.get('/calendars').then(r => r.data);   // mine + virtual "holidays" at the end


const getCalendar = (id) => api.get(`/calendars/${id}`).then(r => r.data);   // with my role, color, hidden


const createCalendar = (body) => api.post('/calendars', body).then(r => r.data);


const updateCalendar = (id, body) => api.patch(`/calendars/${id}`, body).then(r => r.data);   // owner: name, description, color


const deleteCalendar = (id) => api.delete(`/calendars/${id}`);


const updateMySettings = (id, body) => api.patch(`/calendars/${id}/me`, body).then(r => r.data);   // own color, hidden


const getMembers = (id) => api.get(`/calendars/${id}/members`).then(r => r.data);


const removeMember = (id, userId) => api.delete(`/calendars/${id}/members/${userId}`);


const inviteToCalendar = (id, email) => api.post(`/calendars/${id}/invitations`, { email }).then(r => r.data);


const getInvitations = (id) => api.get(`/calendars/${id}/invitations`).then(r => r.data);


export {
    getCalendars, getCalendar, createCalendar, updateCalendar, deleteCalendar, updateMySettings,
    getMembers, removeMember, inviteToCalendar, getInvitations,
};