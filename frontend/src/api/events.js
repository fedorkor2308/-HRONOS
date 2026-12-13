import api from './client';


// params: { from, to, calendars, types, tag, q } -> axios turns them into ?from=...&to=...
const getEvents = (params) => api.get('/events', { params }).then(r => r.data);


const getMyTasks = (params) => api.get('/events/tasks', { params }).then(r => r.data);


const getEventTags = () => api.get('/events/tags').then(r => r.data);


const getEvent = (id) => api.get(`/events/${id}`).then(r => r.data);


const createEvent = (body) => api.post('/events', body).then(r => r.data);


const updateEvent = (id, body) => api.patch(`/events/${id}`, body).then(r => r.data);


const deleteEvent = (id) => api.delete(`/events/${id}`);


const shareEvent = (id) => api.post(`/events/${id}/share`).then(r => r.data);


const unshareEvent = (id) => api.delete(`/events/${id}/share`);


const emailSharedEvent = (id, email) => api.post(`/events/${id}/share/email`, { email }).then(r => r.data);


const getSharedEvent = (token) => api.get(`/events/shared/${token}`).then(r => r.data);


const copySharedEvent = (token, calendar) => api.post(`/events/shared/${token}/copy`, calendar ? { calendar } : {}).then(r => r.data);


const getEventMessages = (id) => api.get(`/events/${id}/messages`).then(r => r.data);


const sendEventMessage = (id, text) => api.post(`/events/${id}/messages`, { text }).then(r => r.data);


const deleteEventMessage = (id, messageId) => api.delete(`/events/${id}/messages/${messageId}`);


const getSharedEventMessages = (token) => api.get(`/events/shared/${token}/messages`).then(r => r.data);


const sendSharedEventMessage = (token, text) => api.post(`/events/shared/${token}/messages`, { text }).then(r => r.data);


const deleteSharedEventMessage = (token, messageId) => api.delete(`/events/shared/${token}/messages/${messageId}`);


export {
  getEvents, getMyTasks, getEventTags, getEvent, createEvent, updateEvent, deleteEvent,
  shareEvent, unshareEvent, emailSharedEvent, getSharedEvent, copySharedEvent,
  getEventMessages, sendEventMessage, deleteEventMessage,
  getSharedEventMessages, sendSharedEventMessage, deleteSharedEventMessage,
};