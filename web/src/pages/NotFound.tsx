import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';

export function NotFound() {
  return (
    <main className="shell section not-found">
      <div className="not-found__art" aria-hidden="true">
        <span>4</span>
        <span className="not-found__bolt">
          <Icon name="bolt" size={70} filled />
        </span>
        <span>4</span>
      </div>
      <span className="eyebrow">Страница потерялась</span>
      <h1>Такого адреса нет</h1>
      <p>Возможно, ссылка устарела или в ней опечатка. Зато в каталоге всё на месте.</p>
      <div className="not-found__actions">
        <Link to="/" className="btn btn--primary">
          На главную
        </Link>
        <Link to="/catalog" className="btn btn--outline">
          В каталог <Icon name="arrow-right" size={17} />
        </Link>
      </div>
    </main>
  );
}
