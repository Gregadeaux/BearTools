import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

const MAX_ZOOM = 30;
const STEP = 1.5;

type Box = { x: number; y: number; width: number; height: number };
/** The corner that shows, in the drawing's own units. */
type View = { zoom: number; x: number; y: number };

/**
 * Zooming and moving a drawing by changing its viewBox, so lines and text stay
 * sharp. `full` is all of it. Places are shares of the picture, from 0 to 1.
 */
export function useZoom(full: Box) {
  const { x: left, y: top, width, height } = full;
  const [view, setView] = useState<View>({ zoom: 1, x: left, y: top });
  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { u: number; v: number }>());

  /** Changes the view, but never past the edges of the drawing. */
  const change = (next: (view: View) => View) =>
    setView((now) => {
      const { zoom, x, y } = next(now);
      const inside = (value: number, start: number, size: number) =>
        Math.min(start + size - size / zoom, Math.max(start, value));
      return { zoom, x: inside(x, left, width), y: inside(y, top, height) };
    });

  const zoomBy = (factor: number, u = 0.5, v = 0.5) =>
    change(({ zoom, x, y }) => {
      const next = Math.min(MAX_ZOOM, Math.max(1, zoom * factor));
      // What is under the pointer stays there.
      return { zoom: next, x: x + u * width * (1 / zoom - 1 / next), y: y + v * height * (1 / zoom - 1 / next) };
    });

  const moveBy = (du: number, dv: number) =>
    change(({ zoom, x, y }) => ({ zoom, x: x + (du * width) / zoom, y: y + (dv * height) / zoom }));

  const place = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const box = frame.current!.getBoundingClientRect();
    // The drawing is centred if the frame has another shape.
    const scale = Math.min(box.width / width, box.height / height);
    return {
      u: (clientX - box.left - (box.width - width * scale) / 2) / (width * scale),
      v: (clientY - box.top - (box.height - height * scale) / 2) / (height * scale),
    };
  };

  const onWheel = (event: WheelEvent) => {
    // A plain scroll moves the page. Pinching on a touchpad counts as Ctrl.
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const { u, v } = place(event);
    const pixels = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    zoomBy(Math.exp(-Math.max(-60, Math.min(60, pixels)) * 0.008), u, v);
  };
  const wheel = useRef(onWheel);
  useEffect(() => {
    wheel.current = onWheel;
  });
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const listen = (event: WheelEvent) => wheel.current(event);
    // React's own wheel handler can't stop the browser from zooming the page.
    element.addEventListener("wheel", listen, { passive: false });
    // Two fingers zoom the picture. Without this, a phone scrolls the page with them.
    const pinch = (event: TouchEvent) => {
      if (event.touches.length > 1 && event.cancelable) event.preventDefault();
    };
    element.addEventListener("touchstart", pinch, { passive: false });
    element.addEventListener("touchmove", pinch, { passive: false });
    return () => {
      element.removeEventListener("wheel", listen);
      element.removeEventListener("touchstart", pinch);
      element.removeEventListener("touchmove", pinch);
    };
  }, []);

  const zoomed = view.zoom > 1.001;
  const release = ({ pointerId }: PointerEvent) => {
    pointers.current.delete(pointerId);
  };

  return {
    zoom: view.zoom,
    zoomed,
    canZoomIn: view.zoom < MAX_ZOOM,
    viewBox: `${view.x} ${view.y} ${width / view.zoom} ${height / view.zoom}`,
    zoomIn: () => zoomBy(STEP),
    zoomOut: () => zoomBy(1 / STEP),
    reset: () => change(() => ({ zoom: 1, x: left, y: top })),
    frame: {
      ref: frame,
      // One finger scrolls the page until there is something to move around in.
      style: { touchAction: zoomed ? "none" : "pan-x pan-y" },
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (event.button !== 0) return;
        pointers.current.set(event.pointerId, place(event));
        if (zoomed || pointers.current.size > 1) event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        const before = pointers.current.get(event.pointerId);
        if (!before) return;
        const now = place(event);
        pointers.current.set(event.pointerId, now);
        const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
        if (!other) {
          if (zoomed) moveBy(before.u - now.u, before.v - now.v);
          return;
        }
        const apart = (p: typeof now) => Math.hypot((p.u - other.u) * width, (p.v - other.v) * height);
        if (apart(before) > 0) zoomBy(apart(now) / apart(before), (now.u + other.u) / 2, (now.v + other.v) / 2);
        moveBy((before.u - now.u) / 2, (before.v - now.v) / 2);
      },
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onPointerLeave(event: PointerEvent<HTMLDivElement>) {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) release(event);
      },
      onDoubleClick(event: { clientX: number; clientY: number }) {
        const { u, v } = place(event);
        zoomBy(2, u, v);
      },
      onKeyDown(event: KeyboardEvent) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const moves: Record<string, [number, number]> = {
          ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15],
        };
        if (event.key === "+" || event.key === "=") zoomBy(STEP);
        else if (event.key === "-") zoomBy(1 / STEP);
        else if (zoomed && moves[event.key]) moveBy(...moves[event.key]);
        else return;
        event.preventDefault();
      },
    },
  };
}
