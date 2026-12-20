/**
 * Lightweight client-side route navigation helper compatible with Vite & Vercel SPA rewrites.
 */
export function navigateToPath(path) {
  if (typeof window === 'undefined') return;
  const target = path.startsWith('/') ? path : `/${path}`;
  if (window.location.pathname !== target) {
    window.history.pushState({}, '', target);
  }
  window.dispatchEvent(new CustomEvent('getit:navigate', { detail: { path: target } }));
}
