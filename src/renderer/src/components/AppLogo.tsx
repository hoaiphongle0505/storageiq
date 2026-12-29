/**
 * The StorageIQ logo: the master artwork of build/icon.svg as inline SVG (no asset to load, so the
 * CSP stays as it is). AppLogo.test.tsx compares it with the file, so the two cannot drift.
 */
export function AppLogo({ size }: { size: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="13.25" fill="#0a0a0b" />
      <g transform="translate(32 27) scale(.88) translate(-32 -31)">
        <path d="M15.5 23 16.5 8.5 28 14zM48.5 23 47.5 8.5 36 14z" fill="#f6efe0" />
        <path d="M32 11C44 11 51 20 51 33S44 55 32 55 13 46 13 33 20 11 32 11z" fill="#f6efe0" />
        <circle cx="24.2" cy="29" r="8.4" fill="#0a0a0b" />
        <circle cx="39.8" cy="29" r="8.4" fill="#0a0a0b" />
        <circle cx="24.2" cy="29" r="5.3" fill="none" stroke="#f2a900" strokeWidth="1.3" />
        <circle cx="39.8" cy="29" r="5.3" fill="none" stroke="#f2a900" strokeWidth="1.3" />
        <circle cx="24.2" cy="29" r="2.4" fill="#f2a900" />
        <circle cx="39.8" cy="29" r="2.4" fill="#f2a900" />
        <path d="M29.6 34.4Q32 33 34.4 34.4L32 40.4z" fill="#f2a900" />
        <path
          d="M24.5 43.4q2.5 3.2 5 0q2.5 3.2 5 0q2.5 3.2 5 0 M27 48.2q2.5 3.2 5 0q2.5 3.2 5 0"
          fill="none"
          stroke="#0a0a0b"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <rect x="12" y="52.6" width="40" height="3.4" rx="1.7" fill="#f2a900" />
      <path d="M26 49.5v3.5M38 49.5v3.5" stroke="#f2a900" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}
