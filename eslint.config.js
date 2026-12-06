import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        { allowConstantExport: true },
      ],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  // Programatorul: cod preluat din versiunea actuală (scheduler.js), verificat de TypeScript și de
  // testele etapei 3; „var” și blocurile catch goale rămân așa (o schimbare automată ar muta
  // vizibilitatea variabilelor într-un fișier de 1.900 de rânduri, fără câștig pentru utilizator).
  {
    files: ["src/scheduler/**/*.ts"],
    rules: { "no-var": "off", "no-empty": ["error", { allowEmptyCatch: true }] },
  },
  // Testele: datele de referință au forme libere
  {
    files: ["src/**/__tests__/**/*.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
);
