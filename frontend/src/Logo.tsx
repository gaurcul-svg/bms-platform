export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M24 2 44 13 44 35 24 46 4 35 4 13Z"
        fill="#0e2238"
        stroke="var(--accent)"
        strokeWidth="2"
      />
      <path d="M26 10 15 26h7l-2 12 13-18h-8l1-10Z" fill="var(--accent)" />
    </svg>
  );
}
