import { useEffect, useRef, useState } from 'react';

/** True once the element has come near the viewport (and stays true): for lazy loading. */
export function useInView<T extends Element>(rootMargin = '200px') {
  const ref = useRef<T>(null);
  // Without IntersectionObserver (very old browsers, tests) everything counts as visible.
  const [inView, setInView] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [inView, rootMargin]);

  return { ref, inView };
}
