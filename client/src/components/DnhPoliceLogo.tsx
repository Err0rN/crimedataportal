export function DnhPoliceLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="DNH & DD Police Emblem"
    >
      <path
        d="M32 4L54 12V30C54 44.5 44.5 55.2 32 60C19.5 55.2 10 44.5 10 30V12L32 4Z"
        fill="#0B2240"
        stroke="#D4AF37"
        strokeWidth="3"
      />
      <path
        d="M32 10L48 16V30C48 41.2 41 49.6 32 53.6C23 49.6 16 41.2 16 30V16L32 10Z"
        fill="#133463"
        stroke="#D4AF37"
        strokeWidth="1.2"
      />
      <circle cx="32" cy="27" r="7" stroke="#D4AF37" strokeWidth="2" />
      <path d="M32 20V34M25 27H39" stroke="#D4AF37" strokeWidth="1.5" />
      <path
        d="M22 41H42"
        stroke="#D4AF37"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
