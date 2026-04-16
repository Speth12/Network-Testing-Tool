/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{js,ts,jsx,tsx,html}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Industrial-themed color palette
        primary: {
          50: '#E6F1FB',
          100: '#B5D4F4',
          200: '#85B7EB',
          300: '#5499DD',
          400: '#378ADD',
          500: '#185FA5',
          600: '#0C447C',
          700: '#042C53',
          800: '#021B33',
          900: '#010D1A',
        },
        industrial: {
          gray: '#2C2C2A',
          steel: '#5F5E5A',
          silver: '#B4B2A9',
        },
        status: {
          online: '#1D9E75',
          offline: '#A32D2D',
          warning: '#BA7517',
          unknown: '#888780',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
