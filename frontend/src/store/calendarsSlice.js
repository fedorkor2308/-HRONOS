import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getCalendars } from '../api/calendars';
import { errorText } from '../api/client';
import { logoutUser, sessionExpired } from './authSlice';


// the list of my calendars is needed in many places (sidebar, create forms, editor), so it lives in redux
// after any change (new calendar, color, hidden...) components just dispatch fetchCalendars() again
export const fetchCalendars = createAsyncThunk('calendars/fetch', async (_, { rejectWithValue }) => {
    try {
        return await getCalendars();
    }
    catch (err) { return rejectWithValue(errorText(err)); }
});


const calendarsSlice = createSlice({
    name: 'calendars',
    initialState: {
        items: [],   // [{ _id, name, color, role, hidden, isMain, isMyMain, ... }], last one is the virtual "holidays"
        status: 'idle',
        error: '',
    },
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchCalendars.pending, (state) => { state.status = 'loading'; })
            .addCase(fetchCalendars.fulfilled, (state, action) => {
                state.status = 'idle';
                state.items = action.payload;
                state.error = '';
            })
            .addCase(fetchCalendars.rejected, (state, action) => {
                state.status = 'failed';
                state.error = action.payload;
            })
            // another user logging in on the same tab must not see the old list
            .addCase(logoutUser.fulfilled, (state) => { state.items = []; })
            .addCase(sessionExpired, (state) => { state.items = []; });
    },
});


export default calendarsSlice.reducer;


// helpers used by several components
export const realCalendars = (items) => items.filter(c => !c.virtual);   // without "holidays"
export const mainCalendar = (items) => items.find(c => c.isMyMain);