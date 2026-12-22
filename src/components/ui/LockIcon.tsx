/**
 * Padlock icon. The M.Design icon set has no lock, so this one is drawn to match it
 * (24px grid, currentColor stroke, width 1.75). Pass it wherever an `icon` prop takes IconInput.
 */
export default function LockIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      className="md-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}
