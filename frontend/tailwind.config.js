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
      borderRadius: { panel: "12px" },
      keyframes: {
        "soft-pulse": { "0%, 100%": { opacity: "1" }, "50%": { opacity: ".55" } }
      },
      animation: {
        "soft-pulse": "soft-pulse 1.6s ease-in-out infinite"
      }
    }
  },
  plugins: []
};
