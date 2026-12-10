export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="text-xl font-semibold tracking-tight text-foreground">Covered</span>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#3ECF8E" />
        <path d="M7 12.5l3.4 3.4L17 9" fill="none" stroke="#0b1f17" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
