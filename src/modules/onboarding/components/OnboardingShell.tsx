import type { ReactNode } from 'react';

/**
 * Tokens visuais Modern Glass Premium exclusivos do fluxo de Acesso e Onboarding,
 * baseados nos protótipos Google Stitch (sem alterar o tema global do restante do app).
 */
export const ONBOARDING_FIELD_CLASS =
  'w-full min-h-[44px] rounded-[16px] border border-[#DCE5DF] bg-[#F7FAF8]/85 px-3.5 py-2 text-sm leading-normal text-[#083D2D] placeholder:text-[#6E7F78] transition-colors duration-150 focus:border-[#005139] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005139]/20';

export const ONBOARDING_COMPACT_FIELD_CLASS =
  'w-full min-h-[40px] rounded-[14px] border border-[#DCE5DF] bg-[#F7FAF8]/85 px-3 py-1.5 text-xs leading-normal text-[#083D2D] placeholder:text-[#6E7F78] transition-colors duration-150 focus:border-[#005139] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005139]/20';

export const ONBOARDING_BTN_PRIMARY_CLASS =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#005139] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#0E6B4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139] focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45';

export const ONBOARDING_BTN_GLASS_CLASS =
  'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DCE5DF]/90 bg-white/70 px-4 py-2 text-xs font-semibold text-[#083D2D] backdrop-blur-md transition-colors duration-150 hover:bg-[#F7FAF8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139] disabled:cursor-not-allowed disabled:opacity-45';

interface CanvasProps {
  children: ReactNode;
  centered?: boolean;
  className?: string;
}

export function OnboardingCanvas({
  children,
  centered = false,
  className = '',
}: CanvasProps) {
  return (
    <div
      className={`relative min-h-screen w-full overflow-x-hidden bg-white text-[#083D2D] antialiased selection:bg-[#E6ECE8] selection:text-[#083D2D] ${className}`}
    >
      {/* Iluminação ambiental sutil em Champagne Suave e Verde Claro */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute top-20 -left-20 h-72 w-72 rounded-full bg-[#F5EFE2] opacity-65 blur-3xl" />
        <div className="absolute top-[48%] -right-20 h-80 w-80 rounded-full bg-[#EFF4F1] opacity-90 blur-3xl" />
        <div className="absolute -bottom-16 left-10 h-64 w-64 rounded-full bg-[#F5EFE2] opacity-50 blur-3xl" />
      </div>

      <div
        className={`relative z-10 mx-auto flex min-h-screen w-full flex-col px-5 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.75rem+env(safe-area-inset-bottom))] sm:px-6 ${
          centered ? 'max-w-md items-center justify-center' : 'max-w-md sm:max-w-lg'
        }`}
      >
        {children}
      </div>
    </div>
  );
}

interface BrandWordmarkProps {
  variant?: 'hero' | 'compact' | 'header';
}

export function BrandWordmark({ variant = 'hero' }: BrandWordmarkProps) {
  if (variant === 'header') {
    return (
      <div
        className="inline-flex select-none flex-col items-start gap-0.5"
        aria-label="Minha Saúde"
      >
        <span className="font-display text-lg leading-tight tracking-tight text-[#083D2D] dark:text-[#5DC593] sm:text-xl">
          <span className="font-semibold">Minha</span>{' '}
          <span className="font-medium text-[#0E6B4E] dark:text-[#A3E4C5]">Saúde</span>
        </span>
        <span
          aria-hidden="true"
          className="w-8 border-t-2 border-[#C8A45D]"
        />
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div
        className="inline-flex select-none flex-col items-start gap-1"
        aria-label="Minha Saúde"
      >
        <span className="font-display text-xl tracking-tight text-[#083D2D]">
          <span className="font-semibold">Minha</span>{' '}
          <span className="font-medium text-[#0E6B4E]">Saúde</span>
        </span>
        <span
          aria-hidden="true"
          className="w-8 border-t-2 border-[#C8A45D]"
        />
      </div>
    );
  }

  return (
    <div
      className="inline-flex select-none flex-col items-center gap-2"
      aria-label="Minha Saúde"
    >
      <span className="font-display text-4xl tracking-tight text-[#083D2D]">
        <span className="font-semibold">Minha</span>{' '}
        <span className="font-medium text-[#0E6B4E]">Saúde</span>
      </span>
      <span
        aria-hidden="true"
        className="w-16 border-t-2 border-[#C8A45D]"
      />
    </div>
  );
}

export function AuthorialEcgPulse() {
  return (
    <div aria-hidden="true" className="flex items-center justify-center pt-1.5">
      <svg
        width="132"
        height="22"
        viewBox="0 0 132 22"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient
            id="msAuthorialPulse"
            x1="0"
            y1="11"
            x2="132"
            y2="11"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#C8A45D" stopOpacity="0" />
            <stop offset="28%" stopColor="#C8A45D" stopOpacity="0.65" />
            <stop offset="52%" stopColor="#0E6B4E" stopOpacity="0.75" />
            <stop offset="76%" stopColor="#C8A45D" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#C8A45D" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M 2 11 L 42 11 L 48 11 L 52 7 L 57 16 L 63 3 L 69 18 L 74 9 L 78 11 L 130 11"
          stroke="url(#msAuthorialPulse)"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  tinted?: boolean;
  ariaLabel?: string;
}

export function OnboardingGlassCard({
  children,
  className = '',
  tinted = false,
  ariaLabel,
}: GlassCardProps) {
  return (
    <article
      aria-label={ariaLabel}
      className={`w-full rounded-[24px] backdrop-blur-xl ring-1 ring-inset transition-all duration-200 ${
        tinted
          ? 'border border-[#0E6B4E]/20 bg-[#F7FAF8]/80 ring-white/75 shadow-sm'
          : 'border border-[#DCE5DF]/80 bg-white/70 ring-white/85 shadow-[0_12px_32px_rgba(8,61,45,0.08)]'
      } ${className}`}
    >
      {children}
    </article>
  );
}
