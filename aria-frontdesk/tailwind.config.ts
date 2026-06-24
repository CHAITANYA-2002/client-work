import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: "#F6F7F9",
        ivory: "#FFFFFF",
        ink: "#181A20",
        plum: {
          DEFAULT: "#4A2F43",
          deep: "#2D1B28",
          soft: "#6E4A63",
        },
        champagne: {
          DEFAULT: "#C2A36B",
          light: "#E2CFA4",
          dark: "#A6884F",
        },
        rose: {
          DEFAULT: "#E8D5D0",
          deep: "#C99A8F",
        },
        sage: "#7F9C7C",
        muted: "#6A6F78",
        line: "#E5E7EE",
      },
      fontFamily: {
        display: ["var(--font-display)", "Playfair Display", "Georgia", "serif"],
        sans: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(24, 26, 32, 0.05), 0 6px 18px rgba(24, 26, 32, 0.07)",
        lift: "0 10px 34px rgba(24, 26, 32, 0.12)",
        glow: "0 0 0 1px rgba(194, 163, 107, 0.30), 0 12px 30px rgba(45, 27, 40, 0.14)",
      },
      borderRadius: {
        xl2: "1.25rem",
        xl3: "1.75rem",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "pulse-dot": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.4", transform: "scale(0.8)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.6s ease-out forwards",
        shimmer: "shimmer 2.5s linear infinite",
        "pulse-dot": "pulse-dot 1.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
