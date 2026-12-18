/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './js/**/*.js',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter Variable', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans Variable', 'Inter Variable', 'sans-serif'],
      },
      animation: {
        'typing': 'typing 1.4s infinite ease-in-out',
        'typing-2': 'typing 1.4s infinite ease-in-out 0.2s',
        'typing-3': 'typing 1.4s infinite ease-in-out 0.4s',
      },
      keyframes: {
        typing: {
          '0%, 80%, 100%': { transform: 'scale(0.8)', opacity: '0.5' },
          '40%': { transform: 'scale(1)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
