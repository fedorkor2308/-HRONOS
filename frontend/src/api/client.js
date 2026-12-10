import axios from 'axios';


const api = axios.create({
    baseURL: `${import.meta.env.VITE_API_URL}/api`,   // every call starts with http://localhost:3000/api
});


api.interceptors.request.use((config) => {  // attach token before every call (same as usof)
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});


api.interceptors.response.use(  // check for 401 (unauthorized) after every reply
    (response) => response,
    (error) => {
        if (error.response?.status === 401 && localStorage.getItem('token')) {
            localStorage.removeItem('token');
            window.dispatchEvent(new Event('auth:expired'));   // App.jsx listens and logs the user out in redux
        }
        return Promise.reject(error);
    }
);


// turns any axios error into one readable sentence for the UI
function errorText(err) {
    return err.response?.data?.error || (err.response ? `Error ${err.response.status}` : 'Server is not reachable.');
}


export { errorText };
export default api;

// vite reads env vars from frontend/.env, but only the ones starting with VITE_
// they are read with import.meta.env.X (CRA used process.env.REACT_APP_X)
// the value is pasted into the code at build time, so it is public: never put secrets in VITE_ vars