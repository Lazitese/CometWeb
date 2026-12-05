import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          ink: "#0F172A",
          primary: "#0077BE",
          "primary-dark": "#005F99",
          "primary-deep": "#005894",
          "primary-light": "#E8F4FC",
          blue: "#0077BE",
          "blue-sky": "#0284C7",
          secondary: "#0082CA",
          ochre: "#C4880D",
          "ochre-soft": "#FEF8EC",
          canvas: "#F4F8FC",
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
