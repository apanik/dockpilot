/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        panel: '#11161d',
        panel2: '#171d25',
        line: '#263244',
        text: '#dbe6f4',
        muted: '#8b9bb0',
        accent: '#35c37b',
        danger: '#ef5350',
        warn: '#f59e0b',
      },
      boxShadow: {
        soft: '0 10px 30px rgba(0,0,0,.24)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
    },
  },
  plugins: [],
};
