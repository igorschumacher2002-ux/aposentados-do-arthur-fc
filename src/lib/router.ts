import { useEffect, useState } from 'react';

export const ROUTES = ['inicio', 'jogadores', 'partida', 'sorteio', 'historico', 'ajustes', 'perfil', 'financeiro'] as const;
export type Route = (typeof ROUTES)[number];

const parse = (): Route => {
  const h = window.location.hash.replace(/^#\/?/, '');
  return (ROUTES as readonly string[]).includes(h) ? (h as Route) : 'inicio';
};

export function navigate(route: Route) {
  if (parse() === route) return;
  window.location.hash = route;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const on = () => {
      setRoute(parse());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
