import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';


function RequireAuth() {
  const { token } = useSelector((state) => state.auth);
  const location = useLocation();

  if (!token) {
    // remember where the user wanted to go (e.g. an invitation link), Login sends them back after login
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}


export default RequireAuth;

// replace = don't add /login to browser history, so the back button doesn't loop between pages