import { defineConfig, loadEnv } from 'vite';
import { jdSkuLookupPlugin } from './server/jd-sku-lookup.mjs';

export default defineConfig(({ mode }) => ({
  base: './',
  build: { sourcemap: false },
  plugins: [jdSkuLookupPlugin(loadEnv(mode, process.cwd(), 'JD_'))],
}));
