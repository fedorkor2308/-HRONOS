import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as authApi from '../api/auth';
import { errorText } from '../api/client';


// thunks = async actions: they call the api, then redux runs pending/fulfilled/rejected below
// rejectWithValue passes our readable error text to the "rejected" case
export const loginUser = createAsyncThunk('auth/login', async ({ identifier, password }, { rejectWithValue }) => {
    try {
        const data = await authApi.login(identifier, password);
        localStorage.setItem('token', data.token);   // survives page reload
        return data.user;
    }
    catch (err) {
        return rejectWithValue({
            error: errorText(err),
            unverifiedEmail: err.response?.data?.needsVerification ? err.response.data.email : '',
        });
    }
});


export const registerUser = createAsyncThunk('auth/register', async (body, { rejectWithValue }) => {
    try {
        return await authApi.register(body);
    }
    catch (err) { return rejectWithValue(errorText(err)); }
});


export const fetchMe = createAsyncThunk('auth/me', async (_, { rejectWithValue }) => {
    try {
        return await authApi.getMe();
    }
    catch (err) { return rejectWithValue(errorText(err)); }
});


export const updateNotifications = createAsyncThunk('auth/updateNotifications', async (body, { rejectWithValue }) => {
    try {
        return await authApi.updateNotificationSettings(body);
    }
    catch (err) { return rejectWithValue(errorText(err)); }
});


export const logoutUser = createAsyncThunk('auth/logout', async () => {
    try { await authApi.logout(); } catch {}   // even if the call fails, log out locally
    localStorage.removeItem('token');
});


const authSlice = createSlice({
    name: 'auth',
    initialState: {
        token: localStorage.getItem('token'),   // logged in after reload if a token is saved
        user: null,
        status: 'idle',   // idle | loading | failed
        error: '',
        unverifiedEmail: '',
    },
    reducers: {
        clearAuthError(state) {
            state.error = '';
            state.unverifiedEmail = '';
        },
        sessionExpired(state) {   // called when the api answers 401 (token expired)
            state.token = null;
            state.user = null;
        },
    },
    extraReducers: (builder) => {
        builder
            .addCase(loginUser.pending, (state) => {
                state.status = 'loading';
                state.error = '';
                state.unverifiedEmail = '';
            })
            .addCase(loginUser.fulfilled, (state, action) => {
                state.status = 'idle';
                state.user = action.payload;
                state.token = localStorage.getItem('token');
                state.unverifiedEmail = '';
            })
            .addCase(loginUser.rejected, (state, action) => {
                state.status = 'failed';
                state.error = action.payload?.error || 'Login failed.';
                state.unverifiedEmail = action.payload?.unverifiedEmail || '';
            })
            .addCase(registerUser.pending, (state) => {
                state.status = 'loading';
                state.error = '';
            })
            .addCase(registerUser.fulfilled, (state) => {
                state.status = 'idle';
            })
            .addCase(registerUser.rejected, (state, action) => {
                state.status = 'failed';
                state.error = action.payload;
            })
            .addCase(fetchMe.fulfilled, (state, action) => { state.user = action.payload; })
            .addCase(fetchMe.rejected, (state) => { state.token = null; state.user = null; })
            .addCase(updateNotifications.fulfilled, (state, action) => { state.user = action.payload; })
            .addCase(logoutUser.fulfilled, (state) => { state.token = null; state.user = null; });
    },
});


export const { clearAuthError, sessionExpired } = authSlice.actions;
export default authSlice.reducer;

// state.auth.token = "am I logged in", state.auth.user = who I am (loaded by fetchMe after reload)
// pages read them with useSelector((state) => state.auth)