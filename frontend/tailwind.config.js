/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F8FAFC",
        surface: "#FFFFFF",
        hairline: "#E2E8F0",
        obsidian: {
          DEFAULT: "#090D16",
          slate: "#111827",
          border: "#1E293B",
        },
        ink: {
          DEFAULT: "#0F172A",
          muted: "#64748B",
        },
        royal: {
          DEFAULT: "#4F46E5",
          light: "#6366F1",
          hover: "#4338CA",
          soft: "#EEF2FF",
        },
        signal: {
          DEFAULT: "#E11D48",
          hover: "#BE123C",
          soft: "#FFF1F2",
        },
        verified: {
          DEFAULT: "#059669",
          bright: "#10B981",
          soft: "#ECFDF5",
        },
        amberalert: {
          DEFAULT: "#D97706",
          bright: "#F59E0B",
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
      boxShadow: {
        executive: "0 12px 32px -12px rgba(9, 13, 22, 0.16), 0 2px 6px -1px rgba(9, 13, 22, 0.06)",
        "royal-glow": "0 8px 20px -4px rgba(79, 70, 229, 0.35)",
      },
    },
  },
  plugins: [],
};
