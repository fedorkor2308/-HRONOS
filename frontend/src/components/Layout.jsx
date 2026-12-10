import { Outlet } from 'react-router-dom';
import Header from './Header';


function Layout() {
  return (
    <div className="layout">
      <Header />
      <main className="layout-main">
        <Outlet />
      </main>
    </div>
  );
}


export default Layout;

// <Outlet /> = the place where the matched child route (Login, CalendarPage, ...) is drawn