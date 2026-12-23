import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { TabKey } from '../types';

/**
 * Focus Mode (v3.0 Auto-Hide BottomNavBar)
 * ------------------------------------------------------------------
 * Any screen deep inside a tab can declare "I'm in a deep study session"
 * and the 4-tab bar hides. Requests are scoped to the tab that owns the
 * screen (App wraps every keep-alive tab in <FocusScope tab="...">), so a
 * hidden keep-alive tab that is still in "study" state never hides the bar
 * on another tab.
 *
 * Usage inside a screen/component:
 *   useFocusModeWhile(viewMode === 'study', () => setViewMode('roadmap'));
 *   // 2nd arg (optional) = what Android Back should do to exit focus mode.
 *
 * Imperative alternative:
 *   const { setFocusMode } = useFocusMode();
 *   setFocusMode(true);  ...  setFocusMode(false);
 */

interface FocusEntry {
  id: number;
  tab: TabKey | null;
  onExit?: () => void;
}

interface FocusRegistry {
  upsert: (entry: FocusEntry) => void;
  remove: (id: number) => void;
  /** Entries for current tab (latest last) */
  entriesForTab: (tab: TabKey) => FocusEntry[];
  version: number;
}

const FocusRegistryContext = createContext<FocusRegistry | null>(null);
const FocusScopeContext = createContext<TabKey | null>(null);

let nextFocusId = 1;

export function FocusModeProvider({ children }: { children: React.ReactNode }) {
  const entriesRef = useRef<Map<number, FocusEntry>>(new Map());
  const [version, setVersion] = useState(0);

  const upsert = useCallback((entry: FocusEntry) => {
    const prev = entriesRef.current.get(entry.id);
    entriesRef.current.set(entry.id, entry);
    if (!prev || prev.tab !== entry.tab) setVersion((v) => v + 1);
  }, []);

  const remove = useCallback((id: number) => {
    if (entriesRef.current.delete(id)) setVersion((v) => v + 1);
  }, []);

  const entriesForTab = useCallback(
    (tab: TabKey) =>
      Array.from(entriesRef.current.values()).filter(
        (e) => e.tab === null || e.tab === tab
      ),
    []
  );

  const value = useMemo(
    () => ({ upsert, remove, entriesForTab, version }),
    [upsert, remove, entriesForTab, version]
  );

  return (
    <FocusRegistryContext.Provider value={value}>
      {children}
    </FocusRegistryContext.Provider>
  );
}

/** App-internal: marks which tab a subtree belongs to. */
export function FocusScope({
  tab,
  children,
}: {
  tab: TabKey;
  children: React.ReactNode;
}) {
  return (
    <FocusScopeContext.Provider value={tab}>{children}</FocusScopeContext.Provider>
  );
}

/**
 * Declarative: hide the bottom tab bar while `active` is true.
 * `onExit` (optional) is invoked on Android hardware Back while focused.
 */
export function useFocusModeWhile(active: boolean, onExit?: () => void) {
  const registry = useContext(FocusRegistryContext);
  const scopeTab = useContext(FocusScopeContext);
  const [id] = useState(() => nextFocusId++);
  const onExitRef = useRef(onExit);
  React.useLayoutEffect(() => { onExitRef.current = onExit; });

  useEffect(() => {
    if (!registry) return;
    if (active) {
      registry.upsert({
        id,
        tab: scopeTab,
        onExit: () => onExitRef.current?.(),
      });
    } else {
      registry.remove(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, scopeTab, registry?.upsert, registry?.remove]);

  useEffect(() => {
    return () => registry?.remove(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry?.remove]);
}

/**
 * Imperative: { isFocusMode, setFocusMode(boolean) }.
 * isFocusMode reflects this component's own request.
 */
export function useFocusMode(onExit?: () => void) {
  const [isFocusMode, setFocusMode] = useState(false);
  useFocusModeWhile(isFocusMode, onExit);
  return { isFocusMode, setFocusMode };
}

/** App-internal: is focus mode requested for the given tab? */
export function useFocusEntriesForTab(tab: TabKey) {
  const registry = useContext(FocusRegistryContext);
  // version dependency makes this re-evaluate on every registry change
  return useMemo(
    () => (registry ? registry.entriesForTab(tab) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [registry?.version, tab]
  );
}
