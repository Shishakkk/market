import { Icon } from './Icon';

export function QuantityControl({
  value,
  onChange,
  max = 10,
  min = 1,
  compact = false,
  disabled = false
}: {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  min?: number;
  compact?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className={`qty ${compact ? 'qty--compact' : ''} ${disabled ? 'is-disabled' : ''}`}>
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={disabled || value <= min}
        aria-label="Уменьшить количество"
      >
        <Icon name="minus" size={compact ? 14 : 16} />
      </button>
      <span aria-live="polite">{value}</span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= max}
        aria-label="Увеличить количество"
      >
        <Icon name="plus" size={compact ? 14 : 16} />
      </button>
    </div>
  );
}
