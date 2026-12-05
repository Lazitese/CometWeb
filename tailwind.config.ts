import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          ink: "#0B1D33",
          primary: "#0A2540",
          "primary-dark": "#06182B",
          "primary-light": "#EEF3F8",
          blue: "#0A3C6E",
          "blue-sky": "#0284C7",
          secondary: "#1565C0",
          ochre: "#B87D0B",
          "ochre-soft": "#FEF8EC",
          canvas: "#F5F6F8",
          surface: "#FFFFFF",
        },
      },
      fontFamily: {
        heading: ["Bantagas", "Benaiah", "system-ui", "sans-serif"],
        body: ["Benaiah", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
