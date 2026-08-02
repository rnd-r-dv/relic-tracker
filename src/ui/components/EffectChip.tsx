import type { EffectDef } from '../../domain/types';
import './EffectChip.css';

export function EffectChip({
  def, stacks, onClick,
}: { def: EffectDef; stacks: number; onClick?: () => void }) {
  const className = `chip chip--${def.kind}`;
  const text = `${def.name} ×${stacks}`;

  if (!onClick) {
    return <span className={className} title={def.perStackText}>{text}</span>;
  }
  return (
    <button type="button" className={className} title={def.perStackText} onClick={onClick}>
      {text}
    </button>
  );
}
