export function Logo({ size = "md" }: { size?: "md" | "xl" }) {
  const big = size === "xl";
  return (
    <span className="inline-flex items-center gap-2 sm:gap-3">
      <span className={`font-extrabold tracking-[-0.05em] text-foreground ${big ? "text-[3.5rem] leading-none sm:text-[5rem]" : "text-xl"}`}>Covered</span>
      <svg className={big ? "h-9 w-9 sm:h-12 sm:w-12" : "h-5 w-5"} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#3ECF8E" />
        <path d="M7 12.5l3.4 3.4L17 9" fill="none" stroke="#0a0a0a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
