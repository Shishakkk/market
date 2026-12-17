import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo';
import { Icon } from './Icon';
import { useToast } from '../lib/toast';

const columns = [
  {
    title: 'Магазин',
    links: [
      { label: 'Каталог', to: '/catalog' },
      { label: 'Новинки', to: '/catalog?sort=new' },
      { label: 'Хиты продаж', to: '/catalog?sort=popular' },
      { label: 'Доставка и оплата', to: '/#delivery' }
    ]
  },
  {
    title: 'Помощь',
    links: [
      { label: 'Мои заказы', to: '/orders' },
      { label: 'Личный кабинет', to: '/account' },
      { label: 'Возврат', to: '/#delivery' },
      { label: 'Гарантия', to: '/#delivery' }
    ]
  },
  {
    title: 'Компания',
    links: [
      { label: 'О компании', to: '/#about' },
      { label: 'Блог', to: '/#about' },
      { label: 'Вакансии', to: '/#about' },
      { label: 'Контакты', to: '/#contacts' }
    ]
  }
];

export function Footer() {
  const [email, setEmail] = useState('');
  const toast = useToast();

  function subscribe(event: FormEvent) {
    event.preventDefault();
    if (!email.includes('@')) {
      toast.error('Проверьте адрес электронной почты');
      return;
    }
    setEmail('');
    toast.success('Готово! Будем присылать только важное');
  }

  return (
    <footer className="footer" id="contacts">
      <div className="shell">
        <div className="footer__top">
          <div className="footer__brand">
            <Logo light />
            <p>
              Техника, которая держит темп. Собираем гаджеты, которым доверяем сами, и доставляем
              так, как хотели бы для себя.
            </p>
            <div className="footer__socials">
              <a href="tel:+78005553535" aria-label="Позвонить">
                <Icon name="phone" size={18} />
              </a>
              <a href="mailto:hello@krastech.ru" aria-label="Написать">
                <Icon name="mail" size={18} />
              </a>
              <a href="#contacts" aria-label="Мы в мессенджерах">
                <Icon name="pin" size={18} />
              </a>
            </div>
          </div>

          <div className="footer__columns">
            {columns.map((column) => (
              <div key={column.title} className="footer__column">
                <h3>{column.title}</h3>
                {column.links.map((link) =>
                  link.to.startsWith('/#') ? (
                    <a key={link.label} href={link.to}>
                      {link.label}
                    </a>
                  ) : (
                    <Link key={link.label} to={link.to}>
                      {link.label}
                    </Link>
                  )
                )}
              </div>
            ))}
          </div>

          <div className="footer__subscribe">
            <span className="eyebrow eyebrow--light">Письма по делу</span>
            <h3>Новинки и скидки без спама</h3>
            <p>Один дайджест в неделю. Отписаться можно в один клик.</p>
            <form onSubmit={subscribe} className="subscribe">
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                aria-label="Email для подписки"
              />
              <button type="submit" aria-label="Подписаться">
                <Icon name="arrow-right" size={18} />
              </button>
            </form>
          </div>
        </div>

        <div className="footer__word" aria-hidden="true">
          КТ<span>.</span>
        </div>

        <div className="footer__bottom">
          <span>© 2026 Красноярск Техника. Все права защищены.</span>
          <span className="footer__pay">
            <span>МИР</span>
            <span>VISA</span>
            <span>Mastercard</span>
            <span>СБП</span>
          </span>
          <span>
            <a href="#contacts">Политика конфиденциальности</a>
          </span>
        </div>
      </div>
    </footer>
  );
}
