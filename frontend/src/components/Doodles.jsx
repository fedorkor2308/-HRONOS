// small pictures drawn in pencil: the paths are a little crooked on purpose, like a hand drawing
// they take the color of the text around them (stroke="currentColor"), so they follow the theme
// all of them are decoration: aria-hidden, the meaning is always in a text or an aria-label next to them

function Doodle({ viewBox = '0 0 24 24', className, children }) {
  return (
    <svg
      className={className}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}


// Chronos = time: an alarm clock
export function ClockDoodle({ className }) {
  return (
    <Doodle className={className}>
      <path d="M12.4 4.6c4.3-.2 7.6 3.1 7.7 7.4.1 4.4-3.3 7.8-7.6 7.9-4.4.1-7.9-3.3-8-7.6C4.4 8 7.6 4.7 11.6 4.5" />
      <path d="M12 8.2v4.3l2.9 1.9" />
      <path d="M4.2 6.3c.6-1.6 1.8-2.7 3.3-3.1M19.9 6.4c-.6-1.6-1.9-2.7-3.4-3.1" />
      <path d="M7.4 19.1l-1.2 1.8M16.7 19.1l1.2 1.8" />
    </Doodle>
  );
}


export function MoonDoodle({ className }) {
  return (
    <Doodle className={className}>
      <path d="M19.6 14.6c-1 3.2-4 5.5-7.5 5.4-4.4-.1-7.9-3.7-7.8-8.1.1-3.4 2.3-6.3 5.4-7.4-1.6 3.6-.4 7.6 2.9 9.6 2.2 1.3 4.8 1.4 7 .5z" />
      <path d="M17.2 4.2l.5 1.4 1.4.4-1.3.6-.3 1.4-.6-1.3-1.4-.4 1.3-.6z" strokeWidth="1.2" />
    </Doodle>
  );
}


export function SunDoodle({ className }) {
  return (
    <Doodle className={className}>
      <path d="M12.3 8c2.3 0 4 1.8 3.9 4.1-.1 2.2-1.9 3.9-4.1 3.8-2.2 0-3.9-1.9-3.8-4.1.1-2.1 1.8-3.7 3.8-3.8" />
      <path d="M12 2.6v2.2M12 19.3v2.1M2.7 12.1h2.1M19.2 11.9h2.2M5.3 5.4l1.5 1.5M17.2 17.1l1.5 1.6M5.4 18.6l1.5-1.5M17.1 6.9l1.6-1.5" />
    </Doodle>
  );
}


export function BellDoodle({ className, off = false }) {
  return (
    <Doodle className={className}>
      <path d="M5.8 16.8c1.3-1.2 1.6-2.7 1.6-5.1-.1-3 1.9-5.4 4.6-5.5 2.8-.1 4.7 2.3 4.7 5.3 0 2.4.4 3.9 1.6 5.2-4.1.5-8.3.5-12.5.1z" />
      <path d="M10.1 19.4c.6 1.2 3.3 1.3 3.9 0" />
      <path d="M12 4.1V2.9" />
      {off && <path d="M4.3 3.6l15.6 17" strokeWidth="2" />}
    </Doodle>
  );
}


// a curved arrow, drawn quickly: "start here ->"
export function ArrowDoodle({ className }) {
  return (
    <Doodle className={className} viewBox="0 0 80 40">
      <path d="M4 31c12-14 30-21 48-19 6 .6 12 2.5 18 5.6" strokeWidth="2.2" />
      <path d="M60.5 9.6c3.6 2.4 7 4.6 10.4 7.9-3.9 1.3-7.6 3.2-11 5.6" strokeWidth="2.2" />
    </Doodle>
  );
}
