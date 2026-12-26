import { useEffect, useRef, useState } from 'preact/hooks';

const MARGIN = '300px';

/** Stays true once near; true from the start without IntersectionObserver. */
export function useNearViewport<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: MARGIN },
    );
    observer.observe(ref.current as T);
    return () => observer.disconnect();
  }, [near]);
  return { ref, near };
}
