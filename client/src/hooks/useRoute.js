import { useCallback, useEffect, useState } from 'react';

export function parseRoute(pathname) {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/';
  if (clean === '/') {
    return { view: 'overview', alertId: null, path: '/' };
  }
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
