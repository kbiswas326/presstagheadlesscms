'use client';
// Keeps a sidebar in view while the reader scrolls, on wide screens only.
// A short sidebar sticks under the header. A sidebar taller than the screen
// scrolls with the page until its end comes into view, then stays there, so
// nothing in it is ever out of reach. Phones show the sidebar as usual.
//
// Put it inside the sidebar column: the column stretches to the height of the
// main content, and this box moves within it.
import { useEffect, useRef, useState } from 'react';

const GAP = 16;

// Height of a header that stays on screen (sticky or fixed), if any.
function stuckHeaderHeight() {
  let h = 0;
  document.querySelectorAll('body nav, body header').forEach((el) => {
    const cs = getComputedStyle(el);
    if (cs.position !== 'sticky' && cs.position !== 'fixed') return;
    if (el.closest('[data-sticky-rail]')) return;
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.height < 240) h = Math.max(h, r.height);
  });
  return h;
}

export default function StickyRail({ children, className = '' }) {
  const ref = useRef(null);
  const [top, setTop] = useState(GAP);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const header = stuckHeaderHeight();
        const room = window.innerHeight - header - GAP * 2;
        const height = el.offsetHeight;
        setTop(height <= room ? header + GAP : window.innerHeight - height - GAP);
      });
    };
    update();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div ref={ref} data-sticky-rail="" className={`lg:sticky ${className}`} style={{ top }}>
      {children}
    </div>
  );
}
