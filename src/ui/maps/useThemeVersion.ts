import { useEffect, useState } from 'preact/hooks';

/** A number that goes up each time the colours of the page may have changed: the theme, the system scheme, or the fonts once loaded. */
export function useThemeVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((count) => count + 1);
    const observer = new MutationObserver(bump);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', bump);
    let open = true;
    document.fonts?.ready.then(() => open && bump());
    return () => {
      open = false;
      observer.disconnect();
      scheme.removeEventListener('change', bump);
    };
  }, []);
  return version;
}
