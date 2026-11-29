import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'supabase/functions', '.sr3-local']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    files: ['src/providers/*Provider.tsx', 'src/components/LrcPresentationCards.tsx', 'src/sections/FAQSection.tsx'],
    rules: {
      // Established mixed modules export context hooks or catalog helpers alongside components.
      'react-refresh/only-export-components': ['error', { allowExportNames: [
        'useAdminAuth', 'useAuth', 'useCart', 'useI18n', 'useUi', 'useUI', 'FAQ_ITEMS',
        'formatLrcEuro', 'lrcPresentationInquirySummary', 'lrcPresentationInquiryPath',
      ] }],
    },
  },
])
