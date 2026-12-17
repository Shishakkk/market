import { Link } from 'react-router-dom';
import { Icon } from './Icon';

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className={`logo ${light ? 'logo--light' : ''}`} aria-label="Красноярск Техника — на главную">
      <span className="logo__mark">
        <Icon name="stolby" size={20} filled />
      </span>
      <span className="logo__word">
        <span className="logo__word-top">Красноярск</span>
        <span className="logo__word-main">
          Техника<span className="logo__dot">.</span>
        </span>
      </span>
    </Link>
  );
}
