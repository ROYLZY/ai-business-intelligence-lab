import { defineConfig, loadEnv } from 'vite';
import { geminiLexiconPlugin } from './server/gemini-lexicon.mjs';
import { jdSkuLookupPlugin } from './server/jd-sku-lookup.mjs';

export default defineConfig(({ mode }) => ({
  base: './',
  build: { sourcemap: false },
  plugins: [
    jdSkuLookupPlugin(loadEnv(mode, process.cwd(), 'JD_')),
    geminiLexiconPlugin(loadEnv(mode, process.cwd(), 'GEMINI_')),
  ],
}));
