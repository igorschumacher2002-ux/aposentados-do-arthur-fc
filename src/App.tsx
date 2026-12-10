import { Component, useEffect, type ReactNode } from 'react';
import { AccessGate, ClubGate } from './components/AccessGate';
import { AppShell } from './components/AppShell';
import { BallIcon, ConfirmHost, ToastHost } from './components/ui';
import { useRoute } from './lib/router';
import { Dashboard } from './pages/Dashboard';
import { Draw } from './pages/Draw';
import { Finance } from './pages/Finance';
import { History } from './pages/History';
import { NewMatch } from './pages/NewMatch';
import { Players } from './pages/Players';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { useAppStore } from './store/useAppStore';

const PAGES = { inicio: Dashboard, jogadores: Players, partida: NewMatch, sorteio: Draw, historico: History, ajustes: Settings, perfil: Profile, financeiro: Finance };

class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-3 p-8 text-center">
        <h2 className="text-2xl font-bold uppercase">Algo deu errado nesta tela</h2>
        <p className="text-muted">Seus dados continuam salvos. Recarregue a página para continuar.</p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>
          Recarregar
        </button>
      </div>
    );
  }
}

export function App() {
  const route = useRoute();
  const ready = useAppStore((s) => s.ready);
  const theme = useAppStore((s) => s.settings.theme);
  const init = useAppStore((s) => s.init);
  const session = useAppStore((s) => s.session);
  const needClubKey = useAppStore((s) => s.needClubKey);

  useEffect(() => {
    void init();
  }, [init]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-muted" role="status">
        <BallIcon size={44} className="anim-spin text-accent" />
        Carregando…
      </div>
    );
  }

  if (needClubKey) {
    return (
      <>
        <ClubGate />
        <ToastHost />
      </>
    );
  }

  if (!session) {
    return (
      <>
        <AccessGate />
        <ToastHost />
      </>
    );
  }

  const Page = PAGES[route];
  return (
    <>
      <AppShell route={route}>
        <ErrorBoundary key={route}>
          <Page />
        </ErrorBoundary>
      </AppShell>
      <ToastHost />
      <ConfirmHost />
    </>
  );
}
