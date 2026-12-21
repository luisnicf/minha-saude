/**
 * Resolve o modo de roteamento adequado para cada alvo de build:
 * - GitHub Pages (`mode === 'github-pages'`): usa HashRouter para evitar HTTP 404
 *   no recarregamento (F5) de rotas internas em hospedagem estática sob `/minha-saude/`.
 * - Build padrão, desenvolvimento local e Android (Capacitor): mantém BrowserRouter.
 */
export function shouldUseHashRouter(mode: string): boolean {
  return mode === 'github-pages';
}

export function normalizeRouterBase(baseUrl?: string): string | undefined {
  if (!baseUrl || baseUrl === '/') return undefined;
  return baseUrl.replace(/\/+$/, '');
}
