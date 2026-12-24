/**
 * One geometry read per animation frame for the map overlays.
 *
 * The neighbourhood labels, the province labels and the pins each lay out in their own requestAnimationFrame callback
 * after every map move. Each used to read the map chrome (toolbar, legend, status, controls) with
 * getBoundingClientRect after the previous callback had already moved its elements, which forces the browser to lay out
 * the page again inside the frame. With 3,146 optical outlets (Luxury Brands had 565) that forced layout cost about
 * 30 ms a frame in the 3D views (CPU profile, 2026-12-09). Callbacks in one frame receive the same timestamp, so the
 * first caller reads the chrome while the layout is still clean and the others reuse it.
 */
export const CHROME_SELECTOR = '.map-toolbar, .map-toolbar button, .map-legend, .map-status, .map-aha, .maplibregl-ctrl-top-right, .maplibregl-ctrl-bottom-right, .maplibregl-ctrl-bottom-left';

let cache = null;

/**
 * The container's size and the chrome boxes for the frame with timestamp `t` (the requestAnimationFrame argument).
 * A call without a timestamp always reads afresh.
 */
export function frameChrome(panel, container, t) {
  if (cache && t != null && cache.t === t && cache.panel === panel && cache.container === container) return cache;
  const rect = container.getBoundingClientRect();
  const items = panel ? [...panel.querySelectorAll(CHROME_SELECTOR)]
    .filter(e => e.offsetWidth && e.offsetHeight)
    .map(e => ({el: e, r: e.getBoundingClientRect()})) : [];
  const next = {
    t, panel, container, rect, items, width: container.clientWidth, height: container.clientHeight, reserved: new Map(),
    /** Boxes of the chrome elements matching `selector`, relative to the container, grown by `pad` px. */
    boxes(selector, pad = 0) {
      return items.filter(i => i.el.matches(selector)).map(({r}) => ({left: r.left - rect.left - pad, right: r.right - rect.left + pad, top: r.top - rect.top - pad, bottom: r.bottom - rect.top + pad}));
    },
    /** `fn()` once per frame (a reserved-space reader that measures the page). */
    once(fn) {
      if (!this.reserved.has(fn)) this.reserved.set(fn, fn());
      return this.reserved.get(fn);
    },
  };
  if (t != null) cache = next;
  return next;
}
