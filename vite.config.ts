import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { posix, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function collectRelativeFiles(dir: string, rootDir: string): string[] {
  const results: string[] = [];
  if (!existsSync(dir)) return results;

  for (const entry of readdirSync(dir)) {
    const fullPath = resolve(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectRelativeFiles(fullPath, rootDir));
    } else {
      const rel = relative(rootDir, fullPath).split('\\').join('/');
      if (rel === 'sw.js' || rel === '404.html') continue;
      results.push(rel);
    }
  }
  return results.sort();
}

function offlineServiceWorkerPlugin(): Plugin {
  let outDir = 'dist';

  return {
    name: 'minha-saude-offline-sw',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const absOutDir = resolve(outDir);
      const files = collectRelativeFiles(absOutDir, absOutDir);
      if (files.length === 0) return;

      const hash = createHash('sha256');
      for (const file of files) {
        const stat = statSync(resolve(absOutDir, file));
        hash.update(`${file}:${stat.size}:${Math.trunc(stat.mtimeMs)}\n`);
      }
      const version = hash.digest('hex').slice(0, 10);
      const cacheName = `minha-saude-shell-${version}`;

      const precacheList = ['./', ...files.map((f) => `./${posix.normalize(f)}`)];

      const swSource = `// Service Worker gerado automaticamente pelo build do Minha Saúde
const CACHE_NAME = ${JSON.stringify(cacheName)};
const CACHE_PREFIX = 'minha-saude-shell-';
const PRECACHE_PATHS = ${JSON.stringify(precacheList, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        const urls = PRECACHE_PATHS.map((p) => new URL(p, self.registration.scope).toString());
        return cache.addAll(urls);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scopeUrl = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  // Navegação SPA: tenta rede primeiro para pegar atualizações e cai no index.html em cache quando offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            const indexUrl = new URL('./index.html', self.registration.scope).toString();
            void caches.open(CACHE_NAME).then((cache) => cache.put(indexUrl, copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const indexUrl = new URL('./index.html', self.registration.scope).toString();
          return (
            (await cache.match(indexUrl)) ||
            (await cache.match(self.registration.scope)) ||
            Response.error()
          );
        })
    );
    return;
  }

  // Assets estáticos (JS, CSS, WASM, fontes, ícones): cache-first com fallback de rede
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
`;

      writeFileSync(resolve(absOutDir, 'sw.js'), swSource, 'utf-8');
    },
  };
}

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
      offlineServiceWorkerPlugin(),
      ...(isGitHubPages ? [githubPagesSpaFallbackPlugin()] : []),
    ],
    base,
  };
});
