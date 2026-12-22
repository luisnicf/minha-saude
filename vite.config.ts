import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  readFileSync,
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

export function createOfflineServiceWorkerSource(
  cacheName: string,
  precachePaths: string[]
): string {
  return `// Service Worker gerado automaticamente pelo build do Minha Saúde
const CACHE_NAME = ${JSON.stringify(cacheName)};
const CACHE_PREFIX = 'minha-saude-shell-';
const PRECACHE_PATHS = ${JSON.stringify(precachePaths, null, 2)};
const CRITICAL_OPERATION_LOCK =
  'minha-saude:critical-service-worker:' +
  new URL(self.registration.scope).pathname;
let releaseActivationLock = null;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        const urls = PRECACHE_PATHS.map((p) => new URL(p, self.registration.scope).toString());
        return cache.addAll(urls);
      })
      .catch((error) =>
        caches.delete(CACHE_NAME).then(() => {
          throw error;
        })
      )
      .then(() => {
        // A primeira instalação pode assumir o controle; atualizações aguardam consentimento.
        if (!self.registration.active) {
          return self.skipWaiting();
        }
        return undefined;
      })
  );
});

self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'SKIP_WAITING_WITH_LOCK') return;

  event.waitUntil(
    (async () => {
      const locks = self.navigator && self.navigator.locks;
      if (!locks || typeof locks.request !== 'function') {
        event.source?.postMessage({
          type: 'UPDATE_DEFERRED',
          reason: 'coordination-unavailable',
          scope: new URL(self.registration.scope).pathname,
        });
        return;
      }

      let lockAcquired = false;
      let finishActivation;
      const activation = new Promise((resolve) => {
        finishActivation = resolve;
      });

      try {
        await locks.request(
          CRITICAL_OPERATION_LOCK,
          { ifAvailable: true },
          async (lock) => {
            if (!lock) return;
            lockAcquired = true;
            releaseActivationLock = finishActivation;
            await self.skipWaiting();
            await activation;
          }
        );
        if (!lockAcquired) {
          event.source?.postMessage({
            type: 'UPDATE_DEFERRED',
            reason: 'critical-operation-active',
            scope: new URL(self.registration.scope).pathname,
          });
        }
      } catch (error) {
        finishActivation();
        releaseActivationLock = null;
        console.error('Não foi possível coordenar a ativação do aplicativo:', error);
        event.source?.postMessage({
          type: 'UPDATE_DEFERRED',
          reason: 'activation-failed',
          scope: new URL(self.registration.scope).pathname,
        });
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.claim().finally(() => {
      releaseActivationLock?.();
      releaseActivationLock = null;
    })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scopeUrl = new URL(self.registration.scope);
  if (!url.pathname.startsWith(scopeUrl.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches
        .open(CACHE_NAME)
        .then((cache) =>
          cache.match(new URL('./index.html', self.registration.scope).toString())
        )
        .then((shell) => shell ?? Response.error())
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (currentCache) => {
      const current = await currentCache.match(request);
      if (current) return current;

      // Preserva chunks de abas antigas, sem misturar HTML de versões diferentes.
      const cacheNames = await caches.keys();
      for (const name of cacheNames) {
        if (!name.startsWith(CACHE_PREFIX) || name === CACHE_NAME) continue;
        const previous = await (await caches.open(name)).match(request);
        if (previous) return previous;
      }
      return fetch(request);
    })
  );
});
`;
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
        hash.update(`${file}:`);
        hash.update(readFileSync(resolve(absOutDir, file)));
        hash.update('\n');
      }
      const precacheList = ['./', ...files.map((f) => `./${posix.normalize(f)}`)];
      hash.update(
        createOfflineServiceWorkerSource('__CACHE_NAME__', precacheList)
      );
      const version = hash.digest('hex').slice(0, 10);
      const cacheName = `minha-saude-shell-${version}`;

      const swSource = createOfflineServiceWorkerSource(cacheName, precacheList);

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

export function resolveVendorChunkName(id: string): string | undefined {
  const normalized = id.replace(/\\/g, '/');
  if (!normalized.includes('/node_modules/')) return undefined;
  if (
    normalized.includes('/node_modules/react/') ||
    normalized.includes('/node_modules/react-dom/') ||
    normalized.includes('/node_modules/scheduler/')
  ) {
    return 'vendor-react';
  }
  if (
    normalized.includes('/node_modules/react-router/') ||
    normalized.includes('/node_modules/react-router-dom/')
  ) {
    return 'vendor-router';
  }
  if (normalized.includes('/node_modules/date-fns/')) {
    return 'vendor-dates';
  }
  if (normalized.includes('/node_modules/lucide-react/')) {
    return 'vendor-icons';
  }
  if (normalized.includes('/node_modules/sql.js/')) {
    return 'vendor-sql';
  }
  return undefined;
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
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-router',
                test: /node_modules[\\/]react-router(-dom)?[\\/]/,
                priority: 25,
              },
              {
                name: 'vendor-dates',
                test: /node_modules[\\/]date-fns[\\/]/,
                priority: 20,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 15,
              },
              {
                name: 'vendor-sql',
                test: /node_modules[\\/]sql\.js[\\/]/,
                priority: 10,
              },
            ],
          },
        },
      },
    },
    base,
  };
});
