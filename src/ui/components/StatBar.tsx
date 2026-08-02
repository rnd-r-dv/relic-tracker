export function StatBar({
  kind, value, max, label,
}: { kind: 'hp' | 'charge'; value: number; max: number; label: string }) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const low = kind === 'hp' && ratio < 0.4;
  const classes = ['bar', kind === 'charge' ? 'bar--charge' : '', low ? 'bar--low' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={classes}
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <span className="bar__fill" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}
