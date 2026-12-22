import { useEffect, useRef, useState } from 'preact/hooks';

/** Whether any of the element is on the screen now; with no IntersectionObserver it always is. */
export function useOnScreen<T extends Element>() {
  const ref = useRef<T>(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) =>
      setOnScreen((entries.at(-1) as IntersectionObserverEntry).isIntersecting),
    );
    observer.observe(ref.current as T);
    return () => observer.disconnect();
  }, []);
  return { ref, onScreen };
}
