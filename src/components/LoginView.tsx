import { FormEvent, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Pencil } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { SiteConfig } from '../data/siteConfig';
import {
  UserAccount,
  setActiveSessionEmail,
} from '../utils/storage';
import { apiLoginCustomer, setUserToken } from '../services/api';

interface LoginViewProps {
  config: SiteConfig;
  onGoToTerms: () => void;
  onOpenDemoClient: () => void;
  onOpenEditor: () => void;
  onLoggedIn: (account: UserAccount) => void;
}

export function LoginView({
  config,
  onGoToTerms,
  onOpenDemoClient,
  onOpenEditor,
  onLoggedIn,
}: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiLoginCustomer(normalizedEmail, password);
      if (!result.ok || !result.user || !result.token) {
        setError(result.error || 'No se pudo iniciar sesión.');
        setIsSubmitting(false);
        return;
      }

      setUserToken(result.token);
      setActiveSessionEmail(result.user.email);
      onLoggedIn(result.user);
    } catch {
      setError('No se pudo verificar la sesión. Intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 gap-4 bg-background text-on-background">
      <section
        aria-labelledby="login-heading"
        className="w-full max-w-lg bg-surface rounded-2xl border border-outline-variant p-6 sm:p-8 flex flex-col gap-6"
      >
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant">
          <BrandMark
            brandName={config.brandName}
            logoUrl={config.brandLogoUrl}
            subtitle={config.loginStepLabel}
            onClick={onGoToTerms}
          />
          <button
            type="button"
            onClick={onGoToTerms}
            className="self-start sm:self-auto text-on-surface-variant hover:text-primary font-label text-[12px] leading-[16px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer"
          >
            Ver términos
          </button>
        </header>

        <div className="flex flex-col gap-1">
          <h1
            id="login-heading"
            className="font-headline text-[24px] leading-[32px] tracking-[-0.25px] font-bold text-on-surface text-balance"
          >
            {config.loginHeadline}
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            {config.loginSubtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-email" className="text-[13px] font-semibold text-on-surface">
              Correo electrónico
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@correo.com"
              className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-password" className="text-[13px] font-semibold text-on-surface">
              Contraseña
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tu contraseña"
                className="w-full rounded-xl bg-surface-container border border-outline pl-3.5 pr-11 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-[13px] leading-[18px] text-on-error-container bg-error-container border border-error/30 rounded-xl px-4 py-2.5"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-1 w-full inline-flex items-center justify-center gap-1.5 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-[14px] leading-[20px] font-semibold hover:opacity-95 disabled:opacity-50 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
          >
            <span>{isSubmitting ? 'Entrando...' : 'Entrar a mi cuenta'}</span>
            <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.25} aria-hidden="true" />
          </button>
        </form>

        <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
          <button
            type="button"
            onClick={onOpenDemoClient}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-surface-container border border-outline hover:bg-primary-container text-[13px] font-semibold text-on-surface transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
            <span>Probar como cliente (demo)</span>
          </button>
          <div className="flex items-center justify-between gap-3 text-[13px] text-on-surface-variant">
            <span>¿Aún no tienes cuenta?</span>
            <button
              type="button"
              onClick={onGoToTerms}
              className="text-primary hover:underline font-semibold whitespace-nowrap cursor-pointer"
            >
              Aceptar términos y registrarme
            </button>
          </div>
        </div>
      </section>

      <div className="w-full max-w-lg flex justify-end px-1 text-[12px]">
        <button
          type="button"
          onClick={onOpenEditor}
          className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary font-semibold transition-colors cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Entrar como editor</span>
        </button>
      </div>
    </main>
  );
}
