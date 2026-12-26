export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 2 44 13 44 35 24 46 4 35 4 13Z" fill="#0e2238" stroke="var(--accent)" strokeWidth="2" />
      {/* a coil (induction loops) with a bolt running through it, for "Volt" + "Coil" */}
      <path
        d="M14 30c0-2.2 2.2-4 5-4s5 1.8 5 4-2.2 4-5 4-5-1.8-5-4Z"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.2"
      />
      <path
        d="M24 30c0-2.2 2.2-4 5-4s5 1.8 5 4-2.2 4-5 4-5-1.8-5-4Z"
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.2"
      />
      <path d="M27 9 17 25h6l-2 13 12-17h-6l0-12Z" fill="var(--accent)" />
    </svg>
  );
}
