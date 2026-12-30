import { useState } from 'react';
import { ArrowRight, Eye, Pencil } from 'lucide-react';
import { SiteConfig } from '../data/siteConfig';
import { BrandMark } from './BrandMark';

interface TermsViewProps {
  config: SiteConfig;
  initialAccepted?: boolean;
  onAcceptAndContinue: () => void;
  onGoToLogin: () => void;
  onOpenCatalog: () => void;
  onOpenDemoClient: () => void;
  onOpenEditor: () => void;
}

export function TermsView({
  config,
  initialAccepted = true,
  onAcceptAndContinue,
  onGoToLogin,
  onOpenCatalog,
  onOpenDemoClient,
  onOpenEditor,
}: TermsViewProps) {
  const [accepted, setAccepted] = useState(initialAccepted);
  const [showError, setShowError] = useState(false);

  const handleContinue = () => {
    if (!accepted) {
      setShowError(true);
      return;
    }
    setShowError(false);
    onAcceptAndContinue();
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 gap-4 bg-background text-on-background">
      <section
        aria-labelledby="terms-heading"
        className="w-full max-w-4xl bg-surface rounded-2xl border border-outline-variant p-6 sm:p-8 flex flex-col gap-6"
      >
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-outline-variant">
          <BrandMark
            brandName={config.brandName}
            logoUrl={config.brandLogoUrl}
            subtitle={config.termsStepLabel}
          />
          <button
            type="button"
            onClick={onGoToLogin}
            className="self-start sm:self-auto text-on-surface-variant hover:text-primary font-label text-[12px] leading-[16px] tracking-[0.1px] font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm py-1 cursor-pointer"
          >
            {config.loginLinkLabel}
          </button>
        </header>

        {/* Intro */}
        <div className="flex flex-col gap-1">
          <h1
            id="terms-heading"
            className="font-headline text-[24px] leading-[32px] sm:text-[28px] sm:leading-[36px] tracking-[-0.25px] font-bold text-on-surface text-balance"
          >
            {config.termsHeadline}
          </h1>
          <p className="font-body text-[14px] leading-[20px] font-normal text-on-surface-variant max-w-3xl">
            {config.termsSubtitle}
          </p>
        </div>

        {/* Terms Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {config.terms.map((section) => (
            <article
              key={section.id}
              className="bg-surface-container rounded-xl border border-outline-variant p-4 flex flex-col gap-2"
            >
              <h2 className="font-title text-[16px] leading-[24px] font-semibold text-primary">
                {section.title}
              </h2>
              <ul className="flex flex-col gap-1.5 text-[13px] leading-[18px] font-body text-on-surface-variant list-disc pl-4 marker:text-outline">
                {section.items.map((item, idx) => (
                  <li
                    key={idx}
                    className={
                      item.emphasis === 'strong'
                        ? 'text-on-surface font-semibold'
                        : undefined
                    }
                  >
                    {item.emphasis === 'fee' ? (
                      <>
                        {item.beforeFee}
                        <strong className="text-on-surface font-semibold tabular-nums">
                          {item.feeText}
                        </strong>
                        {item.afterFee}
                      </>
                    ) : (
                      item.text
                    )}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        {/* Acceptance Footer */}
        <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(e) => {
                  setAccepted(e.target.checked);
                  if (e.target.checked) setShowError(false);
                }}
                className="domodachi-checkbox mt-0.5 shrink-0"
              />
              <span className="font-body text-[14px] leading-[20px] font-normal text-on-surface">
                {config.termsCheckboxLabel}
              </span>
            </label>

            <button
              type="button"
              onClick={handleContinue}
              aria-disabled={!accepted}
              className={`inline-flex items-center justify-center gap-1.5 px-6 py-3 rounded-full bg-primary text-on-primary font-label text-[14px] leading-[20px] font-semibold whitespace-nowrap shrink-0 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                accepted
                  ? 'hover:opacity-95 cursor-pointer'
                  : 'opacity-45 cursor-not-allowed'
              }`}
            >
              <span>{config.termsCtaLabel}</span>
              <ArrowRight className="w-[18px] h-[18px]" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>

          {showError && !accepted && (
            <p
              role="alert"
              className="text-[13px] leading-[18px] text-warning bg-warning-container border border-warning/30 rounded-lg px-3 py-2"
            >
              Marca la casilla de confirmación para aceptar las políticas y continuar al paso 2 de registro.
            </p>
          )}
        </div>
      </section>

      {/* Quiet catalog & editor access below the faithful Stitch card */}
      <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-3 px-1 text-[12px] text-on-surface-variant">
        <span>Versión {config.termsVersion}</span>
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={onOpenDemoClient}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container border border-outline hover:bg-primary-container text-on-surface font-semibold transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Probar como cliente (demo)</span>
          </button>
          <button
            type="button"
            onClick={onOpenCatalog}
            className="text-on-surface-variant hover:text-primary font-semibold transition-colors cursor-pointer"
          >
            Ver catálogo
          </button>
          <button
            type="button"
            onClick={onOpenEditor}
            className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary font-semibold transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Entrar como editor</span>
          </button>
        </div>
      </div>
    </main>
  );
}
