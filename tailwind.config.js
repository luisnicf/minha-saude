const withOpacity = (rgbVar) => `rgb(var(${rgbVar}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Alata', 'Instrument Sans', 'system-ui', 'sans-serif'],
        sans: ['Instrument Sans', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['Red Hat Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        /* Tokens semânticos Soft Wellness com suporte completo a opacidade (/xx) */
        primary: {
          DEFAULT: withOpacity('--ms-primary-rgb'),
          foreground: withOpacity('--ms-on-primary-rgb'),
          container: withOpacity('--ms-primary-container-rgb'),
          'on-container': withOpacity('--ms-on-primary-container-rgb'),
        },
        secondary: {
          DEFAULT: withOpacity('--ms-secondary-rgb'),
          foreground: withOpacity('--ms-on-secondary-rgb'),
          container: withOpacity('--ms-secondary-container-rgb'),
          'on-container': withOpacity('--ms-on-secondary-container-rgb'),
        },
        tertiary: {
          DEFAULT: withOpacity('--ms-tertiary-rgb'),
          foreground: withOpacity('--ms-on-tertiary-rgb'),
          container: withOpacity('--ms-tertiary-container-rgb'),
          'on-container': withOpacity('--ms-on-tertiary-container-rgb'),
        },
        coral: {
          DEFAULT: withOpacity('--ms-coral-rgb'),
          foreground: withOpacity('--ms-on-coral-rgb'),
          container: withOpacity('--ms-coral-container-rgb'),
          'on-container': withOpacity('--ms-on-coral-container-rgb'),
        },
        success: withOpacity('--ms-success-rgb'),
        warning: withOpacity('--ms-warning-rgb'),
        error: {
          DEFAULT: withOpacity('--ms-error-rgb'),
          foreground: withOpacity('--ms-on-error-rgb'),
          container: withOpacity('--ms-error-container-rgb'),
          'on-container': withOpacity('--ms-on-error-container-rgb'),
        },
        background: withOpacity('--ms-background-rgb'),
        'on-background': withOpacity('--ms-on-background-rgb'),
        surface: {
          DEFAULT: withOpacity('--ms-surface-rgb'),
          dim: withOpacity('--ms-surface-dim-rgb'),
          bright: withOpacity('--ms-surface-bright-rgb'),
          /* Mapeamento completo para bg-surface-container-* (usado em todo o app) */
          container: {
            DEFAULT: withOpacity('--ms-surface-container-rgb'),
            lowest: withOpacity('--ms-surface-container-lowest-rgb'),
            low: withOpacity('--ms-surface-container-low-rgb'),
            high: withOpacity('--ms-surface-container-high-rgb'),
            highest: withOpacity('--ms-surface-container-highest-rgb'),
          },
          /* Aliases retrocompatíveis (bg-surface-lowest, etc.) */
          lowest: withOpacity('--ms-surface-container-lowest-rgb'),
          low: withOpacity('--ms-surface-container-low-rgb'),
          high: withOpacity('--ms-surface-container-high-rgb'),
          highest: withOpacity('--ms-surface-container-highest-rgb'),
          variant: withOpacity('--ms-surface-variant-rgb'),
        },
        'on-surface': {
          DEFAULT: withOpacity('--ms-on-surface-rgb'),
          variant: withOpacity('--ms-on-surface-variant-rgb'),
        },
        outline: {
          DEFAULT: withOpacity('--ms-outline-rgb'),
          variant: withOpacity('--ms-outline-variant-rgb'),
        },
        inverse: {
          surface: withOpacity('--ms-inverse-surface-rgb'),
          'on-surface': withOpacity('--ms-inverse-on-surface-rgb'),
          primary: withOpacity('--ms-inverse-primary-rgb'),
        },
        tint: {
          sage: withOpacity('--ms-sage-tint-rgb'),
          lavender: withOpacity('--ms-lavender-tint-rgb'),
          slate: withOpacity('--ms-slate-tint-rgb'),
          coral: withOpacity('--ms-coral-tint-rgb'),
        },
        /* Compatibilidade retroativa com utilitários existentes */
        petrol: {
          50: '#F0FDFA',
          100: '#CCFBF1',
          600: '#0D9488',
          700: '#0F766E',
          800: '#115E59',
          900: '#134E4A',
        },
        sage: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          500: '#10B981',
          600: '#059669',
        },
      },
      zIndex: {
        topbar: 'var(--ms-z-topbar)',
        'bottom-nav': 'var(--ms-z-bottom-nav)',
        sheet: 'var(--ms-z-sheet)',
        modal: 'var(--ms-z-modal)',
        'lock-overlay': 'var(--ms-z-lock-overlay)',
        'lock-modal': 'var(--ms-z-lock-modal)',
      },
      borderRadius: {
        card: '1.5rem',
        xl: '1.5rem',
        '2xl': '1.75rem',
      },
      boxShadow: {
        soft: 'var(--ms-shadow-soft)',
        'soft-elevated': 'var(--ms-shadow-elevated)',
      },
    },
  },
  plugins: [],
};
