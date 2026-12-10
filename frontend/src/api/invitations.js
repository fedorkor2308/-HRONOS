import api from './client';


const getInvitation = (token) => api.get(`/invitations/${token}`).then(r => r.data);   // public, works before login


const acceptInvitation = (token) => api.post(`/invitations/${token}/accept`).then(r => r.data);


const declineInvitation = (token) => api.post(`/invitations/${token}/decline`).then(r => r.data);


export { getInvitation, acceptInvitation, declineInvitation };