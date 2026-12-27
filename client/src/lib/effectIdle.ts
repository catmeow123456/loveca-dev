/** Leave the first board paint to the browser, even when idle callbacks fire during setup. */
export function onEffectIdle(work: () => void) {
  let cancel: (() => void) | undefined;
  const run = () => {
    if (!document.hidden) work();
  };
  const frame = window.requestAnimationFrame(() => {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(run, { timeout: 600 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(run, 64);
      cancel = () => window.clearTimeout(id);
    }
  });
  return () => {
    window.cancelAnimationFrame(frame);
    cancel?.();
  };
}
