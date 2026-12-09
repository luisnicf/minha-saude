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
        /* Tokens semânticos Soft Wellness */
        primary: {
          DEFAULT: 'var(--ms-primary)',
          foreground: 'var(--ms-on-primary)',
          container: 'var(--ms-primary-container)',
          'on-container': 'var(--ms-on-primary-container)',
        },
        secondary: {
          DEFAULT: 'var(--ms-secondary)',
          foreground: 'var(--ms-on-secondary)',
          container: 'var(--ms-secondary-container)',
          'on-container': 'var(--ms-on-secondary-container)',
        },
        tertiary: {
          DEFAULT: 'var(--ms-tertiary)',
          foreground: 'var(--ms-on-tertiary)',
          container: 'var(--ms-tertiary-container)',
          'on-container': 'var(--ms-on-tertiary-container)',
        },
        coral: {
          DEFAULT: 'var(--ms-coral)',
          foreground: 'var(--ms-on-coral)',
          container: 'var(--ms-coral-container)',
          'on-container': 'var(--ms-on-coral-container)',
        },
        success: 'var(--ms-success)',
        warning: 'var(--ms-warning)',
        error: {
          DEFAULT: 'var(--ms-error)',
          foreground: 'var(--ms-on-error)',
          container: 'var(--ms-error-container)',
          'on-container': 'var(--ms-on-error-container)',
        },
        background: 'var(--ms-background)',
        'on-background': 'var(--ms-on-background)',
        surface: {
          DEFAULT: 'var(--ms-surface)',
          dim: 'var(--ms-surface-dim)',
          bright: 'var(--ms-surface-bright)',
          lowest: 'var(--ms-surface-container-lowest)',
          low: 'var(--ms-surface-container-low)',
          container: 'var(--ms-surface-container)',
          high: 'var(--ms-surface-container-high)',
          highest: 'var(--ms-surface-container-highest)',
          variant: 'var(--ms-surface-variant)',
        },
        'on-surface': {
          DEFAULT: 'var(--ms-on-surface)',
          variant: 'var(--ms-on-surface-variant)',
        },
        outline: {
          DEFAULT: 'var(--ms-outline)',
          variant: 'var(--ms-outline-variant)',
        },
        inverse: {
          surface: 'var(--ms-inverse-surface)',
          'on-surface': 'var(--ms-inverse-on-surface)',
          primary: 'var(--ms-inverse-primary)',
        },
        tint: {
          sage: 'var(--ms-sage-tint)',
          lavender: 'var(--ms-lavender-tint)',
          slate: 'var(--ms-slate-tint)',
          coral: 'var(--ms-coral-tint)',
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