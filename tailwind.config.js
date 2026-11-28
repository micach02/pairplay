/** @type {import('tailwindcss').Config} */
// Design tokens live here so every component uses the same palette.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#F5F3FF', 100: '#EDE9FE', 200: '#DDD6FE', 300: '#C4B5FD', 400: '#A78BFA',
          500: '#8B5CF6',            // Primary Purple
          600: '#7C3AED',
          700: '#6D28D9',            // Deep Purple
          800: '#5B21B6', 900: '#4C1D95',
        },
        blush: {
          50: '#FFF5FA', 100: '#FCE7F3', // Light Pink
          200: '#FBCFE8', 300: '#F9A8D4',
          400: '#F472B6',            // Soft Pink
          500: '#EC4899', 600: '#DB2777', 700: '#BE185D',
        },
        canvas: '#F8F7FF',           // Background
        // Secondary text: spec value #77738B is 4.28:1 on the #F8F7FF background (WCAG AA needs 4.5:1 for small text),
        // so it is nudged to #6F6B84 (4.80:1) while keeping the same hue.
        ink: { DEFAULT: '#25213A', soft: '#6F6B84' },
        success: { DEFAULT: '#22C55E', soft: '#DCFCE7', deep: '#15803D' },
        warning: { DEFAULT: '#F59E0B', soft: '#FEF3C7', deep: '#B45309' },
        danger: { DEFAULT: '#EF4444', soft: '#FEE2E2', deep: '#B91C1C' },
      },
      fontFamily: {
        sans: ['Nunito', 'ui-rounded', '"SF Pro Rounded"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: { '4xl': '2rem' },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(109, 40, 217, 0.08), 0 1px 3px rgba(37, 33, 58, 0.05)',
        card: '0 10px 30px -12px rgba(109, 40, 217, 0.22)',
        glow: '0 8px 30px -6px rgba(139, 92, 246, 0.55)',
      },
      backgroundImage: {
        // Gradients that sit behind WHITE text start from primary-600 / end at blush-600 so contrast stays >= 4.5:1.
        // The brand's Primary Purple (#8B5CF6) and Soft Pink (#F472B6) remain the accent colors (text-gradient, art, rings).
        'brand-gradient': 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)',
        'love-gradient': 'linear-gradient(135deg, #7C3AED 0%, #DB2777 100%)',
        'soft-gradient': 'linear-gradient(135deg, #EDE9FE 0%, #FCE7F3 100%)',
      },
      keyframes: {
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-8px)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        pop: { '0%': { transform: 'scale(.9)', opacity: 0 }, '100%': { transform: 'scale(1)', opacity: 1 } },
        pulseRing: { '0%': { boxShadow: '0 0 0 0 rgba(34,197,94,.5)' }, '100%': { boxShadow: '0 0 0 8px rgba(34,197,94,0)' } },
      },
      animation: {
        float: 'float 5s ease-in-out infinite',
        shimmer: 'shimmer 1.6s infinite',
        pop: 'pop .25s ease-out both',
        pulseRing: 'pulseRing 1.6s ease-out infinite',
      },
    },
  },
  plugins: [],
}
