import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { usePageView } from '../lib/usePageView';
import { useToast } from '../lib/toast';
import { AuthAside } from '../components/AuthAside';
import { Icon } from '../components/Icon';

export function Register() {
  const { user, loading: authLoading, register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirm: ''
  });
  const [agree, setAgree] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  usePageView('register');

  const strength = useMemo(() => {
    let score = 0;
    if (form.password.length >= 8) score += 1;
    if (/[a-zа-я]/i.test(form.password) && /\d/.test(form.password)) score += 1;
    if (form.password.length >= 12) score += 1;
    if (/[^a-zа-я0-9]/i.test(form.password)) score += 1;
    return score;
  }, [form.password]);

  if (!authLoading && user) return <Navigate to="/account" replace />;

  function setField(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
    setError('');
  }

  function validate() {
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = 'Укажите имя';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) next.email = 'Проверьте email';
    if (form.password.length < 8) next.password = 'Минимум 8 символов';
    else if (!/[a-zа-я]/i.test(form.password) || !/\d/.test(form.password)) {
      next.password = 'Добавьте букву и цифру';
    }
    if (form.password !== form.confirm) next.confirm = 'Пароли не совпадают';
    if (!agree) next.agree = 'Нужно согласие с условиями';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting || !validate()) return;
    setSubmitting(true);
    try {
      const current = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim()
      });
      toast.success(`Аккаунт создан. Добро пожаловать, ${current.name.split(' ')[0]}!`);
      navigate('/account', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fields) setErrors(err.fields);
      } else {
        setError('Не удалось создать аккаунт. Попробуйте ещё раз');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="shell auth-shell">
        <section className="auth-card">
          <div className="auth-card__head">
            <span className="eyebrow">Новый аккаунт</span>
            <h1>Присоединяйтесь.</h1>
            <p>
              Уже с нами? <Link to="/login">Войти в аккаунт</Link>
            </p>
          </div>

          <form className="auth-form" onSubmit={submit} noValidate>
            <label className={`field ${errors.name ? 'has-error' : ''}`}>
              <span>Имя и фамилия</span>
              <div className="field__with-icon">
                <Icon name="user" size={18} />
                <input
                  value={form.name}
                  onChange={(event) => setField('name', event.target.value)}
                  placeholder="Анна Лебедева"
                  autoComplete="name"
                />
              </div>
              {errors.name && <em>{errors.name}</em>}
            </label>

            <div className="form-grid form-grid--auth">
              <label className={`field ${errors.email ? 'has-error' : ''}`}>
                <span>Email</span>
                <div className="field__with-icon">
                  <Icon name="mail" size={18} />
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) => setField('email', event.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                  />
                </div>
                {errors.email && <em>{errors.email}</em>}
              </label>
              <label className="field">
                <span>Телефон <small>необязательно</small></span>
                <div className="field__with-icon">
                  <Icon name="phone" size={18} />
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event) => setField('phone', event.target.value)}
                    placeholder="+7 999 000-00-00"
                    autoComplete="tel"
                  />
                </div>
              </label>
            </div>

            <label className={`field ${errors.password ? 'has-error' : ''}`}>
              <span>Пароль</span>
              <div className="field__with-icon">
                <Icon name="lock" size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.password}
                  onChange={(event) => setField('password', event.target.value)}
                  placeholder="Минимум 8 символов"
                  autoComplete="new-password"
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
              {form.password && (
                <span className="password-strength">
                  {[1, 2, 3, 4].map((level) => (
                    <span key={level} className={strength >= level ? 'is-on' : ''} />
                  ))}
                  <small>
                    {strength <= 1 ? 'Слабый' : strength === 2 ? 'Хороший' : strength === 3 ? 'Надёжный' : 'Отличный'}
                  </small>
                </span>
              )}
              {errors.password && <em>{errors.password}</em>}
            </label>

            <label className={`field ${errors.confirm ? 'has-error' : ''}`}>
              <span>Повторите пароль</span>
              <div className="field__with-icon">
                <Icon name="lock" size={18} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={form.confirm}
                  onChange={(event) => setField('confirm', event.target.value)}
                  placeholder="Ещё раз"
                  autoComplete="new-password"
                />
              </div>
              {errors.confirm && <em>{errors.confirm}</em>}
            </label>

            <label className={`agree ${errors.agree ? 'has-error' : ''}`}>
              <input
                type="checkbox"
                checked={agree}
                onChange={(event) => {
                  setAgree(event.target.checked);
                  setErrors((current) => ({ ...current, agree: '' }));
                }}
              />
              <span className="check__box">
                <Icon name="check" size={12} />
              </span>
              <span>
                Согласен с <a href="#contacts">условиями</a> и хочу получать письма о новинках
              </span>
            </label>
            {errors.agree && <em className="agree__error">{errors.agree}</em>}

            {error && (
              <div className="form-alert" role="alert">
                <Icon name="shield" size={18} /> {error}
              </div>
            )}

            <button type="submit" className="btn btn--primary btn--wide btn--lg" disabled={submitting}>
              {submitting ? 'Создаём аккаунт…' : 'Создать аккаунт'}
              {!submitting && <Icon name="arrow-right" size={18} />}
            </button>
            <p className="auth-form__terms">
              Регистрируясь, вы соглашаетесь с политикой конфиденциальности. Это демо-проект —
              данные хранятся локально.
            </p>
          </form>
        </section>

        <AuthAside mode="register" />
      </div>
    </main>
  );
}
