import 'maplibre-gl/dist/maplibre-gl.css';
import { Map, NavigationControl, setWorkerUrl, type MapOptions } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

setWorkerUrl(workerUrl);

const STYLE = 'https://tiles.openfreemap.org/styles/positron';

/** A map on the grey base style, or null where WebGL is not available. */
export function createMap(container: HTMLElement, options: Partial<MapOptions>): Map | null {
  try {
    const map = new Map({
      container,
      style: STYLE,
      // Touch screens keep two-finger panning, so a swipe can still scroll the page.
      cooperativeGestures: window.matchMedia('(pointer: coarse)').matches,
      attributionControl: { compact: true },
      ...options,
    });
    map.addControl(new NavigationControl({ showCompass: false }));
    return map;
  } catch {
    return null;
  }
}

export function clickable(map: Map, layer: string) {
  map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
  map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
}

/** Built with DOM calls so that names from the data are never read as HTML. */
export function popupContent(
  title: string,
  lines: string[],
  link?: { href: string; text: string },
): HTMLElement {
  const root = document.createElement('div');
  const add = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string) => {
    const element = document.createElement(tag);
    element.textContent = text;
    root.append(element);
    return element;
  };
  add('strong', title);
  for (const line of lines) add('div', line);
  if (link) add('a', link.text).href = link.href;
  return root;
}
