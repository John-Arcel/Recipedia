/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./**/*.{razor,html,cshtml}",
    "./Pages/**/*.razor",
    "./Components/**/*.razor",
    "./Shared/**/*.razor"
  ],
  theme: {
    extend: {
      colors: {
        ivory: "#FAF8F4",
        cream: "#F3EFE7",
        charcoal: "#221F1B",
        umber: "#5C554B",
        olive: "#4A5D3F",
        "olive-hover": "#3D4E33",
        terracotta: "#B56345",
        sand: "#E5DEC9"
      },
      fontFamily: {
        serif: ['"Playfair Display"', "Georgia", "serif"],
        sans: ['"DM Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "monospace"]
      }
    }
  },
  plugins: []
};
