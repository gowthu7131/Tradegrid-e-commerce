/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F6F6F3",
        surface: "#FFFFFF",
        hairline: "#E2E2DC",
        ink: {
          DEFAULT: "#111110",
          muted: "#6E6D68",
        },
        signal: {
          DEFAULT: "#FF4D1C",
          hover: "#E63E10",
        },
        verified: {
          DEFAULT: "#0D9488",
          soft: "#F0FDFA",
        },
        amberalert: {
          DEFAULT: "#F59E0B",
          soft: "#FFFBEB",
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', "Inter", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      letterSpacing: {
        tightest: "-0.03em",
        display: "-0.02em",
      },
    },
  },
  plugins: [],
};
