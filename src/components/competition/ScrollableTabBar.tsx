import { useCallback, useEffect, useState, type ReactNode, type RefObject } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Horizontally scrollable tab row with a visible scroll track and edge arrows,
 * so people can see that more tabs exist beyond the screen edge.
 */
export function ScrollableTabBar({ navRef, children, className }: {
  navRef: RefObject<HTMLDivElement>;
  children: ReactNode;
  className?: string;
}) {
  const [state, setState] = useState({ overflow: false, start: 0, size: 1, atStart: true, atEnd: true });

  const measure = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setState({
      overflow: max > 2,
      start: el.scrollWidth ? el.scrollLeft / el.scrollWidth : 0,
      size: el.scrollWidth ? el.clientWidth / el.scrollWidth : 1,
      atStart: el.scrollLeft <= 2,
      atEnd: el.scrollLeft >= max - 2,
    });
  }, [navRef]);

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => { el.removeEventListener("scroll", measure); ro.disconnect(); };
  }, [navRef, measure]);

  const nudge = (dir: 1 | -1) => navRef.current?.scrollBy({ left: dir * navRef.current.clientWidth * 0.6, behavior: "smooth" });

  return (
    <div className={cn("relative", className)}>
      <div ref={navRef} className="overflow-x-auto scrollbar-hide scroll-px-10 overscroll-x-contain">
        {children}
      </div>
      {state.overflow && !state.atStart && (
        <button type="button" aria-label="Scroll tabs left" onClick={() => nudge(-1)}
          className="absolute left-0 top-0 bottom-2 w-10 flex items-center justify-start pl-1 bg-gradient-to-r from-background via-background/80 to-transparent text-foreground">
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {state.overflow && !state.atEnd && (
        <button type="button" aria-label="Scroll tabs right" onClick={() => nudge(1)}
          className="absolute right-0 top-0 bottom-2 w-10 flex items-center justify-end pr-1 bg-gradient-to-l from-background via-background/80 to-transparent text-foreground">
          <ChevronRight className="h-5 w-5 animate-pulse" />
        </button>
      )}
      {state.overflow && (
        <div className="mt-2 h-1 rounded-full bg-muted overflow-hidden" aria-hidden="true" data-testid="tab-scroll-indicator">
          <div className="h-full rounded-full bg-primary transition-[margin,width] duration-150"
            style={{ width: `${state.size * 100}%`, marginLeft: `${state.start * 100}%` }} />
        </div>
      )}
    </div>
  );
}
