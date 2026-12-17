export function ProductCardSkeleton() {
  return (
    <div className="product-card product-card--skeleton" aria-hidden="true">
      <div className="skeleton skeleton--image" />
      <div className="skeleton skeleton--line skeleton--short" />
      <div className="skeleton skeleton--line" />
      <div className="skeleton skeleton--line skeleton--price" />
    </div>
  );
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="product-grid" aria-label="Загрузка товаров">
      {Array.from({ length: count }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}

export function PageLoader({ label = 'Загружаем страницу' }: { label?: string }) {
  return (
    <div className="page-loader" role="status">
      <span className="page-loader__spinner" />
      <span>{label}</span>
    </div>
  );
}

export function InlineLoader({ label = 'Загрузка' }: { label?: string }) {
  return (
    <span className="inline-loader" role="status">
      <span className="inline-loader__dot" />
      <span className="inline-loader__dot" />
      <span className="inline-loader__dot" />
      <span className="sr-only">{label}</span>
    </span>
  );
}
