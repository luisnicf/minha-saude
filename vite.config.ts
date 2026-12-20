import { copyFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function githubPagesSpaFallbackPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'github-pages-spa-fallback',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const indexPath = resolve(outDir, 'index.html');
      const notFoundPath = resolve(outDir, '404.html');
      if (existsSync(indexPath)) {
        copyFileSync(indexPath, notFoundPath);
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const isGitHubPages =
    mode === 'github-pages' || process.env.DEPLOY_TARGET === 'github-pages';
  const base =
    process.env.VITE_BASE_PATH ?? (isGitHubPages ? '/minha-saude/' : '/');

  return {
    plugins: [
      react(),
      ...(isGitHubPages ? [githubPagesSpaFallbackPlugin()] : []),
    ],
    base,
  };
});
