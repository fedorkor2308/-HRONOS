import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Routes, Route } from 'react-router-dom';
import { fetchMe, sessionExpired } from './store/authSlice';
import Layout from './components/Layout';
import RequireAuth from './components/RequireAuth';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import CalendarPage from './pages/CalendarPage';
import TasksPage from './pages/TasksPage';
import EventEditor from './pages/EventEditor';
import CalendarSettings from './pages/CalendarSettings';
import InvitationPage from './pages/InvitationPage';
import SharedEventPage from './pages/SharedEventPage';
import NotFound from './pages/NotFound';
import './App.css';


function App() {
  const dispatch = useDispatch();
  const { token } = useSelector((state) => state.auth);

  useEffect(() => {   // after a page reload we only have the token, so load the user again
    if (token) dispatch(fetchMe());
  }, [token, dispatch]);

  useEffect(() => {   // client.js fires this event when the api says 401 (token expired)
    const onExpired = () => dispatch(sessionExpired());
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);   // cleanup when App unmounts
  }, [dispatch]);

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email/:token" element={<VerifyEmail />} />
        <Route path="/invitations/:token" element={<InvitationPage />} />
        <Route path="/events/shared/:token" element={<SharedEventPage />} />

        <Route element={<RequireAuth />}>
          <Route path="/" element={<CalendarPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/events/new" element={<EventEditor />} />
          <Route path="/events/:id/edit" element={<EventEditor />} />
          <Route path="/calendars/:id" element={<CalendarSettings />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}


export default App;

// <Route element={<Layout />}> without a path = wrapper: header + <Outlet /> where the child page goes
// <Route element={<RequireAuth />}> = guard: children render only when logged in, otherwise redirect to /login