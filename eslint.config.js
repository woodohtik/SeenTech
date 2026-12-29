// seen-cto-sprint4-design-quality-task.md item 2 (CTO review section
// 6/9): the project's "lint" script was `tsc --noEmit` only -- no ESLint
// existed anywhere, so nothing caught stale closures, missing hook deps,
// or unused imports before they shipped. Flat config (ESLint 9) rather
// than .eslintrc, matching this project's ESM-only setup ("type":
// "module" in package.json).
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import fs from 'node:fs';

const SCREEN_CALLS = '/^(toastError|toastWarning|showError|setError)$/';
const RAW_FIELDS = '/^(message|error|details)$/';
const RAW_MESSAGE = 'An error\'s own text must not reach the screen: pass the error itself (toastError(err)) or use toUserError / explainOr / ownMessageOr (src/lib/userFacingError.ts).';
/** seen-friendly-errors-everywhere-task.md: e.message (or e.message || fallback) handed to a screen call. */
export const RAW_ERROR_TO_SCREEN = [
  { selector: `CallExpression[callee.name=${SCREEN_CALLS}] > MemberExpression.arguments[property.name=${RAW_FIELDS}]`, message: RAW_MESSAGE },
  { selector: `CallExpression[callee.name=${SCREEN_CALLS}] > LogicalExpression.arguments > MemberExpression.left[property.name=${RAW_FIELDS}]`, message: RAW_MESSAGE },
  { selector: `CallExpression[callee.name=${SCREEN_CALLS}] > ChainExpression.arguments > MemberExpression[property.name=${RAW_FIELDS}]`, message: RAW_MESSAGE },
  { selector: `CallExpression[callee.name=${SCREEN_CALLS}] > LogicalExpression.arguments > ChainExpression.left > MemberExpression[property.name=${RAW_FIELDS}]`, message: RAW_MESSAGE },
];

// seen-split-large-files-task.md, phase 0: a new file stays small. The files
// already over 400 lines are named in docs/refactor/size-budget.json and held
// there by a cap that only goes down (scripts/check-file-sizes.mjs, in CI);
// each leaves this exemption as it is split below 400.
// seen-order-speed-number-fields-task.md, phase 3: every number field is a NumberField
// (src/components/ui/NumberField.tsx). The browser's own number field drops Arabic digits,
// changes with the mouse wheel and keeps a 0 to delete. A chart's number axis is not a field.
const NUMBER_INPUTS = new Set(['input', 'Input', 'IconInput']);
const seenPlugin = {
  rules: {
    'no-number-input': {
      meta: { type: 'suggestion', messages: { use: 'Use NumberField (src/components/ui/NumberField.tsx), or IconInput\'s `number`, not type="number".' } },
      create(context) {
        return {
          JSXAttribute(node) {
            if (node.name.name !== 'type') return;
            const v = node.value;
            const text = v?.type === 'Literal' ? v.value
              : v?.type === 'JSXExpressionContainer' && v.expression.type === 'Literal' ? v.expression.value : null;
            if (text !== 'number') return;
            const el = node.parent.name;
            if (el?.type === 'JSXIdentifier' && NUMBER_INPUTS.has(el.name)) context.report({ node, messageId: 'use' });
          },
        };
      },
    },
  },
};

// seen-own-icons-task.md: the shapes every generated app repeats are not Seen's. Each has a meaning in the
// shop instead, drawn in design-system/icons (<Icon name="..."/>, src/components/ui/Icon.tsx).
const BANNED_ICON = (name, instead) => ({ name: 'lucide-react', importNames: [name], message: `${name}: not in Seen. Use ${instead} (seen-own-icons-task.md, design-system/DESIGN.md section 8).` });
export const BANNED_ICONS = [
  BANNED_ICON('Zap', '<Icon name="seen-button"/> for quick access, "alarm" for urgent, "seen-chalk" for test data, "printer" or "receipt" for printing'),
  BANNED_ICON('Sparkles', '"credit-card" for plans, "clipboard-check" for setup, Pencil for unsaved changes, Info for tips, SalemAvatar for the assistant'),
  BANNED_ICON('Sparkle', 'SalemAvatar for the assistant'),
  BANNED_ICON('Bot', 'SalemAvatar (or SalemMenuIcon in a menu)'),
  BANNED_ICON('Crown', '"file-invoice" for licences and plans, <VerticalIcon kind="best"/> for the best'),
  BANNED_ICON('Rocket', 'an icon with a meaning in the shop'),
  BANNED_ICON('Trophy', '<VerticalIcon kind="best"/>'),
  BANNED_ICON('PartyPopper', '<VerticalIcon kind="celebrate"/>'),
  BANNED_ICON('Lightbulb', '"ruler-measure" for a measurement hint, Info for a tip'),
  BANNED_ICON('Star', '"flag" for the main branch'),
  BANNED_ICON('Wand2', 'an icon with a meaning in the shop'),
  BANNED_ICON('DollarSign', '"seen-riyal" (RiyalIcon): money is in riyals'),
];

const SIZE_CAPPED = Object.keys(JSON.parse(fs.readFileSync(new URL('./docs/refactor/size-budget.json', import.meta.url), 'utf8')));

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'dist-customer/**',
      'android/**',
      'capacitor-customer/**',
      'graphify-out/**',
      'src/graphify-out/**',
      'blog-rebuild-output/**',
      'public/**',
      '.superpowers/**',
      'scripts/legacy-oneoff/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Off: checked by actually enabling it (not assumed) -- every real
      // finding (contexts/*.tsx, OnboardingTour.tsx, AuthContext.tsx, ~20
      // total) is the standard React Context pattern of exporting a
      // Provider component and its matching useX() hook from the same
      // file, which this codebase uses throughout contexts/ deliberately.
      // Flagging that isn't catching a bug, it's fighting an idiom.
      'react-refresh/only-export-components': 'off',
      // TypeScript's own noUnusedLocals (tsconfig) already covers this
      // more precisely (ignores destructured-but-unused, etc.); avoid a
      // second, noisier opinion on the same thing.
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // This codebase deliberately handles untyped Supabase RPC/webhook
      // payloads and third-party SDK callbacks as `any` in many places
      // (confirmed widespread, not a few spots) -- banning it outright
      // here would be hundreds of false-positive findings on day one,
      // not a real bug class. Left as a future tightening step once the
      // codebase has budget to type those boundaries properly.
      '@typescript-eslint/no-explicit-any': 'off',
      // Confirmed by reading every flagged site (not assumed): every one
      // is a deliberate best-effort fallback (JSON.parse of a legacy
      // encoding, Date parsing, localStorage access that can throw in
      // private browsing) -- the established pattern throughout this
      // codebase, not an accidentally-swallowed real error.
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Default ('any') flags `let { data, error } = ...` whenever ANY one
      // of the destructured names is never reassigned, even when another
      // one genuinely is (PinLogin.tsx:211 -- staffRow is reassigned a few
      // lines down, staffErr isn't) -- splitting into two statements just
      // to satisfy this is churn, not a clearer bug. 'all' only flags a
      // destructuring when every bound name could be const.
      'prefer-const': ['error', { destructuring: 'all' }],
      // Same: every flagged site is `cond ? sideEffectA() : sideEffectB();`
      // used as a terse if/else for a function call, both arms real
      // side effects -- not a forgotten expression. typescript-eslint's
      // recommended config swaps in its own version of this rule for
      // .ts/.tsx files, so the base-ESLint override above alone doesn't
      // reach it -- both need the same option.
      'no-unused-expressions': 'off',
      '@typescript-eslint/no-unused-expressions': ['error', { allowTernary: true }],
    },
  },
  {
    // seen-friendly-errors-everywhere-task.md: an error's own text never
    // reaches the screen. Pass the error itself (toastError(err)), or use
    // toUserError / explainOr / ownMessageOr from src/lib/userFacingError.ts.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/server/**', 'src/lib/userFacingError.ts', 'src/utils/authErrorUtils.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...RAW_ERROR_TO_SCREEN],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    plugins: { seen: seenPlugin },
    rules: { 'seen/no-number-input': 'error' }, // was 'warn' until none was left (the task: then an error)
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { paths: BANNED_ICONS }] },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'server.ts'],
    ignores: ['**/*.test.{ts,tsx}', ...SIZE_CAPPED],
    rules: {
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
);
