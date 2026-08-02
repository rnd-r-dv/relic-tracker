export function Vine({ corner }: { corner: 'tl' | 'br' }) {
  return (
    <svg className={`vine vine--${corner}`} width="86" height="86" viewBox="0 0 86 86" aria-hidden="true">
      <path d="M2 40 C6 20 20 6 40 2" fill="none" stroke="var(--gold)" strokeWidth="1.4" opacity=".85" />
      <path d="M4 30 C14 26 22 16 26 6" fill="none" stroke="var(--edge-bright)" strokeWidth="1" opacity=".7" />
      <ellipse cx="14" cy="19" rx="6" ry="3.2" transform="rotate(-42 14 19)" fill="var(--leaf)" opacity=".7" />
      <ellipse cx="26" cy="10" rx="5.4" ry="2.9" transform="rotate(-28 26 10)" fill="#84ab55" opacity=".6" />
      <ellipse cx="9" cy="31" rx="5" ry="2.7" transform="rotate(-58 9 31)" fill="var(--leaf-deep)" opacity=".65" />
      <circle cx="34" cy="4" r="1.8" fill="var(--gold)" opacity=".8" />
    </svg>
  );
}
