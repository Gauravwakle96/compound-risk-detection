import { useCallback, useEffect, useState } from 'react';

export function parseRoute(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/') {
    return { view: 'overview', alertId: null, path: '/' };
  }
  if (clean === '/risk-intelligence') return { view: 'risk-intelligence', alertId: null, path: clean };
  if (clean === '/facility') return { view: 'facility', alertId: null, path: clean };
  if (clean === '/analytics') return { view: 'analytics', alertId: null, path: clean };
  if (clean === '/reports') return { view: 'reports', alertId: null, path: clean };
  if (clean === '/demo') return { view: 'demo', alertId: null, path: clean };
  if (clean === '/simulator') {
    return { view: 'simulator', alertId: null, path: '/simulator' };
  }
  if (clean === '/incidents') {
    return { view: 'incidents', alertId: null, path: '/incidents' };
  }
  if (clean.startsWith('/incidents/')) {
    const alertId = decodeURIComponent(clean.slice('/incidents/'.length));
    return { view: 'incidents', alertId: alertId || null, path: clean };
  }
  return { view: 'overview', alertId: null, path: '/' };
}

export function useRoute(initialPath) {
  const [route, setRoute] = useState(() => {
    if (initialPath) return parseRoute(initialPath);
    if (typeof window !== 'undefined') {
      return parseRoute(window.location.pathname);
    }
    return parseRoute('/');
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handlePopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((to) => {
    const next = parseRoute(to);
    if (typeof window !== 'undefined' && window.location.pathname !== next.path) {
      window.history.pushState({}, '', next.path);
    }
    setRoute(next);
  }, []);

  return { route, navigate };
}
