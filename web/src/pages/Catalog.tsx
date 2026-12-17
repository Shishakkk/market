import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Category, Product, ProductsResponse } from '../types';
import { api } from '../lib/api';
import { formatPrice, plural } from '../lib/format';
import { usePageView } from '../lib/usePageView';
import { Icon } from '../components/Icon';
import { ProductCard } from '../components/ProductCard';
import { ProductGridSkeleton } from '../components/Loader';

const sortOptions = [
  { id: 'popular', label: 'Сначала популярные' },
  { id: 'price-asc', label: 'Сначала дешевле' },
  { id: 'price-desc', label: 'Сначала дороже' },
  { id: 'rating', label: 'По рейтингу' },
  { id: 'new', label: 'Сначала новинки' }
];

const pricePresets = [
  { id: 'all', label: 'Любая цена', min: '', max: '' },
  { id: 'low', label: 'до 10 000 ₽', min: '', max: '10000' },
  { id: 'mid', label: '10 000 — 40 000 ₽', min: '10000', max: '40000' },
  { id: 'high', label: '40 000 — 100 000 ₽', min: '40000', max: '100000' },
  { id: 'top', label: 'от 100 000 ₽', min: '100000', max: '' }
];

export function Catalog() {
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [data, setData] = useState<ProductsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchInput, setSearchInput] = useState(params.get('search') ?? '');
  const [minInput, setMinInput] = useState(params.get('minPrice') ?? '');
  const [maxInput, setMaxInput] = useState(params.get('maxPrice') ?? '');

  const selectedCategories = (params.get('category') ?? '').split(',').filter(Boolean);
  const selectedBrands = (params.get('brand') ?? '').split(',').filter(Boolean);
  const search = params.get('search') ?? '';
  const sort = params.get('sort') ?? 'popular';
  const page = Number(params.get('page') ?? 1);
  const minPrice = params.get('minPrice') ?? '';
  const maxPrice = params.get('maxPrice') ?? '';

  usePageView('catalog', { search, category: selectedCategories.join(',') });

  useEffect(() => {
    api
      .categories()
      .then((result) => setCategories(result.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .products({
        search,
        category: selectedCategories.join(','),
        brand: selectedBrands.join(','),
        minPrice,
        maxPrice,
        sort,
        page,
        limit: 12
      })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setError('Не удалось загрузить каталог. Попробуйте обновить страницу.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, params.toString()]);

  useEffect(() => {
    setSearchInput(search);
    setMinInput(minPrice);
    setMaxInput(maxPrice);
  }, [search, minPrice, maxPrice]);

  function updateParams(patch: Record<string, string | null>, track = false) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
    if (track) {
      api.track('catalog.filter', {
        search: next.get('search') ?? '',
        category: next.get('category') ?? '',
        brand: next.get('brand') ?? ''
      });
    }
  }

  function toggleMulti(key: 'category' | 'brand', value: string) {
    const current = key === 'category' ? selectedCategories : selectedBrands;
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    updateParams({ [key]: next.join(',') || null }, true);
  }

  function applySearch(event: FormEvent) {
    event.preventDefault();
    updateParams({ search: searchInput.trim() || null });
    if (searchInput.trim()) api.track('search', { query: searchInput.trim() });
    setFiltersOpen(false);
  }

  function applyPrice(event: FormEvent) {
    event.preventDefault();
    updateParams({
      minPrice: minInput.trim() || null,
      maxPrice: maxInput.trim() || null
    });
  }

  function reset() {
    setParams(new URLSearchParams(), { replace: true });
    setSearchInput('');
    setMinInput('');
    setMaxInput('');
  }

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (search) {
      chips.push({
        key: 'search',
        label: `«${search}»`,
        onRemove: () => updateParams({ search: null })
      });
    }
    selectedCategories.forEach((id) => {
      const category = categories.find((item) => item.id === id);
      chips.push({
        key: `category-${id}`,
        label: category?.name ?? id,
        onRemove: () => toggleMulti('category', id)
      });
    });
    selectedBrands.forEach((brand) => {
      chips.push({
        key: `brand-${brand}`,
        label: brand,
        onRemove: () => toggleMulti('brand', brand)
      });
    });
    if (minPrice || maxPrice) {
      chips.push({
        key: 'price',
        label: `${minPrice ? `от ${formatPrice(Number(minPrice))}` : ''} ${
          maxPrice ? `до ${formatPrice(Number(maxPrice))}` : ''
        }`.trim(),
        onRemove: () => updateParams({ minPrice: null, maxPrice: null })
      });
    }
    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, selectedCategories.join(','), selectedBrands.join(','), minPrice, maxPrice, categories]);

  const activePricePreset = pricePresets.find(
    (preset) => preset.min === minPrice && preset.max === maxPrice
  );
  const total = data?.total ?? 0;
  const brands = data?.facets.brands ?? [];
  const activeFilterCount =
    selectedCategories.length +
    selectedBrands.length +
    (minPrice || maxPrice ? 1 : 0) +
    (search ? 1 : 0);

  return (
    <main className="catalog-page">
      <div className="shell">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link to="/">Главная</Link>
          <Icon name="chevron-right" size={14} />
          <span>Каталог</span>
        </nav>

        <div className="catalog-hero">
          <div>
            <span className="eyebrow">16 товаров, отобранных вручную</span>
            <h1>Каталог</h1>
            <p>Техника для работы, дома и всего, что между ними. Без случайных позиций.</p>
          </div>
          <div className="catalog-hero__aside">
            <form className="catalog-search" onSubmit={applySearch} role="search">
              <Icon name="search" size={19} />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Например, «наушники»"
                aria-label="Поиск по каталогу"
              />
              <button type="submit" aria-label="Искать">
                <Icon name="arrow-right" size={17} />
              </button>
            </form>
            <span className="catalog-hero__hint">
              <Icon name="check" size={15} /> Все товары в наличии на складе
            </span>
          </div>
        </div>

        <div className="catalog-layout">
          <aside className={`filters ${filtersOpen ? 'is-open' : ''}`} aria-label="Фильтры каталога">
            <div className="filters__mobile-head">
              <h2>Фильтры</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setFiltersOpen(false)}
                aria-label="Закрыть фильтры"
              >
                <Icon name="close" size={21} />
              </button>
            </div>

            <div className="filter-block">
              <h3>Поиск</h3>
              <form className="filter-search" onSubmit={applySearch}>
                <input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Название или бренд"
                  aria-label="Поиск в фильтрах"
                />
                <button type="submit" aria-label="Применить поиск">
                  <Icon name="search" size={17} />
                </button>
              </form>
            </div>

            <div className="filter-block">
              <h3>Категория</h3>
              <div className="check-list">
                {categories.map((category) => (
                  <label key={category.id} className="check">
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(category.id)}
                      onChange={() => toggleMulti('category', category.id)}
                    />
                    <span className="check__box">
                      <Icon name="check" size={12} />
                    </span>
                    <span>{category.name}</span>
                    <span className="check__count">{category.count}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="filter-block">
              <h3>Цена</h3>
              <div className="check-list">
                {pricePresets.map((preset) => {
                  const active = activePricePreset?.id === preset.id;
                  return (
                    <label key={preset.id} className="check check--radio">
                      <input
                        type="radio"
                        name="price"
                        checked={active}
                        onChange={() =>
                          updateParams({ minPrice: preset.min || null, maxPrice: preset.max || null }, true)
                        }
                      />
                      <span className="check__dot" />
                      <span>{preset.label}</span>
                    </label>
                  );
                })}
              </div>
              <form className="price-range" onSubmit={applyPrice}>
                <input
                  type="number"
                  min="0"
                  value={minInput}
                  onChange={(event) => setMinInput(event.target.value)}
                  placeholder="от"
                  aria-label="Цена от"
                />
                <span>—</span>
                <input
                  type="number"
                  min="0"
                  value={maxInput}
                  onChange={(event) => setMaxInput(event.target.value)}
                  placeholder="до"
                  aria-label="Цена до"
                />
                <button type="submit" aria-label="Применить цену">
                  <Icon name="arrow-right" size={16} />
                </button>
              </form>
            </div>

            {brands.length > 0 && (
              <div className="filter-block">
                <h3>Бренд</h3>
                <div className="check-list">
                  {brands.map((brand) => (
                    <label key={brand} className="check">
                      <input
                        type="checkbox"
                        checked={selectedBrands.includes(brand)}
                        onChange={() => toggleMulti('brand', brand)}
                      />
                      <span className="check__box">
                        <Icon name="check" size={12} />
                      </span>
                      <span>{brand}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <button type="button" className="filters__reset" onClick={reset}>
              <Icon name="rotate" size={16} /> Сбросить фильтры
            </button>
            <div className="filters__support">
              <Icon name="headphones" size={22} />
              <span>
                Помочь с выбором?
                <a href="tel:+78005553535">+7 800 555-35-35</a>
              </span>
            </div>
          </aside>

          {filtersOpen && (
            <button
              type="button"
              className="filters__backdrop"
              onClick={() => setFiltersOpen(false)}
              aria-label="Закрыть фильтры"
            />
          )}

          <section className="catalog-main" aria-label="Товары">
            <div className="catalog-toolbar">
              <div className="catalog-toolbar__left">
                <button
                  type="button"
                  className="btn btn--filter"
                  onClick={() => setFiltersOpen(true)}
                >
                  <Icon name="filter" size={17} /> Фильтры
                  {activeFilterCount > 0 && <span className="pill">{activeFilterCount}</span>}
                </button>
                <span className="catalog-toolbar__count">
                  {loading ? 'Загружаем…' : `${total} ${plural(total, 'товар', 'товара', 'товаров')}`}
                </span>
              </div>
              <label className="select-wrap">
                <span className="sr-only">Сортировка</span>
                <select
                  value={sort}
                  onChange={(event) => updateParams({ sort: event.target.value })}
                >
                  {sortOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <Icon name="chevron-down" size={16} />
              </label>
            </div>

            {activeChips.length > 0 && (
              <div className="active-filters">
                {activeChips.map((chip) => (
                  <button key={chip.key} type="button" className="chip" onClick={chip.onRemove}>
                    {chip.label} <Icon name="close" size={13} />
                  </button>
                ))}
                <button type="button" className="chip chip--clear" onClick={reset}>
                  Очистить всё
                </button>
              </div>
            )}

            {loading ? (
              <ProductGridSkeleton count={9} />
            ) : error ? (
              <div className="empty-state">
                <span className="empty-icon">
                  <Icon name="rotate" size={30} />
                </span>
                <h2>Что-то пошло не так</h2>
                <p>{error}</p>
                <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
                  Обновить
                </button>
              </div>
            ) : data && data.items.length > 0 ? (
              <>
                <div className="product-grid product-grid--catalog">
                  {data.items.map((product: Product, index) => (
                    <ProductCard key={product.id} product={product} index={index} />
                  ))}
                </div>

                {data.pages > 1 && (
                  <nav className="pagination" aria-label="Страницы каталога">
                    <button
                      type="button"
                      className="pagination__arrow"
                      disabled={page <= 1}
                      onClick={() => updateParams({ page: String(page - 1) })}
                      aria-label="Предыдущая страница"
                    >
                      <Icon name="chevron-left" size={18} />
                    </button>
                    {Array.from({ length: data.pages }, (_, index) => index + 1).map((number) => (
                      <button
                        key={number}
                        type="button"
                        className={number === page ? 'is-active' : ''}
                        onClick={() => updateParams({ page: String(number) })}
                        aria-current={number === page ? 'page' : undefined}
                      >
                        {number}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="pagination__arrow"
                      disabled={page >= data.pages}
                      onClick={() => updateParams({ page: String(page + 1) })}
                      aria-label="Следующая страница"
                    >
                      <Icon name="chevron-right" size={18} />
                    </button>
                  </nav>
                )}
              </>
            ) : (
              <div className="empty-state">
                <span className="empty-icon">
                  <Icon name="search" size={30} />
                </span>
                <h2>Ничего не нашлось</h2>
                <p>Попробуйте убрать часть фильтров или сформулировать запрос иначе.</p>
                <button type="button" className="btn btn--primary" onClick={reset}>
                  Сбросить фильтры
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
