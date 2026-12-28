/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        gov: { 50:'#f0f9f4', 100:'#dcf2e4', 200:'#bbe4cc', 300:'#8bd0aa', 400:'#52b380', 500:'#2f9664', 600:'#1f7a50', 700:'#186242', 800:'#14532d', 900:'#0f3d23', 950:'#082515' },
        saffron: { 50:'#fff7ed', 100:'#ffedd5', 500:'#f97316', 600:'#ea580c', 700:'#c2410c', 800:'#9a3412' },
      },
      fontFamily: { display: ['Georgia', 'Cambria', 'serif'], sans: ['Inter', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'] },
      boxShadow: { card: '0 1px 3px rgba(15,23,42,.08), 0 1px 2px rgba(15,23,42,.04)', lift: '0 10px 30px -12px rgba(15,61,35,.25)' },
    },
  },
  plugins: [],
};
