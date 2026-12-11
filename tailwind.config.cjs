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
    },
  },
  plugins: [],
};
