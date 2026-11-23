import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        mist: "#F1F2F6",
        paper: "#FFFFFF",
        ink: "#2A1D27",
        plum: { DEFAULT: "#4A2F43", deep: "#2D1B28", soft: "#6E4A63", wash: "#F3EEF2" },
        brass: { DEFAULT: "#C2A36B", text: "#76591C", wash: "#F8F1E2" },
        kept: { DEFAULT: "#2F6B4F", wash: "#E5F1EA" },
        lost: { DEFAULT: "#A8323F", wash: "#FBE9EB" },
        pencil: "#6A6671",
        line: "#E1E2EA",
        // the clinic's own colour, set per page
        brand: "rgb(var(--brand) / <alpha-value>)",
      },
      fontFamily: {
        display: ['"Newsreader Variable"', "Georgia", "serif"],
        sans: ['"Figtree Variable"', "system-ui", "sans-serif"],
      },
      keyframes: {
        dot: { "0%,100%": { opacity: "1" }, "50%": { opacity: ".25" } },
        rise: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        strike: { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
        slide: { from: { transform: "translateX(24px)", opacity: "0" }, to: { transform: "none", opacity: "1" } },
      },
      animation: {
        dot: "dot 1.2s ease-in-out infinite",
        rise: "rise .25s ease-out both",
        strike: "strike .5s ease-out both",
        slide: "slide .22s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
