/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#4ecdc4',
        accent: '#ff6b6b',
        success: '#51cf66',
        warning: '#ffa502',
        danger: '#ff4757',
      },
    },
  },
  plugins: [],
}

