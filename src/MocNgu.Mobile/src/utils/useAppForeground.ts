import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

export function useAppForeground() {
  const [foreground, setForeground] = useState(() => (AppState.currentState == null || AppState.currentState === 'active') &&
    (Platform.OS !== 'web' || typeof document === 'undefined' || !document.hidden));
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const changed = () => setForeground(!document.hidden);
      document.addEventListener('visibilitychange', changed);
      return () => document.removeEventListener('visibilitychange', changed);
    }
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  return foreground;
}
