import { FormEvent, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Pencil } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { SiteConfig } from '../data/siteConfig';
import {
  UserAccount,
  formatDateEs,
  setActiveSessionEmail,
} from '../utils/storage';
import { apiRegisterCustomer, setUserToken } from '../services/api';

interface RegisterViewProps {
  config: SiteConfig;
  termsAcceptedAt: string;
  onBackToTerms: () => void;
  onGoToLogin: () => void;
  onOpenEditor: () => void;
  onRegistered: (account: UserAccount) => void;
}

export function RegisterView({
  config,
  termsAcceptedAt,
  onBackToTerms,
  onGoToLogin,
  onOpenEditor,
  onRegistered,
}: RegisterViewProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [socialHandle, setSocialHandle] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedPhone = whatsapp.trim();

    if (trimmedName.length < 3) {
      setError('Ingresa tu nombre completo tal como aparecerá en la masterlist y envíos.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }

    const digitsOnly = trimmedPhone.replace(/\D/g, '');
    if (digitsOnly.length < 10) {
      setError('Ingresa tu número de WhatsApp (al menos 10 dígitos) para el seguimiento de pedidos.');
      return;
    }

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    if (!ageConfirmed) {
      setError('Confirma que eres mayor de edad o cuentas con permiso de padre o tutor.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiRegisterCustomer({
        fullName: trimmedName,
        email: normalizedEmail,
        whatsapp: trimmedPhone,
        socialHandle: socialHandle.trim() || undefined,
        password,
        isMinorWithConsent: ageConfirmed,
        termsAcceptedAt,
        termsVersion: config.termsVersion,
      });

      if (!result.ok || !result.user || !result.token) {
        setError(result.error || 'No se pudo completar el registro.');
        setIsSubmitting(false);
        return;
      }

      setUserToken(result.token);
      setActiveSessionEmail(result.user.email);
      onRegistered(result.user);
    } catch {
      setError('No se pudo completar el registro. Intenta de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 gap-4 bg-background text-on-background">
      <section
        aria-labelledby="register-heading"
        className="w-full max-w-4xl bg-surface rounded-2xl border border-outline-variant p-6 sm:p-8 flex flex-col gap-6"
      >
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant">
          <BrandMark
            brandName={config.brandName}
            logoUrl={config.brandLogoUrl}
            subtitle={config.registerStepLabel}
            onClick={onBackToTerms}
          />
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onBackToTerms}
              className="inline-flex items-center gap-1 text-on-surface-variant hover:text-primary font-label text-[12px] leading-[16px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ver términos</span>
            </button>
            <button
              type="button"
              onClick={onGoToLogin}
              className="text-on-surface-variant hover:text-primary font-label text-[12px] leading-[16px] font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer"
            >
              {config.loginLinkLabel}
            </button>
          </div>
        </header>

        <div className="flex flex-col gap-2">
          <h1
            id="register-heading"
            className="font-headline text-[24px] leading-[32px] sm:text-[28px] sm:leading-[36px] tracking-[-0.25px] font-bold text-on-surface text-balance"
          >
            {config.registerHeadline}
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant max-w-2xl">
            {config.registerSubtitle}
          </p>
        </div>

        {/* Accepted Terms summary row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-success-container/60 border border-success/25 rounded-xl px-4 py-3 text-[13px] leading-[18px]">
          <div className="flex items-center gap-2 text-on-success-container">
            <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
            <span>
              Términos y Condiciones aceptados ({formatDateEs(termsAcceptedAt)})
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToTerms}
            className="self-start sm:self-auto text-success hover:underline font-semibold whitespace-nowrap cursor-pointer"
          >
            Revisar reglas
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-name" className="text-[13px] font-semibold text-on-surface">
                Nombre completo
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. Valeria Morales Cruz"
                className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-colors"
              />
              <span className="text-[12px] text-on-surface-variant">
                Se usará exactamente así en masterlist y guías de envío.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-email" className="text-[13px] font-semibold text-on-surface">
                Correo electrónico
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-colors"
              />
              <span className="text-[12px] text-on-surface-variant">
                Para iniciar sesión y consultar tus pedidos.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-whatsapp" className="text-[13px] font-semibold text-on-surface">
                WhatsApp (10 dígitos)
              </label>
              <input
                id="reg-whatsapp"
                type="tel"
                autoComplete="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ej. 55 1234 5678"
                className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface tabular-nums placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-colors"
              />
              <span className="text-[12px] text-on-surface-variant">
                Obligatorio para avisos de pago, EMS y aduanas.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-social" className="text-[13px] font-semibold text-on-surface">
                Facebook o Instagram <span className="text-on-surface-variant font-normal">(opcional)</span>
              </label>
              <input
                id="reg-social"
                type="text"
                value={socialHandle}
                onChange={(e) => setSocialHandle(e.target.value)}
                placeholder="@usuario"
                className="w-full rounded-xl bg-surface-container border border-outline px-3.5 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-colors"
              />
              <span className="text-[12px] text-on-surface-variant">
                Facilita tu identificación en grupos y DM.
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-password" className="text-[13px] font-semibold text-on-surface">
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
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

            <div className="flex flex-col gap-1.5">
              <label htmlFor="reg-confirm" className="text-[13px] font-semibold text-on-surface">
                Confirmar contraseña
              </label>
              <div className="relative">
                <input
                  id="reg-confirm"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  className="w-full rounded-xl bg-surface-container border border-outline pl-3.5 pr-11 py-2.5 text-[14px] text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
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

          <div className="pt-4 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={ageConfirmed}
                onChange={(e) => setAgeConfirmed(e.target.checked)}
                className="domodachi-checkbox mt-0.5 shrink-0"
              />
              <span className="font-body text-[13px] leading-[19px] text-on-surface-variant">
                Confirmo que soy mayor de edad o cuento con permiso de mis padres o tutores para realizar pedidos.
              </span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-1.5 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-[14px] leading-[20px] font-semibold whitespace-nowrap shrink-0 hover:opacity-95 disabled:opacity-50 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface cursor-pointer"
            >
              <span>{isSubmitting ? 'Creando cuenta...' : 'Crear mi cuenta'}</span>
              <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>

      <div className="w-full max-w-4xl flex justify-end px-1 text-[12px]">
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
