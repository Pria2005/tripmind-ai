import type { Config } from "tailwindcss";

/**
 * Design language: a printed travel journal.
 * Warm paper, forest-green ink, a terracotta stamp colour and a muted sky blue for water/routes.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: "#F5F0E6",
          50: "#FBF8F2",
          100: "#F5F0E6",
          200: "#EBE3D2",
          300: "#DDD2BA",
          400: "#C8BA9A",
        },
        ink: {
          DEFAULT: "#1F2A24",
          soft: "#3B4A41",
          muted: "#6B766E",
          faint: "#97A097",
        },
        moss: {
          50: "#EEF3EC",
          100: "#DCE7D7",
          200: "#BBD0B2",
          300: "#93B189",
          400: "#6B9262",
          500: "#4C7647",
          600: "#3A5E38",
          700: "#2F4C2E",
          800: "#273D27",
          900: "#1B2B1D",
        },
        clay: {
          50: "#FBF1EC",
          100: "#F5DDD2",
          200: "#EBBBA4",
          300: "#DE9473",
          400: "#D0734D",
          500: "#BC5A35",
          600: "#9C4627",
          700: "#7B361E",
          800: "#5C2915",
        },
        lake: {
          50: "#EFF5F7",
          100: "#DCE9EE",
          200: "#BCD5DD",
          300: "#9BBFCB",
          400: "#76A2B3",
          500: "#4F8397",
          600: "#3D6C7E",
          700: "#2F5565",
          800: "#233F4C",
        },
        saffron: {
          50: "#FDF7E4",
          100: "#F8EBC6",
          200: "#F2DD9E",
          300: "#EBCB6D",
          400: "#E0B43F",
          500: "#C99A2B",
          600: "#A9801A",
          700: "#876413",
          800: "#664B0E",
        },
      },
      fontFamily: {
        display: ['"Fraunces Variable"', "Georgia", "serif"],
        sans: ['"Instrument Sans Variable"', "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 0 rgba(31,42,36,.04), 0 8px 24px -12px rgba(31,42,36,.18)",
        lift: "0 2px 0 rgba(31,42,36,.05), 0 18px 40px -18px rgba(31,42,36,.35)",
        stamp: "inset 0 0 0 1.5px currentColor",
      },
      borderRadius: {
        xl2: "1.25rem",
      },
      keyframes: {
        floaty: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
        draw: {
          to: { strokeDashoffset: "0" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        floaty: "floaty 6s ease-in-out infinite",
        draw: "draw 2.4s ease-out forwards",
        shimmer: "shimmer 1.6s infinite",
      },
    },
  },
  plugins: [],
};

export default config;
