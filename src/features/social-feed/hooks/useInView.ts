import { useEffect, useRef, useState } from 'react';

export interface UseInViewOptions {
  rootMargin?: string;
  threshold?: number;
  /** Se déconnecte dès la première apparition (chargement paresseux unique). */
  once?: boolean;
}

/**
 * Observe la visibilité d'un élément. Sans IntersectionObserver (tests, vieux navigateurs),
 * l'élément est considéré visible pour ne jamais bloquer le rendu.
 */
export function useInView<T extends Element>({
  rootMargin = '0px',
  threshold = 0,
  once = false,
}: UseInViewOptions = {}) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
        if (entry.isIntersecting && once) observer.disconnect();
      },
      { rootMargin, threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin, threshold, once]);

  return { ref, inView };
}
