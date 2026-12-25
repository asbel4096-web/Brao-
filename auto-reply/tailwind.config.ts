import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // The website's own blue, so both products look related.
        royal: { 50: "#eef3ff", 100: "#dce6ff", 200: "#bccdfb", 400: "#5c80ee", 600: "#2048c5", 700: "#1a3a9f", 800: "#152f80" },
        ink: { DEFAULT: "#000000", soft: "#4a4f5c", faint: "#6b7080" },
        line: "#dfe3ec",
        wait: { bg: "#fff3d9", ink: "#7a4700", mark: "#e08a00" },
        ok: { bg: "#e4f5ea", ink: "#14592f" },
        bad: { bg: "#fde8e8", ink: "#a01616", mark: "#c81e1e" },
      },
      fontFamily: { sans: ["Readex Pro Variable", "Tahoma", "Segoe UI", "sans-serif"] },
    },
  },
} satisfies Config;
