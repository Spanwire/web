import prettier from "eslint-config-prettier/flat";
import jsdoc from "eslint-plugin-jsdoc";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import sonarjs from "eslint-plugin-sonarjs";
import { defineConfig, globalIgnores } from "eslint/config";
import { builtinRules } from "eslint/use-at-your-own-risk";
import tseslint from "typescript-eslint";

// The UI knows the hub only from its API (Spanwire ADR 0073, #316): no database client or query builder here.
const API_ONLY = "The UI knows the hub only from its API: use client/hub (ADR 0073).";
const DATABASE = [
  { name: "pg", message: API_ONLY },
  { name: "kysely", message: API_ONLY },
];

// Teamscale's rules for code (Spanwire ADR 0049): Teamscale is the source of truth, these mirror it so the findings show up here first.
// Teamscale's "Naming/JAVASCRIPT": a module-level constant that is not a function is UPPER_CASE.
// A tool's configuration file exports `config` (postcss.config.mjs), as its docs name it.
const NOT_A_CONSTANT_NAME = "/^(?![A-Z][_A-Z0-9]*$)(?!config$)/";
const FUNCTION = "/^(ArrowFunctionExpression|FunctionExpression)$/";
const MODULE_CONSTANT = `VariableDeclaration[kind="const"] > VariableDeclarator[id.type="Identifier"][id.name=${NOT_A_CONSTANT_NAME}]:not([init.type=${FUNCTION}])`;
// …and a module-level function held in a constant is named like a function.
const MODULE_FUNCTION = `VariableDeclaration > VariableDeclarator[id.type="Identifier"][id.name=/^(?![a-zA-Z][a-zA-Z0-9]*$)/][init.type=${FUNCTION}]`;
// Teamscale's "Metric Violations/LSL" is yellow above 30 lines and red above 75: the yellow line is this copy of max-lines-per-function.
const TEAMSCALE = { rules: { "method-length": builtinRules.get("max-lines-per-function") } };
const METHOD_LINES = { skipBlankLines: true, skipComments: true };
// Every file of code ESLint checks.
const ALL_CODE = "**/*.{ts,tsx,mjs}";

// What eslint-config-next gave while the pages were a Next.js app, without its Next.js rules: TypeScript's recommended rules, React's
// with the hooks', and its few accessibility checks.
const REACT = {
  files: [ALL_CODE],
  plugins: { react, "react-hooks": reactHooks, "jsx-a11y": jsxA11y },
  settings: { react: { version: "detect" } },
  rules: {
    ...react.configs.recommended.rules,
    ...reactHooks.configs.recommended.rules,
    "react/no-unknown-property": "off",
    "react/react-in-jsx-scope": "off",
    "react/prop-types": "off",
    "react/jsx-no-target-blank": "off",
    "jsx-a11y/alt-text": ["warn", { elements: ["img"], img: ["Image"] }],
    "jsx-a11y/aria-props": "warn",
    "jsx-a11y/aria-proptypes": "warn",
    "jsx-a11y/aria-unsupported-elements": "warn",
    "jsx-a11y/role-has-required-aria-props": "warn",
    "jsx-a11y/role-supports-aria-props": "warn",
  },
};

export default defineConfig([
  ...tseslint.configs.recommended,
  REACT,
  { files: [ALL_CODE], rules: { "no-restricted-imports": ["error", { paths: DATABASE }] } },
  // A stream goes through the hub client's follow() (client/hub.ts, ADR 0073), which in Spanwire's app is the app's transport, not EventSource.
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    rules: { "no-restricted-globals": ["error", { name: "EventSource", message: "Follow a stream with follow() from @/client/hub." }] },
  },
  // The UI logs nothing (#320): in Spanwire's app a local station's data is on the page, and must not end up in a log.
  { files: ["app/**/*.{ts,tsx}", "client/**/*.ts", "components/**/*.{ts,tsx}"], rules: { "no-console": "error" } },
  // Logic apart from markup (ADR 0073, #316): the hub client is used by .ts files (a page's hook), never by a component.
  {
    files: ["**/*.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: DATABASE,
          patterns: [
            { group: ["@/client/hub", "**/client/hub"], message: "Components only render: the hub client is called from the page's .ts hook (ADR 0073)." },
          ],
        },
      ],
    },
  },
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    rules: { "react/jsx-no-literals": ["error", { noStrings: false, ignoreProps: true, allowedStrings: ["·", ":", ".", "…", ","] }] },
  },
  {
    files: [ALL_CODE],
    plugins: { jsdoc, sonarjs, teamscale: TEAMSCALE },
    rules: {
      // Bad Practice/cqse-dont-use-ternary-operator: Teamscale flags nested ternaries.
      "no-nested-ternary": "error",
      // Naming/JAVASCRIPT: module constants UPPER_CASE; functions camelCase, or PascalCase for components and route handlers; locals and
      // parameters camelCase. A JSX component held in a local (shadcn's `Comp` for asChild) has to be capitalised.
      "no-restricted-syntax": [
        "error",
        { selector: `Program > ${MODULE_CONSTANT}`, message: "A module-level constant is UPPER_CASE (Teamscale naming)." },
        { selector: `Program > ExportNamedDeclaration > ${MODULE_CONSTANT}`, message: "A module-level constant is UPPER_CASE (Teamscale naming)." },
        { selector: `Program > ${MODULE_FUNCTION}`, message: "A function is camelCase, or PascalCase for a component (Teamscale naming)." },
        {
          selector: `Program > ExportNamedDeclaration > ${MODULE_FUNCTION}`,
          message: "A function is camelCase, or PascalCase for a component (Teamscale naming).",
        },
      ],
      "@typescript-eslint/naming-convention": [
        "error",
        { selector: "variable", modifiers: ["global"], format: null },
        { selector: "variable", format: ["camelCase"] },
        { selector: ["variable", "parameter"], filter: { regex: "^(Comp|Glyph)$", match: true }, format: ["PascalCase"] },
        { selector: "function", format: ["camelCase", "PascalCase"] },
        // An unused parameter a caller's signature dictates (a server action's previous state, a tool handler's input) starts with "_",
        // as Sonar's S1172 accepts.
        { selector: "parameter", format: ["camelCase"], leadingUnderscore: "allow" },
      ],
      // Comments/Missing Interface Comment: everything a module exports says what it is.
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: true,
          require: { FunctionDeclaration: true, ClassDeclaration: true },
          contexts: [
            "TSTypeAliasDeclaration",
            "TSInterfaceDeclaration",
            "TSEnumDeclaration",
            "Program > VariableDeclaration",
            "ExportNamedDeclaration > VariableDeclaration",
          ],
          checkConstructors: false,
          enableFixer: false,
        },
      ],
      // SonarLint S1172: every parameter is used, or named with a leading "_" when the signature is not ours to change.
      "@typescript-eslint/no-unused-vars": ["error", { args: "all", argsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
      // Teamscale's SonarLint findings.
      "sonarjs/no-wildcard-import": "error",
      "sonarjs/no-duplicate-string": "error",
      "sonarjs/no-inconsistent-returns": "error",
      "sonarjs/no-built-in-override": "error",
      "sonarjs/void-use": "error",
      "sonarjs/table-header": "error",
      "jsx-a11y/prefer-tag-over-role": "error",
      "jsx-a11y/heading-has-content": "error",
      // Metric Violations: method length (red above 75, yellow above 30), nesting depth above 3, files above 300 source lines.
      "max-lines-per-function": ["error", { max: 75, ...METHOD_LINES }],
      "teamscale/method-length": ["warn", { max: 30, ...METHOD_LINES }],
      "max-depth": ["error", 3],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      // Formatting/cqse-multiple-statements-per-line.
      "max-statements-per-line": ["error", { max: 1 }],
    },
  },
  // Last, so no ESLint rule argues with Prettier's layout.
  prettier,
  // After Prettier, which turns it off: Error-prone Practices/cqse-selection-and-iteration-compound-body wants braces on every body.
  { rules: { curly: ["error", "all"] } },
  globalIgnores(["dist/**", "dist-native/**", "brand/**", "test-results/**", "playwright-report/**", "coverage/**", "docs/**"]),
]);
