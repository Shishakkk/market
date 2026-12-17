import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { adminUrl, api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCart } from '../lib/cart';
import { initials, roleLabels } from '../lib/format';
import { useToast } from '../lib/toast';
import { Icon } from './Icon';
import { Logo } from './Logo';

const navItems = [
  { to: '/catalog', label: 'Каталог', end: true },
  { to: '/catalog?sort=new', label: 'Новинки' },
  { to: '/catalog?sort=popular', label: 'Хиты' },
  { to: '/#about', label: 'О магазине' }
];

export function Header() {
  const { user, loading, logout } = useAuth();
  const cart = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/catalog?search=${encodeURIComponent(query)}` : '/catalog');
    if (query) api.track('search', { query });
  }

  async function handleLogout() {
    await logout();
    setProfileOpen(false);
    toast.info('Вы вышли из аккаунта');
    navigate('/');
  }

  return (
    <>
      <div className="announcement">
        <div className="shell announcement__inner">
          <span className="announcement__pulse" />
          <span>
            Бесплатная доставка от 5 000 ₽ <span className="announcement__sep">·</span> 30 дней на
            возврат
          </span>
          <Link to="/catalog?sort=new" className="announcement__link">
            Смотреть новинки <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      </div>

      <header className={`header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="shell header__inner">
          <button
            type="button"
            className="icon-btn header__burger"
            onClick={() => setMobileOpen(true)}
            aria-label="Открыть меню"
          >
            <Icon name="menu" size={22} />
          </button>

          <Logo />

          <nav className="header__nav" aria-label="Основная навигация">
            {navItems.map((item) =>
              item.to.startsWith('/#') ? (
                <a key={item.label} href={item.to} className="header__link">
                  {item.label}
                </a>
              ) : (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `header__link ${isActive ? 'is-active' : ''}`}
                >
                  {item.label}
                </NavLink>
              )
            )}
          </nav>

          <form className="header__search" onSubmit={submitSearch} role="search">
            <Icon name="search" size={18} />
            <input
              type="search"
              placeholder="Найти технику"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Поиск по каталогу"
            />
            <button type="submit" aria-label="Найти">
              <Icon name="arrow-right" size={16} />
            </button>
          </form>

          <div className="header__actions">
            {loading ? (
              <span className="header__avatar header__avatar--ghost" />
            ) : user ? (
              <div className="header__profile" ref={profileRef}>
                <button
                  type="button"
                  className="header__avatar"
                  onClick={() => setProfileOpen((open) => !open)}
                  aria-expanded={profileOpen}
                  aria-haspopup="menu"
                >
                  {initials(user.name)}
                </button>
                {profileOpen && (
                  <div className="profile-menu" role="menu">
                    <div className="profile-menu__head">
                      <span className="profile-menu__name">{user.name}</span>
                      <span className="profile-menu__email">{user.email}</span>
                      <span className={`role-badge role-badge--${user.role}`}>
                        {roleLabels[user.role]}
                      </span>
                    </div>
                    <Link to="/account" role="menuitem" onClick={() => setProfileOpen(false)}>
                      <Icon name="user" size={18} /> Личный кабинет
                    </Link>
                    <Link to="/orders" role="menuitem" onClick={() => setProfileOpen(false)}>
                      <Icon name="receipt" size={18} /> Мои заказы
                    </Link>
                    {(user.role === 'admin' || user.role === 'manager') && (
                      <a href={adminUrl()} role="menuitem">
                        <Icon name="settings" size={18} /> Админ-панель
                        <span className="profile-menu__hint">Angular</span>
                      </a>
                    )}
                    <button type="button" role="menuitem" onClick={handleLogout}>
                      <Icon name="logout" size={18} /> Выйти
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link to="/login" className="header__login">
                Войти
              </Link>
            )}

            <button
              type="button"
              className="cart-button"
              onClick={cart.openCart}
              aria-label={`Корзина, товаров: ${cart.count}`}
            >
              <Icon name="cart" size={21} />
              <span className={`cart-button__label ${cart.count > 0 ? 'has-items' : ''}`}>
                {cart.count > 0 ? cart.count : 'Корзина'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <div className="mobile-menu" role="dialog" aria-modal="true" aria-label="Меню">
          <div className="mobile-menu__top">
            <Logo />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setMobileOpen(false)}
              aria-label="Закрыть меню"
            >
              <Icon name="close" size={24} />
            </button>
          </div>
          <form className="mobile-menu__search" onSubmit={submitSearch} role="search">
            <Icon name="search" size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Найти технику"
              aria-label="Поиск"
            />
            <button type="submit" aria-label="Найти">
              <Icon name="arrow-right" size={18} />
            </button>
          </form>
          <nav className="mobile-menu__nav" aria-label="Мобильная навигация">
            {navItems.map((item) =>
              item.to.startsWith('/#') ? (
                <a key={item.label} href={item.to} onClick={() => setMobileOpen(false)}>
                  {item.label} <Icon name="arrow-up-right" size={18} />
                </a>
              ) : (
                <Link key={item.label} to={item.to} onClick={() => setMobileOpen(false)}>
                  {item.label} <Icon name="arrow-right" size={18} />
                </Link>
              )
            )}
          </nav>
          <div className="mobile-menu__footer">
            {user ? (
              <>
                <Link to="/account" className="btn btn--outline">
                  Личный кабинет
                </Link>
                <button type="button" className="btn btn--ghost" onClick={handleLogout}>
                  Выйти
                </button>
              </>
            ) : (
              <Link to="/login" className="btn btn--primary btn--wide">
                Войти в аккаунт
              </Link>
            )}
          </div>
        </div>
      )}
    </>
  );
}
