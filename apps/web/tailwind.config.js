/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#f54e00",
          active: "#d04200",
          hover: "#e04700",
        },
        ink: {
          DEFAULT: "#26251e",
        },
        body: {
          DEFAULT: "#5a5852",
          strong: "#26251e",
        },
        muted: {
          DEFAULT: "#807d72",
          soft: "#a09c92",
        },
        hairline: {
          DEFAULT: "#e6e5e0",
          soft: "#efeee8",
          strong: "#cfcdc4",
        },
        canvas: {
          DEFAULT: "#f7f7f4",
          soft: "#fafaf7",
        },
        surface: {
          card: "#ffffff",
          strong: "#e6e5e0",
        },
        timeline: {
          thinking: "#dfa88f",
          grep: "#9fc9a2",
          read: "#9fbbe0",
          edit: "#c0a8dd",
          done: "#c08532",
        },
        semantic: {
          error: "#cf2d56",
          success: "#1f8a65",
        },
      },
      fontFamily: {
        sans: [
          'CursorGothic',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        display: [
          'CursorGothic',
          'Inter',
          'system-ui',
          '"Helvetica Neue"',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          '"Fira Code"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      borderRadius: {
        xs: "4px",
        sm: "6px",
        md: "8px",
        lg: "12px",
        xl: "16px",
        pill: "9999px",
      },
      letterSpacing: {
        'mega': '-2.16px',
        'display-lg': '-0.72px',
        'display-md': '-0.325px',
        'display-sm': '-0.11px',
        'tracked': '0.08px',
        'caption': '0.88px',
      },
      spacing: {
        section: "80px",
      },
    },
  },
  plugins: [],
};
