import { useEffect, useState, type RefObject } from 'react';

/** True once the element is on screen or close to it. */
export function useNear(box: RefObject<HTMLElement | null>): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setNear(entries.at(-1)!.isIntersecting), {
      rootMargin: '600px',
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [box]);
  return near;
}
