import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useTheme } from './components/ThemeSwitch';
import { StartScreen } from './features/app/StartScreen';
import { AppShell } from './features/app/AppShell';
import type { AppSession } from './features/session/session';

/** `?spike` still opens the Phase 0 sync spike, for comparison and its end-to-end test. */
const SpikePage = lazy(() => import('./features/spike/SpikePage').then((m) => ({ default: m.SpikePage })));
const SHOW_SPIKE = new URLSearchParams(window.location.search).has('spike');

export default function App() {
  const [theme, setTheme] = useTheme();
  const [session, setSession] = useState<AppSession>();
  const ref = useRef<AppSession | undefined>(undefined);
  ref.current = session;

  useEffect(() => {
    const save = () => void ref.current?.syncNow().catch(() => {});
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      void ref.current?.stop();
    };
  }, []);

  if (SHOW_SPIKE)
    return (
      <Suspense fallback={null}>
        <SpikePage />
      </Suspense>
    );
  if (!session) return <StartScreen onStarted={setSession} />;
  return (
    <AppShell
      session={session}
      theme={theme}
      onTheme={setTheme}
      onSignOut={() => {
        void session.stop();
        setSession(undefined);
      }}
    />
  );
}
