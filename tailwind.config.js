/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))"
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))"
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))"
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))"
        }
      },
      fontFamily: {
        journal: [
          "Segoe Print",
          "Comic Sans MS",
          "LXGW WenKai",
          "KaiTi",
          "cursive"
        ],
        sans: ["Inter", "system-ui", "sans-serif"]
      },
      boxShadow: {
        paper: "0 18px 40px -22px rgba(93, 51, 12, .5)",
        pin: "0 6px 12px rgba(104, 68, 32, .18)"
      }
    }
  },
  plugins: []
};
