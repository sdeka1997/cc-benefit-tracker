import { Children, isValidElement, useLayoutEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/** Independent column flow, with the same DOM/keyboard order at every width. */
export function IndependentCardGrid({ children, gap = 20 }: { children: ReactNode; gap?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const cells = Array.from(grid.children) as HTMLElement[];
    const mobile = window.matchMedia('(max-width: 800px)');
    const measure = () => {
      for (const cell of cells) {
        const card = cell.firstElementChild;
        const span = !mobile.matches && card ? `span ${Math.ceil(card.getBoundingClientRect().height) + gap}` : '';
        if (cell.style.gridRowEnd !== span) cell.style.gridRowEnd = span;
      }
    };
    measure();
    const observer = new window.ResizeObserver(measure);
    cells.forEach(cell => { if (cell.firstElementChild) observer.observe(cell.firstElementChild); });
    mobile.addEventListener('change', measure);
    return () => { observer.disconnect(); mobile.removeEventListener('change', measure); };
  }, [children, gap]);
  return <div className="independent-card-grid" ref={ref} style={{ '--card-grid-gap': `${gap}px` } as CSSProperties}>{Children.map(children, child => isValidElement(child) ? <div className="independent-card-grid-cell" key={child.key}>{child}</div> : null)}</div>;
}
