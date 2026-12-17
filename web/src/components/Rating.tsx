import { Icon } from './Icon';

export function Rating({
  value,
  reviews,
  compact = false
}: {
  value: number;
  reviews?: number;
  compact?: boolean;
}) {
  const rounded = Math.round(value);
  return (
    <span className={`rating ${compact ? 'rating--compact' : ''}`} aria-label={`Рейтинг ${value} из 5`}>
      <span className="rating__stars" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => (
          <Icon key={index} name="star" size={compact ? 13 : 15} filled={index < rounded} />
        ))}
      </span>
      <span className="rating__value">{value.toFixed(1)}</span>
      {reviews !== undefined && <span className="rating__reviews">{reviews}</span>}
    </span>
  );
}
