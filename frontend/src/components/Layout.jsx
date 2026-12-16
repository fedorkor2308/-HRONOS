import { Outlet } from 'react-router-dom';
import Header from './Header';


// svg filter that makes straight lines look drawn by hand:
// feTurbulence = random noise, feDisplacementMap = moves every pixel of the line a little by that noise
// used in css as filter: var(--wobble) on decoration layers only (::after borders), never on text
function PencilFilter() {
  return (
    <svg className="svg-defs" aria-hidden="true" focusable="false">
      <defs>
        <filter id="pencil-wobble" x="-5%" y="-10%" width="110%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
  );
}


function Layout() {
  return (
    <div className="layout">
      <PencilFilter />
      <Header />
      <main className="layout-main">
        <Outlet />
      </main>
    </div>
  );
}


export default Layout;

// <Outlet /> = the place where the matched child route (Login, CalendarPage, ...) is drawn