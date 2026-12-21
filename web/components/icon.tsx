const paths = {
  share: <><circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/></>,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2"/></>,
  coffee: <path d="M6 3v2m4-2v2m4-2v2M3 9h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM17 9h2a3.5 3.5 0 0 1 0 7h-2"/>,
  radio: <><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4m8.4 0a6 6 0 0 0 0-8.4M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14"/></>,
  games: <path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z"/>,
  search: <><circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/></>,
  pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/></>,
  list: <path d="M3 5h12M3 11h12M3 17h7m9-8v9a3 2.5 0 1 1-3-2.5h3m0-6.5 3 1"/>,
  queue: <><path d="M3 5h18M3 12h10M3 19h10"/><path d="m17 11 5 4-5 4z" fill="currentColor"/></>,
  left: <path d="m14.5 6-6 6 6 6"/>,
  right: <path d="m9.5 6 6 6-6 6"/>,
  up: <path d="m6 15 6-6 6 6"/>,
  down: <path d="m6 9 6 6 6-6"/>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  play: <path d="M6.5 4a1 1 0 0 1 1.5-.9l13 8a1.1 1.1 0 0 1 0 1.8l-13 8a1 1 0 0 1-1.5-.9Z" stroke="none" fill="currentColor"/>,
  pause: <path d="M5 4h5v16H5zm9 0h5v16h-5z" stroke="none" fill="currentColor"/>,
  previous: <path d="M4 5h2.8v14H4zm15.5 0-12 7 12 7z" fill="currentColor" strokeWidth="1"/>,
  next: <path d="M20 5h-2.8v14H20zM4.5 5l12 7-12 7z" fill="currentColor" strokeWidth="1"/>,
  levels: <path d="M3 11v3m4.5-7v11M12 3v18m4.5-13v9M21 10v4" strokeWidth="2.5"/>,
  youtube: <path fill="currentColor" stroke="none" fillRule="evenodd" d="M12 4C2 4 1 4.3 1 12s1 8 11 8 11-.3 11-8-1-8-11-8ZM10 8.6v6.8l6-3.4Z"/>,
  spotify: <><circle cx="12" cy="12" r="11" fill="currentColor" stroke="none"/><path d="M5 9q7-2.5 14 1M6 12.6q6-2 12 1M7 16q5-1.5 10 1" stroke="#101113" strokeWidth="1.7"/></>,
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  );
}
