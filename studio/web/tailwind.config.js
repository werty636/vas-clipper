const silver = {
  50: "#fbfbfc", 100: "#f4f5f7", 200: "#eceef2", 300: "#dcdee4", 400: "#c3c5cc",
  500: "#ffffff", 600: "#e9eaee", 700: "#b4b6bd", 800: "#55575d", 900: "#38393e", 950: "#2a2b30",
};
const gray = {
  50: "#fafafa", 100: "#f2f2f3", 200: "#e2e3e6", 300: "#c9cacf", 400: "#9a9ca3",
  500: "#74767d", 600: "#53555b", 700: "#3a3b40", 800: "#26272b", 900: "#18191c", 950: "#0e0f11",
};

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: { violet: silver, fuchsia: silver, slate: gray, ink: "#101114" },
    },
  },
  plugins: [],
};
