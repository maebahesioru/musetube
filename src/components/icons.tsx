// Shared SVG icons (24x24, currentColor). Used instead of emoji across the site.
type P = { size?: number; className?: string };

function base(size: number, className?: string) {
  return {
    width: size, height: size, viewBox: "0 0 24 24",
    fill: "currentColor", className, "aria-hidden": true as const,
  };
}

export function IconPlay({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M8 5.14v13.72c0 .8.87 1.3 1.56.88l10.5-6.86a1.02 1.02 0 0 0 0-1.76L9.56 4.26A1.02 1.02 0 0 0 8 5.14z" /></svg>;
}
export function IconPause({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M7 4.5A1.5 1.5 0 0 0 5.5 6v12A1.5 1.5 0 0 0 7 19.5h1A1.5 1.5 0 0 0 9.5 18V6A1.5 1.5 0 0 0 8 4.5H7zm9 0A1.5 1.5 0 0 0 14.5 6v12A1.5 1.5 0 0 0 16 19.5h1A1.5 1.5 0 0 0 18.5 18V6A1.5 1.5 0 0 0 17 4.5h-1z" /></svg>;
}
export function IconThumbUp({ size = 24, className, filled }: P & { filled?: boolean }) {
  if (filled) return <svg {...base(size, className)}><path d="M2.5 20.5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1h2v10h-2zM21.9 10.1a2 2 0 0 0-1.85-2.6H14.4l.93-4.57.03-.32a1.5 1.5 0 0 0-.44-1.06L13.9 1.53a1.5 1.5 0 0 0-2.12 0L6.2 7.11A2 2 0 0 0 5.6 8.5v11A2 2 0 0 0 7.6 21.5h8.9c.83 0 1.54-.5 1.84-1.22l2.9-7.05c.09-.23.14-.47.14-.73l.52-2.4z" /></svg>;
  return <svg {...base(size, className)}><path d="M4 21.5H2.5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1H4v10zm16.9-9.5h-6.18l.95-4.57.03-.32a1.5 1.5 0 0 0-.44-1.06L14.24 5.03a1.5 1.5 0 0 0-2.12 0L6.54 10.6a2 2 0 0 0-.59 1.41v7.99a2 2 0 0 0 2 2h8.95c.83 0 1.54-.5 1.84-1.22l2.9-7.05c.09-.23.14-.47.14-.73V14a2 2 0 0 0-1.88-2zM20.28 12l-2.9 7.05a.5.5 0 0 1-.43.28H7.95V12.01l4.9-4.89-.95 4.57c-.1.46.26.91.73.91h7.65v.4z" transform="translate(0.75 -2)" /></svg>;
}
export function IconThumbDown({ size = 24, className, filled }: P & { filled?: boolean }) {
  return (
    <span style={{ transform: "scaleY(-1)", display: "inline-flex" }}>
      <IconThumbUp size={size} className={className} filled={filled} />
    </span>
  );
}
export function IconSearch({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z" /></svg>;
}
export function IconGlobe({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2 0 .68.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zm2.34-1.4c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2 0-.68-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z" /></svg>;
}
export function IconBolt({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M13 2 4.09 13.97a.6.6 0 0 0 .48.97H11l-1.2 6.2a.4.4 0 0 0 .68.32L19.9 10.03a.6.6 0 0 0-.48-.97H13l1.2-6.2a.4.4 0 0 0-.68-.32L13 2z" transform="translate(0.5 0)" /></svg>;
}
export function IconFilm({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M19.82 2H4.18A2.18 2.18 0 0 0 2 4.18v15.64A2.18 2.18 0 0 0 4.18 22h15.64A2.18 2.18 0 0 0 22 19.82V4.18A2.18 2.18 0 0 0 19.82 2zM10 5h2v4h-2V5zm0 14h2v-4h-2v4zm-6-4h2v4H4v-4zm0-6h2v4H4V9zm0-5h2v4H4V4zm14 15h-2v-4h2v4zm0-10h2v4h-2V9zm2-5v4h-2V4h2zm-4 1h2v4h-2V5z" /></svg>;
}
export function IconVolumeHigh({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" /></svg>;
}
export function IconVolumeOff({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M3 9v6h4l5 5V4L7 9H3zm13.59 3.41 2.7-2.7-1.41-1.41-2.7 2.7-2.7-2.7-1.41 1.41 2.7 2.7-2.7 2.7 1.41 1.41 2.7-2.7 2.7 2.7 1.41-1.41-2.7-2.7z" /></svg>;
}
export function IconFullscreen({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" /></svg>;
}
export function IconFullscreenExit({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" /></svg>;
}
export function IconHome({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 3l9 8h-3v9a1 1 0 0 1-1 1h-4v-6h-2v6H7a1 1 0 0 1-1-1v-9H3l9-8z" /></svg>;
}
export function IconShorts({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M17.77 2.43a2 2 0 0 0-1.54-.93L8.53 2 5.1 2.5A2.2 2.2 0 0 0 3.5 4.67L3 17.5A2.2 2.2 0 0 0 5.2 19.7l13.3-.7a2.2 2.2 0 0 0 2.1-2.3l-1.3-12.7a2 2 0 0 0-1.53-1.57zM10 15.5v-7l6 3.5-6 3.5z" transform="rotate(4 12 12)" /></svg>;
}
export function IconUserCircle({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm0 13.2a8.2 8.2 0 0 1-6-2.7c.6-2 3.9-3 6-3s5.4 1 6 3a8.2 8.2 0 0 1-6 2.7z" /></svg>;
}
export function IconHistory({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M13 3a9 9 0 0 0-8.94 8H3a1 1 0 0 0 0 2h3a1 1 0 0 0 1-1V8a1 1 0 0 0-2 0v1.08A7 7 0 1 1 12 19a7 7 0 0 1-6.32-3.11 1 1 0 1 0-1.74 1A9 9 0 1 0 13 3zm-1 5a1 1 0 0 0-1 1v4a1 1 0 0 0 .47.84l3.5 2a1 1 0 1 0 1-1.74L13 12.24V9a1 1 0 0 0-1-1z" transform="translate(0.5 0)" /></svg>;
}
export function IconPlaylist({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M3 6h11a1 1 0 0 0 0-2H3a1 1 0 0 0 0 2zm0 5h11a1 1 0 0 0 0-2H3a1 1 0 0 0 0 2zm0 5h7a1 1 0 0 0 0-2H3a1 1 0 0 0 0 2zm12 4.5v-9l7 4.5-7 4.5z" /></svg>;
}
export function IconClockLater({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.2 14.2L11 13V7h1.5v5.2l4.5 2.7-.8 1.3z" /></svg>;
}
export function IconSubscriptions({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M20 8H4V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2zm-9-6H7a1 1 0 0 0 0 2h10a1 1 0 0 0 0-2h-6zM4 10v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8H4zm6 7.5v-5l5 2.5-5 2.5z" transform="translate(0 1)" /></svg>;
}
export function IconMenu({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M3 6h18a1 1 0 0 0 0-2H3a1 1 0 0 0 0 2zm18 5H3a1 1 0 0 0 0 2h18a1 1 0 0 0 0-2zM3 18h18a1 1 0 0 0 0-2H3a1 1 0 0 0 0 2z" /></svg>;
}
export function IconPlus({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M11 5a1 1 0 0 1 2 0v6h6a1 1 0 0 1 0 2h-6v6a1 1 0 0 1-2 0v-6H5a1 1 0 0 1 0-2h6V5z" /></svg>;
}
export function IconTrash({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5a1 1 0 0 0 0 2h14a1 1 0 0 0 0-2z" /></svg>;
}
export function IconCheck({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>;
}
export function IconX({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>;
}
export function IconInfo({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" /></svg>;
}
export function IconDoc({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" /></svg>;
}
export function IconShield({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z" /></svg>;
}
export function IconMic({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21H7v2h10v-2h-4v-3.08A7 7 0 0 0 19 11h-2z" /></svg>;
}
export function IconBell({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6v-5c0-3.07-1.63-5.64-4.5-6.32V4a2.5 2.5 0 0 0-5 0v.68C6.64 5.36 5 7.92 5 11v5l-2 2v1h18v-1l-2-2z" /></svg>;
}
export function IconKey({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12.65 10.37a5.5 5.5 0 1 0 3.98 6.83c.2.2.48.31.77.31H19a2 2 0 0 0 2-2v-2h-4v-2h4v-1.6a2 2 0 0 0-.59-1.43l-4.6-4.6a5.48 5.48 0 0 0-3.16-1zM9 9.5A1.75 1.75 0 1 1 10.75 11 1.75 1.75 0 0 1 9 9.5z" transform="translate(-1.5 1)" /></svg>;
}
export function IconRewind10({ size = 24, className }: P) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 5V1.8L6.8 6 12 10.2V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z" />
      <text x="12" y="17.6" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="currentColor">10</text>
    </svg>
  );
}
export function IconForward10({ size = 24, className }: P) {
  return (
    <svg {...base(size, className)}>
      <path d="M12 5V1.8l5.2 4.2L12 10.2V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z" />
      <text x="12" y="17.6" textAnchor="middle" fontSize="6.4" fontWeight="700" fill="currentColor">10</text>
    </svg>
  );
}
export function IconCC({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1a1 1 0 0 1-1 1h-3.5a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1H17a1 1 0 0 1 1 1v1z" /></svg>;
}
export function IconGear({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M19.14 12.94a7.07 7.07 0 0 0 0-1.88l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54A.484.484 0 0 0 13.92 2H10.08a.484.484 0 0 0-.48.41l-.36 2.54a7.03 7.03 0 0 0-1.62.94l-2.39-.96a.488.488 0 0 0-.59.22L2.72 8.87a.49.49 0 0 0 .12.61l2.03 1.58a7.07 7.07 0 0 0 0 1.88l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.14.24.42.34.59.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54a7.03 7.03 0 0 0 1.62-.94l2.39.96c.22.12.45.02.59-.22l1.92-3.32a.49.49 0 0 0-.12-.61l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z" /></svg>;
}
export function IconShare({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M13 5.41V3a1 1 0 0 0-1.68-.7l-7 6a1 1 0 0 0 0 1.4l7 6A1 1 0 0 0 13 15v-2.59c3.1 0 5.4 1.04 7 3.09.17.22.53.13.53-.13V11c0-4.97-3.36-5.59-7.53-5.59z" transform="scale(-1 1) translate(-24 0)" /></svg>;
}
export function IconDownload({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" /></svg>;
}
export function IconBookmark({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M17 3H7a2 2 0 0 0-2 2v16l7-3 7 3V5a2 2 0 0 0-2-2z" /></svg>;
}
export function IconBellOff({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22zm7-6v-5c0-3.07-1.63-5.64-4.5-6.32V4a2.5 2.5 0 0 0-5 0v.68C6.64 5.36 5 7.92 5 11v4.24L3.24 3.24 2 4.48 19.52 20l1.24-1.24L19 16z" /></svg>;
}
export function IconLink({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M3.9 12a5 5 0 0 1 5-5h4v2h-4a3 3 0 0 0 0 6h4v2h-4a5 5 0 0 1-5-5zm7-1h6v2h-6v-2zm4.1-4h-4V5h4a5 5 0 0 1 0 10h-4v-2h4a3 3 0 0 0 0-6z" /></svg>;
}
export function IconGamepad({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M7.5 6h9A5.5 5.5 0 0 1 22 11.5c0 1.57-.66 2.99-1.72 3.99a3.5 3.5 0 0 1-4.96 0L13.9 13.6a2.65 2.65 0 0 0-3.8 0l-1.42 1.39a3.5 3.5 0 0 1-4.96 0A5.48 5.48 0 0 1 2 11.5 5.5 5.5 0 0 1 7.5 6zM7 9v2H5v2h2v2h2v-2h2v-2H9V9H7zm9.25.25a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm2.5 3a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z" /></svg>;
}
export function IconMusic({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 3v10.55a4 4 0 1 0 2 3.45V7h4V3h-6z" /></svg>;
}
export function IconComment({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z" /></svg>;
}
export function IconCopy({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z" /></svg>;
}
export function IconSun({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0-5 1 2.5L12 5l-1-2.5L12 2zm0 20-1-2.5L12 19l1 2.5L12 22zM2 12l2.5-1L5 12l-2.5 1L2 12zm20 0-2.5 1L19 12l2.5-1L22 12zM4.9 4.9l2 .5-.5-2 1.5 1.5zm14.2 14.2-2-.5.5 2-1.5-1.5zM19.1 4.9l-2 .5.5-2-1.5 1.5zm-14.2 14.2 2-.5-.5 2 1.5-1.5z" transform="scale(0.92) translate(1 1)" /></svg>;
}
export function IconSparkles({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 2l1.8 5.7L19.5 9l-5.7 1.3L12 16l-1.8-5.7L4.5 9l5.7-1.3L12 2zm7 10 .9 2.6 2.6.9-2.6.9L19 19l-.9-2.6-2.6-.9 2.6-.9L19 12zM5 14l.7 2 2 .7-2 .7L5 19.4 4.3 17.4l-2-.7 2-.7L5 14z" /></svg>;
}
export function IconMoon({ size = 24, className }: P) {
  return <svg {...base(size, className)}><path d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-5.4-5.4c0-1.81 1.03-3.42 2.56-4.4C12.22 3.06 12.11 3 12 3z" /></svg>;
}
