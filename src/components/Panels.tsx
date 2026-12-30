"use client";

/**
 * Resizable three-pane layout matching the original react-resizable-panels API:
 *   <PanelGroup direction="horizontal">
 *     <Panel defaultSize={30} minSize={22} maxSize={42}>…</Panel>
 *     <PanelResizeHandle>…</PanelResizeHandle>
 *     <Panel defaultSize={38} minSize={26} maxSize={50}>…</Panel>
 *     <PanelResizeHandle>…</PanelResizeHandle>
 *     <Panel defaultSize={32} minSize={24} maxSize={46}>…</Panel>
 *   </PanelGroup>
 */
import {
  Children,
  useEffect,
  useMemo,
  useRef,
  useState,
  isValidElement,
  type ReactNode,
} from "react";

/* ---------- public prop interfaces ---------- */

interface PanelGroupProps {
  direction?: "horizontal" | "vertical";
  autoSaveId?: string;
  className?: string;
  children: ReactNode;
}

interface PanelProps {
  defaultSize: number;
  minSize?: number;
  maxSize?: number;
  className?: string;
  children: ReactNode;
}

interface HandleProps {
  className?: string;
  children?: ReactNode;
}

/* ---------- internal types ---------- */

interface PaneConfig {
  defaultSize: number;
  minSize: number;
  maxSize: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

/* ================================================================ */
/*  PanelGroup                                                       */
/* ================================================================ */

export function PanelGroup({
  autoSaveId,
  className = "",
  children,
}: PanelGroupProps) {
  /* ---- 1. Walk children to discover panel configs ---- */
  const configs = useMemo<PaneConfig[]>(() => {
    const out: PaneConfig[] = [];
    Children.forEach(children, (child) => {
      if (
        isValidElement<PanelProps>(child) &&
        (child.type as { displayName?: string }).displayName === "ClausePanel"
      ) {
        out.push({
          defaultSize: child.props.defaultSize,
          minSize: child.props.minSize ?? 10,
          maxSize: child.props.maxSize ?? 80,
        });
      }
    });
    return out;
  }, [children]);

  /* ---- 2. Normalise sizes so they always sum to 100 ---- */
  const normaliseSizes = (raw: PaneConfig[]): number[] => {
    const total = raw.reduce((s, c) => s + c.defaultSize, 0) || 100;
    return raw.map((c) => (c.defaultSize / total) * 100);
  };

  const [sizes, setSizes] = useState<number[]>(() => normaliseSizes(configs));

  // Keep in sync if configs change (e.g. hot reload)
  useEffect(() => {
    if (sizes.length !== configs.length) setSizes(normaliseSizes(configs));
  }, [configs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- 3. Persist / restore from localStorage ---- */
  useEffect(() => {
    if (!autoSaveId) return;
    try {
      const raw = localStorage.getItem(autoSaveId);
      if (!raw) return;
      const parsed = JSON.parse(raw) as number[];
      if (Array.isArray(parsed) && parsed.length === configs.length) {
        const total = parsed.reduce((a, b) => a + b, 0);
        if (total > 90 && total < 110) setSizes(parsed);
      }
    } catch {
      /* ignore */
    }
  }, [autoSaveId]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = (next: number[]) => {
    if (!autoSaveId) return;
    try {
      localStorage.setItem(autoSaveId, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const update = (next: number[]) => {
    setSizes(next);
    persist(next);
  };

  /* ---- 4. Drag logic ---- */
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    handleIdx: number;
    startX: number;
    startSizes: number[];
    containerWidth: number;
  } | null>(null);

  const beginDrag = (handleIdx: number, clientX: number) => {
    const w = containerRef.current?.getBoundingClientRect().width ?? 1000;
    dragRef.current = {
      handleIdx,
      startX: clientX,
      startSizes: [...sizes],
      containerWidth: w,
    };
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const left = d.handleIdx;
      const right = d.handleIdx + 1;
      const lc = configs[left];
      const rc = configs[right];
      if (!lc || !rc) return;

      const deltaPct =
        ((e.clientX - d.startX) / d.containerWidth) * 100;
      let newLeft = clamp(d.startSizes[left] + deltaPct, lc.minSize, lc.maxSize);
      let newRight = clamp(
        d.startSizes[right] - deltaPct,
        rc.minSize,
        rc.maxSize,
      );
      // ensure the pair stays at the same combined width
      const combined = d.startSizes[left] + d.startSizes[right];
      if (newLeft + newRight > combined) {
        const excess = newLeft + newRight - combined;
        newRight -= excess;
      } else if (newLeft + newRight < combined) {
        const deficit = combined - (newLeft + newRight);
        newRight += deficit;
      }
      newLeft = clamp(newLeft, lc.minSize, lc.maxSize);
      newRight = clamp(newRight, rc.minSize, rc.maxSize);

      const next = [...d.startSizes];
      next[left] = newLeft;
      next[right] = newRight;
      update(next);
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }); // intentionally re-registers each render to capture latest `sizes`

  /* ---- 5. Build a flat list of rendered children ---- */
  // We need to pair each panel with its size and each handle with its index.
  let panelIdx = 0;
  const elements: ReactNode[] = [];

  Children.forEach(children, (child, i) => {
    if (!isValidElement(child)) return;

    const dn = (child.type as { displayName?: string }).displayName;

    if (dn === "ClausePanel") {
      const k = panelIdx++;
      const pct = sizes[k] ?? 33;
      elements.push(
        <div
          key={`panel-${i}`}
          style={{
            width: `${pct}%`,
            minWidth: 0,
            minHeight: 0,
            flexShrink: 0,
            flexGrow: 0,
          }}
          className="h-full"
        >
          {child}
        </div>,
      );
    } else if (dn === "ClauseHandle") {
      const hIdx = panelIdx - 1; // which handle is this (0-based)
      elements.push(
        <div
          key={`handle-${i}`}
          role="separator"
          aria-orientation="vertical"
          tabIndex={0}
          style={{ touchAction: "none", flexShrink: 0 }}
          onPointerDown={(e) => {
            e.preventDefault();
            beginDrag(hIdx, e.clientX);
          }}
          onKeyDown={(e) => {
            const step = 2;
            const left = hIdx;
            const right = hIdx + 1;
            const lc = configs[left];
            const rc = configs[right];
            if (!lc || !rc) return;
            let delta = 0;
            if (e.key === "ArrowLeft") delta = -step;
            else if (e.key === "ArrowRight") delta = step;
            else return;
            e.preventDefault();
            const next = [...sizes];
            next[left] = clamp(sizes[left] + delta, lc.minSize, lc.maxSize);
            next[right] = clamp(
              sizes[right] - delta,
              rc.minSize,
              rc.maxSize,
            );
            update(next);
          }}
          className={(child.props as HandleProps).className ?? ""}
        >
          {(child.props as HandleProps).children ?? null}
        </div>,
      );
    }
  });

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        display: "flex",
        flexDirection: "row",
        height: "100%",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      {elements}
    </div>
  );
}

/* ================================================================ */
/*  Panel                                                            */
/* ================================================================ */

function Panel({ children }: PanelProps) {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      {children}
    </div>
  );
}
Panel.displayName = "ClausePanel";

/* ================================================================ */
/*  PanelResizeHandle                                                */
/* ================================================================ */

function PanelResizeHandle({ children, className = "" }: HandleProps) {
  return <div className={className}>{children}</div>;
}
PanelResizeHandle.displayName = "ClauseHandle";

export { Panel, PanelResizeHandle };
