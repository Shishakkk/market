import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { usePageView } from '../lib/usePageView';
import { useToast } from '../lib/toast';
import { AuthAside } from '../components/AuthAside';
import { Icon } from '../components/Icon';

const demoAccounts = [
  {
    role: 'Администратор',
    email: 'admin@krastech.ru',
    password: 'Admin123!',
    note: 'Полный доступ'
  },
  {
    role: 'Менеджер',
    email: 'manager@krastech.ru',
    password: 'Manager123!',
    note: 'Заказы и журнал'
  },
  {
    role: 'Покупатель',
    email: 'anna@example.com',
    password: 'User123!',
    note: 'Витрина'
  },
  {
    role: 'Покупатель из Красноярска',
    email: 'ekaterina@example.com',
    password: 'User123!',
    note: 'Доставка по Красноярску'
  }
];

export function Login() {
  const { user, loading: authLoading, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quickRole, setQuickRole] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState(false);
  usePageView('login');

  const rawNext = params.get('next') || '/account';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/account';

  if (!authLoading && user) return <Navigate to={next} replace />;

  function validate() {
    const fields: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fields.email = 'Проверьте email';
    if (!password) fields.password = 'Введите пароль';
    setFieldErrors(fields);
    setTouched(true);
    return Object.keys(fields).length === 0;
  }

  async function doLogin(emailValue: string, passwordValue: string) {
    const current = await login(emailValue, passwordValue);
    toast.success(`С возвращением, ${current.name.split(' ')[0]}!`);
    navigate(next, { replace: true });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await doLogin(email.trim(), password);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fields) setFieldErrors(err.fields);
      } else {
        setError('Не удалось войти. Попробуйте ещё раз');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function quickLogin(account: (typeof demoAccounts)[number]) {
    if (quickRole) return;
    setQuickRole(account.role);
    setError('');
    setEmail(account.email);
    setPassword(account.password);
    try {
      await doLogin(account.email, account.password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось войти');
    } finally {
      setQuickRole('');
    }
  }

  return (
    <main className="auth-page">
      <div className="shell auth-shell">
        <section className="auth-card">
          <div className="auth-card__head">
            <span className="eyebrow">Вход в аккаунт</span>
            <h1>С возвращением.</h1>
            <p>
              Нет аккаунта? <Link to="/register">Создать за пару минут</Link>
            </p>
          </div>

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className={`field ${touched && fieldErrors.email ? 'has-error' : ''}`}>
              <span>Email</span>
              <div className="field__with-icon">
                <Icon name="mail" size={18} />
                <input
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setFieldErrors((current) => ({ ...current, email: '' }));
                  }}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
              {touched && fieldErrors.email && <em>{fieldErrors.email}</em>}
            </label>

            <label className={`field ${touched && fieldErrors.password ? 'has-error' : ''}`}>
              <span>Пароль</span>
              <div className="field__with-icon">
                <Icon name="lock" size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setFieldErrors((current) => ({ ...current, password: '' }));
                  }}
                  placeholder="Минимум 8 символов"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="field__eye"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  <Icon name={showPassword ? 'eye-off' : 'eye'} size={18} />
                </button>
              </div>
              {touched && fieldErrors.password && <em>{fieldErrors.password}</em>}
            </label>

            <div className="auth-form__meta">
              <label className="check check--sm">
                <input type="checkbox" defaultChecked />
                <span className="check__box">
                  <Icon name="check" size={11} />
                </span>
                <span>Запомнить меня</span>
              </label>
              <button
                type="button"
                className="auth-form__link"
                onClick={() => toast.info('В демо восстановление пароля недоступно')}
              >
                Забыли пароль?
              </button>
            </div>

            {error && (
              <div className="form-alert" role="alert">
                <Icon name="shield" size={18} /> {error}
              </div>
            )}

            <button type="submit" className="btn btn--primary btn--wide btn--lg" disabled={submitting}>
              {submitting ? 'Входим…' : 'Войти'}
              {!submitting && <Icon name="arrow-right" size={18} />}
            </button>
          </form>

          <div className="demo-login">
            <div className="demo-login__head">
              <span>Демо-доступы</span>
              <span className="demo-login__line" />
              <span>один клик</span>
            </div>
            <div className="demo-login__list">
              {demoAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  className="demo-account"
                  onClick={() => quickLogin(account)}
                  disabled={Boolean(quickRole)}
                >
                  <span className="demo-account__avatar">
                    {account.role === 'Администратор' ? 'А' : account.role === 'Менеджер' ? 'М' : 'П'}
                  </span>
                  <span className="demo-account__body">
                    <strong>{account.role}</strong>
                    <small>{account.email}</small>
                  </span>
                  <span className="demo-account__note">
                    {quickRole === account.role ? '…' : account.note}
                  </span>
                  <Icon name="arrow-up-right" size={16} />
                </button>
              ))}
            </div>
            <p className="demo-login__hint">
              Пароли: <code>Admin123!</code> · <code>Manager123!</code> · <code>User123!</code>
            </p>
          </div>
        </section>

        <AuthAside mode="login" />
      </div>
    </main>
  );
}
