import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './apps/desktop/src/renderer/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: 'var(--color-bg-secondary)',
        foreground: 'var(--color-text-primary)',
        muted: 'var(--color-text-secondary)',
        border: 'var(--color-border-light)',
        card: {
          DEFAULT: 'var(--color-bg-primary)',
          foreground: 'var(--color-text-primary)',
        },
        primary: {
          DEFAULT: 'var(--color-primary)',
          foreground: 'var(--color-text-inverse)',
        },
        destructive: {
          DEFAULT: 'var(--color-danger)',
          foreground: 'var(--color-text-inverse)',
        },
      },
      borderRadius: {
        lg: 'var(--radius-lg)',
        md: 'var(--radius-md)',
        sm: 'var(--radius-sm)',
      },
      fontFamily: {
        sans: ['var(--font-family-base)'],
      },
      spacing: {
        sidebar: 'var(--sidebar-width)',
      },
      keyframes: {
        'modal-slide-in': {
          from: { opacity: '0', transform: 'translateY(-20px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'notification-slide-in': {
          from: { opacity: '0', transform: 'translateX(100%)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        'modal-slide-in': 'modal-slide-in var(--transition-base) ease-out both',
        'notification-slide-in': 'notification-slide-in 0.3s ease-out both',
      },
    },
  },
  plugins: [],
};

export default config;
