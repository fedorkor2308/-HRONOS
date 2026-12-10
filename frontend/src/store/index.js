import { configureStore } from '@reduxjs/toolkit';
import authReducer from './authSlice';
import calendarsReducer from './calendarsSlice';
// slice writes reducer, index connects it under a name


const store = configureStore({
    reducer: {
        auth: authReducer,
        calendars: calendarsReducer,
    },
});


export default store;