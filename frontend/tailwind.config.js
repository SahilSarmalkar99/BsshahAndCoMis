/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#fff7ed", 100: "#ffedd5", 500: "#f47721", 600: "#e86b17", 700: "#c65310" },
        ink: { 900: "#172033", 700: "#344054", 500: "#667085" }
      },
      boxShadow: {
        panel: "0 1px 3px rgba(16,24,40,.06), 0 1px 2px rgba(16,24,40,.04)"
      },
      borderRadius: { panel: "12px" }
    }
  },
  plugins: []
};
