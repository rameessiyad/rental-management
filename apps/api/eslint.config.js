import base from "@rental/config/eslint";

export default [
  ...base,
  // Tests assert on raw JSON responses; typing every shape would add nothing.
  { files: ["tests/**"], rules: { "@typescript-eslint/no-explicit-any": "off" } },
];
