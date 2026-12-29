import { useEffect, useState } from 'react';
import type { Workspace, WorkspaceSnapshot } from './workspace';

/** The notebook tree as plain data, refreshed after every local or remote change. */
export function useWorkspace(ws: Workspace): WorkspaceSnapshot {
  const [snap, setSnap] = useState(() => ws.snapshot());
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSnap(ws.snapshot()));
    };
    update();
    const off = ws.observe(update);
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  }, [ws]);
  return snap;
}
