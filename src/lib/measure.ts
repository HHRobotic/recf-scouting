import { useEffect, useState } from 'react';

let canvas: HTMLCanvasElement | null = null;

/** Real width, in CSS pixels, of text in the page's own font. Measured in the visitor's browser, so zoom and font fallbacks are accounted for. */
export function textWidth(text: string, weight = 550, sizePx = 12.5): number {
  canvas ??= document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return text.length * sizePx * 0.62; // no canvas: a generous guess
  ctx.font = `${weight} ${sizePx}px ${getComputedStyle(document.body).fontFamily}`;
  return ctx.measureText(text).width;
}

/** Re-renders once web fonts have loaded, because text measured before that uses the fallback font. */
export function useFontsReady(): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => live && setV((x) => x + 1));
    const onLoad = () => setV((x) => x + 1);
    document.fonts?.addEventListener?.('loadingdone', onLoad);
    return () => { live = false; document.fonts?.removeEventListener?.('loadingdone', onLoad); };
  }, []);
  return v;
}
