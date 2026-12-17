import { Icon } from './Icon';

export function AuthAside({ mode }: { mode: 'login' | 'register' }) {
  return (
    <aside className="auth-aside">
      <div className="auth-aside__glow" />
      <div className="auth-aside__top">
        <span className="auth-aside__label">КТ / CLUB</span>
        <span className="auth-aside__rating">
          <Icon name="star" size={14} filled /> 4,9
        </span>
      </div>
      <div className="auth-aside__content">
        <h2>
          {mode === 'login' ? (
            <>
              С возвращением
              <br />в <span>клуб.</span>
            </>
          ) : (
            <>
              Техника
              <br />
              начинается <span>здесь.</span>
            </>
          )}
        </h2>
        <p>
          {mode === 'login'
            ? 'Ваши заказы, адреса и избранное уже на месте. Осталось только войти.'
            : 'Создайте аккаунт, чтобы отслеживать заказы, сохранять гаджеты и получать доступ к закрытым дропам.'}
        </p>
        <ul className="auth-aside__list">
          <li>
            <span>
              <Icon name="package" size={18} />
            </span>
            Отслеживание заказов в реальном времени
          </li>
          <li>
            <span>
              <Icon name="heart" size={18} />
            </span>
            Избранное и списки желаний
          </li>
          <li>
            <span>
              <Icon name="sparkles" size={18} />
            </span>
            Ранний доступ к новинкам и −10% на первый заказ
          </li>
        </ul>
      </div>
      <div className="auth-aside__bottom">
        <div className="auth-aside__avatars">
          <span>АЛ</span>
          <span>ДО</span>
          <span>СВ</span>
          <span>+</span>
        </div>
        <span>120 000+ покупателей уже с нами</span>
      </div>
      <div className="auth-aside__sticker" aria-hidden="true">
        <Icon name="stolby" size={30} filled />
        <span>КТ</span>
      </div>
    </aside>
  );
}
