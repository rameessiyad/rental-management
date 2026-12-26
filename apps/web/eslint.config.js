import nextPlugin from "@next/eslint-plugin-next";
import { baseConfig } from "@rental/config/eslint";
import reactHooks from "eslint-plugin-react-hooks";

const config = [
  ...baseConfig,
  reactHooks.configs.flat.recommended,
  nextPlugin.configs["core-web-vitals"],
];

export default config;
