import { useCallback, useMemo, useSyncExternalStore } from "react";

export function useMediaQuery(query) {
  const media = useMemo(() => window.matchMedia(query), [query]);
  const subscribe = useCallback((onChange) => {
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [media]);

  return useSyncExternalStore(subscribe, () => media.matches);
}
