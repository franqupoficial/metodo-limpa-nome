export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden>
        <rect width="64" height="64" rx="16" fill="#11151c" />
        <circle cx="26" cy="24" r="9" fill="none" stroke="#fff" strokeWidth="5" />
        <path d="M10 50c2-9 8-13 16-13s14 4 16 13" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        <path d="M42 30h14" stroke="#168BFF" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <span className="text-sm font-semibold tracking-[0.18em]">
        UNFOLLOW <span className="text-accent">PRO</span>
      </span>
    </div>
  );
}
