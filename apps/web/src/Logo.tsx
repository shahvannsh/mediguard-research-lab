/** MediGuard mark: a shield holding a capsule. Decorative; the name is always written next to it. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs><linearGradient id="mg-grad" x1="6" y1="3" x2="42" y2="45" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#0b6e75" /><stop offset="1" stopColor="#14a37f" /></linearGradient></defs>
      <path d="M24 3 42 9v14c0 11-7.500 18.500-18 22C13.500 41.500 6 34 6 23V9Z" fill="url(#mg-grad)" />
      <g transform="rotate(-45 24 24)"><path d="M19 19h5v10h-5a5 5 0 0 1 0-10Z" fill="#fff" /><path d="M24 19h5a5 5 0 0 1 0 10h-5Z" fill="#fff" fillOpacity=".55" /></g>
    </svg>
  );
}
