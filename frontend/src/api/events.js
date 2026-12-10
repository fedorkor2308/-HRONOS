import api from './client';


// params: { from, to, calendars, types, tag, q } -> axios turns them into ?from=...&to=...
const getEvents = (params) => api.get('/events', { params }).then(r => r.data);


const getEvent = (id) => api.get(`/events/${id}`).then(r => r.data);


const createEvent = (body) => api.post('/events', body).then(r => r.data);


const updateEvent = (id, body) => api.patch(`/events/${id}`, body).then(r => r.data);


const deleteEvent = (id) => api.delete(`/events/${id}`);


export { getEvents, getEvent, createEvent, updateEvent, deleteEvent };