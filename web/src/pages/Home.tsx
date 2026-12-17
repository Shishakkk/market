import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { Category, Product } from '../types';
import { api } from '../lib/api';
import { formatPrice, plural } from '../lib/format';
import { usePageView } from '../lib/usePageView';
import { Icon, type IconName } from '../components/Icon';
import { ProductCard } from '../components/ProductCard';
import { ProductGridSkeleton } from '../components/Loader';

const categoryIcons: Record<string, IconName> = {
  smartphones: 'phone',
  laptops: 'laptop',
  audio: 'audio',
  wearables: 'watch',
  tablets: 'tablet',
  gaming: 'gamepad',
  accessories: 'keyboard',
  monitors: 'monitor'
};

const benefits = [
  {
    icon: 'truck' as IconName,
    title: 'Доставим за 1 день',
    text: 'Курьером и в пункты выдачи — в Красноярске, Москве, Санкт-Петербурге, Казани и Новосибирске.'
  },
  {
    icon: 'shield' as IconName,
    title: 'Гарантия 2 года',
    text: 'Официальная гарантия производителя и собственный сервисный центр.'
  },
  {
    icon: 'rotate' as IconName,
    title: '30 дней на возврат',
    text: 'Передумали? Вернём деньги без вопросов, если товар сохранил вид.'
  },
  {
    icon: 'headphones' as IconName,
    title: 'Живая поддержка',
    text: 'Поможем выбрать и настроить. Отвечаем в чате с 9:00 до 23:00.'
  }
];

export function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  usePageView('home');

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.products({ limit: 48, sort: 'popular' }), api.categories()])
      .then(([productData, categoryData]) => {
        if (cancelled) return;
        setProducts(productData.items);
        setCategories(categoryData.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tabs = useMemo(
    () => [
      { id: 'all', label: 'Все хиты' },
      ...categories.slice(0, 5).map((category) => ({ id: category.id, label: category.name }))
    ],
    [categories]
  );

  const visibleProducts = useMemo(() => {
    const filtered =
      activeTab === 'all' ? products : products.filter((item) => item.category === activeTab);
    return filtered.slice(0, 8);
  }, [products, activeTab]);

  const hits = products.filter((item) => item.isHit);
  const newProducts = products.filter((item) => item.isNew);

  return (
    <main>
      <section className="hero">
        <div className="shell hero__grid">
          <div className="hero__copy">
            <span className="eyebrow">
              <span className="eyebrow__dot" /> Новая коллекция 2026
            </span>
            <h1 className="hero__title">
              Техника,
              <br />
              которая держит
              <br />
              <span className="hero__accent">
                темп<span className="hero__accent-dot">.</span>
              </span>
            </h1>
            <p className="hero__lead">
              Смартфоны, ноутбуки и аудио, отобранные вручную. Без переплаты за бренд и лишних
              характеристик — только то, что действительно работает.
            </p>
            <div className="hero__actions">
              <Link to="/catalog" className="btn btn--primary btn--lg">
                Смотреть каталог <Icon name="arrow-right" size={19} />
              </Link>
              <a href="#bestsellers" className="btn btn--outline btn--lg">
                Хиты недели
              </a>
            </div>
            <dl className="hero__stats">
              <div>
                <dt>4,9</dt>
                <dd>
                  <Icon name="star" size={14} filled /> 2 400+ отзывов
                </dd>
              </div>
              <div>
                <dt>120k</dt>
                <dd>довольных покупателей</dd>
              </div>
              <div>
                <dt>24 ч</dt>
                <dd>средняя доставка</dd>
              </div>
            </dl>
          </div>

          <div className="hero__visual">
            <div className="hero__backdrop">
              <span className="hero__circle hero__circle--one" />
              <span className="hero__circle hero__circle--two" />
              <img
                src="/media/products/sony-wh1000xm6.png"
                alt="Беспроводные наушники Sony WH-1000XM6"
                fetchPriority="high"
              />
              <span className="hero__vertical">КТ / AUDIO / 01</span>
            </div>

            <Link to="/product/sony-wh1000xm6" className="float-card float-card--product">
              <span className="float-card__thumb">
                <img src="/media/products/sony-wh1000xm6.png" alt="" />
              </span>
              <span>
                <span className="float-card__label">Хит недели</span>
                <strong>Sony WH-1000XM6</strong>
                <span className="float-card__price">{formatPrice(33410)}</span>
              </span>
              <span className="float-card__arrow">
                <Icon name="arrow-up-right" size={16} />
              </span>
            </Link>

            <div className="float-card float-card--delivery">
              <span className="float-card__icon">
                <Icon name="truck" size={20} />
              </span>
              <span>
                <strong>Доставим сегодня</strong>
                <span className="float-card__label">по Красноярску до 23:00</span>
              </span>
            </div>

            <span className="hero__sticker" aria-hidden="true">
              −29%
              <small>на AirPods</small>
            </span>
          </div>
        </div>

        <div className="shell hero__ticker" aria-label="Популярные бренды">
          <span>Apple</span>
          <span className="hero__ticker-dot">✦</span>
          <span>Samsung</span>
          <span className="hero__ticker-dot">✦</span>
          <span>Sony</span>
          <span className="hero__ticker-dot">✦</span>
          <span>ASUS</span>
          <span className="hero__ticker-dot">✦</span>
          <span>Garmin</span>
          <span className="hero__ticker-dot">✦</span>
          <span>Logitech</span>
          <span className="hero__ticker-dot">✦</span>
          <span>Dell</span>
        </div>
      </section>

      <section className="section section--categories" aria-labelledby="categories-title">
        <div className="shell">
          <div className="section-head">
            <div>
              <span className="eyebrow">Выбирайте по интересам</span>
              <h2 id="categories-title">Что ищем сегодня?</h2>
            </div>
            <Link to="/catalog" className="link-arrow">
              Весь каталог <Icon name="arrow-right" size={17} />
            </Link>
          </div>

          <div className="category-grid">
            {categories.map((category, index) => (
              <Link
                key={category.id}
                to={`/catalog?category=${category.id}`}
                className="category-card"
                style={{ '--i': index } as CSSProperties}
              >
                <span className="category-card__icon">
                  <Icon name={categoryIcons[category.id] ?? 'grid'} size={26} />
                </span>
                <span className="category-card__name">{category.name}</span>
                <span className="category-card__count">
                  {category.count} {plural(category.count, 'товар', 'товара', 'товаров')}
                </span>
                <span className="category-card__arrow">
                  <Icon name="arrow-up-right" size={17} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" id="bestsellers" aria-labelledby="bestsellers-title">
        <div className="shell">
          <div className="section-head section-head--products">
            <div>
              <span className="eyebrow">Проверено покупателями</span>
              <h2 id="bestsellers-title">Хиты месяца</h2>
            </div>
            <div className="filter-tabs" role="tablist" aria-label="Категории хитов">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={activeTab === tab.id ? 'is-active' : ''}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <ProductGridSkeleton count={8} />
          ) : (
            <div className="product-grid">
              {visibleProducts.map((product, index) => (
                <ProductCard key={product.id} product={product} index={index} />
              ))}
            </div>
          )}

          <div className="section-foot">
            <Link to="/catalog" className="btn btn--outline">
              Показать все {products.length || 16} товаров <Icon name="arrow-right" size={18} />
            </Link>
          </div>
        </div>
      </section>

      <section className="shell promo" aria-labelledby="promo-title">
        <div className="promo__copy">
          <span className="eyebrow eyebrow--light">
            <span className="eyebrow__dot" /> Соберите свой сетап
          </span>
          <h2 id="promo-title">
            Рабочее место,
            <br />
            которому завидуют
          </h2>
          <p>
            Ноутбук, клавиатура и мышь — скидка 10% на всё вместе. Введите промокод{' '}
            <strong>KT10</strong> при оформлении.
          </p>
          <div className="promo__actions">
            <Link to="/catalog?category=laptops" className="btn btn--acid">
              Собрать сетап <Icon name="arrow-right" size={18} />
            </Link>
            <span className="promo__note">Скидка суммируется с ценами на сайте</span>
          </div>
          <div className="promo__stats">
            <div>
              <strong>−10%</strong>
              <span>промокод KT10</span>
            </div>
            <div>
              <strong>3 года</strong>
              <span>гарантия на сетап</span>
            </div>
          </div>
        </div>
        <div className="promo__visual">
          <span className="promo__grid" />
          <img src="/media/promo.svg" alt="Ноутбук, клавиатура и мышь" loading="eager" />
          <span className="promo__tag">
            <Icon name="sparkles" size={16} /> Собрано в Красноярске
          </span>
        </div>
      </section>

      <section className="section section--new" aria-labelledby="new-title">
        <div className="shell">
          <div className="section-head">
            <div>
              <span className="eyebrow">Только что приехало</span>
              <h2 id="new-title">Новинки склада</h2>
            </div>
            <Link to="/catalog?sort=new" className="link-arrow">
              Все новинки <Icon name="arrow-right" size={17} />
            </Link>
          </div>
          {loading ? (
            <ProductGridSkeleton count={4} />
          ) : (
            <div className="product-grid product-grid--four">
              {(newProducts.length ? newProducts : products.slice(0, 4))
                .slice(0, 4)
                .map((product, index) => (
                  <ProductCard key={product.id} product={product} index={index} />
                ))}
            </div>
          )}
        </div>
      </section>

      <section className="section section--about" id="about" aria-labelledby="about-title">
        <div className="shell">
          <div className="about-grid">
            <div className="about-grid__copy">
              <span className="eyebrow">Почему «Красноярск Техника»</span>
              <h2 id="about-title">
                Не просто магазин.
                <br />
                <span className="muted-serif">Ваш тех-советник.</span>
              </h2>
              <p>
                Мы тестируем каждый гаджет перед тем, как поставить его на полку. Если у товара
                есть слабое место — вы узнаете о нём до покупки, а не после.
              </p>
              <div className="about-grid__sign">
                <span>Команда «Красноярск Техника»</span>
                <span className="about-grid__sign-line" />
                <span>с 2019 года</span>
              </div>
            </div>
            <div className="benefit-grid" id="delivery">
              {benefits.map((benefit, index) => (
                <article key={benefit.title} className="benefit" style={{ '--i': index } as CSSProperties}>
                  <span className="benefit__icon">
                    <Icon name={benefit.icon} size={24} />
                  </span>
                  <h3>{benefit.title}</h3>
                  <p>{benefit.text}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="quote-strip">
            <div className="quote-strip__rating">
              <Icon name="star" size={18} filled />
              <Icon name="star" size={18} filled />
              <Icon name="star" size={18} filled />
              <Icon name="star" size={18} filled />
              <Icon name="star" size={18} filled />
              <span>4,9 из 5</span>
            </div>
            <blockquote>
              «Заказала наушники вечером — привезли на следующий день к подъезду. Упаковка как
              подарок, ещё и чай положили. Теперь вся техника только здесь.»
            </blockquote>
            <div className="quote-strip__author">
              <span className="avatar avatar--sm">АЛ</span>
              <span>
                <strong>Анна Лебедева</strong>
                <span>Красноярск · покупатель с 2025</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="shell cta-banner" aria-labelledby="cta-title">
        <div>
          <span className="eyebrow">Не знаете, что выбрать?</span>
          <h2 id="cta-title">Поможем подобрать за 3 вопроса</h2>
        </div>
        <div className="cta-banner__actions">
          <Link to="/catalog" className="btn btn--primary btn--lg">
            Начать подбор <Icon name="arrow-right" size={19} />
          </Link>
          <span>Бесплатно · без регистрации</span>
        </div>
      </section>

      <section className="shell ticker-line" aria-hidden="true">
        <div>
          <span>НОВИНКИ</span>
          <span>✦</span>
          <span>ГАРАНТИЯ</span>
          <span>✦</span>
          <span>ДОСТАВКА 24Ч</span>
          <span>✦</span>
          <span>ВОЗВРАТ 30 ДНЕЙ</span>
          <span>✦</span>
        </div>
      </section>

      {hits.length > 0 && (
        <div className="sr-only" aria-hidden="true">
          В подборке {hits.length} хитов
        </div>
      )}
    </main>
  );
}
