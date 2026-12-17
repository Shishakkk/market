import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { PageLoader } from './Loader';
import type { Role } from '../types';

export function ProtectedRoute({
  children,
  roles
}: {
  children: ReactNode;
  roles?: Role[];
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="Проверяем доступ" />;
  if (!user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <main className="shell section">
        <div className="forbidden">
          <span className="forbidden__code">403</span>
          <h1>Доступ ограничен</h1>
          <p>
            Для этого раздела нужна другая роль. Ваша текущая роль —{' '}
            <strong>{user.role === 'customer' ? 'покупатель' : user.role === 'manager' ? 'менеджер' : 'администратор'}</strong>.
          </p>
          <Link to="/" className="btn btn--primary">
            Вернуться на главную
          </Link>
        </div>
      </main>
    );
  }
  return <>{children}</>;
}
