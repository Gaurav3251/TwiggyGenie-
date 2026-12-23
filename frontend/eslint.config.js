import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist"] },
  ...tseslint.configs.recommended,
  {
    // A feature may use lib, components, config and types, but not another feature. Pages in app/ combine them.
    files: ["src/features/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["@/features/*", "@/app/*", "../../*"] }],
    },
  },
);
