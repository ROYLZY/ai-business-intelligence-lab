import { defineConfig, loadEnv } from 'vite';
import { geminiCounterMovePlugin } from './server/gemini-countermove.mjs';

export default defineConfig(({ mode }) => ({
  base: './',
  build: { sourcemap: false },
  plugins: [geminiCounterMovePlugin(loadEnv(mode, process.cwd(), 'GEMINI_'))],
}));
