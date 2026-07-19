// Minimal promise-concurrency limiter (browser). Caps how many thumbnails are
// generated at once — decoding a video frame is expensive, so firing hundreds in
// parallel would jank the page. Same idea as the server-side limiter.

/**
 * @param {number} concurrency Max tasks running at once (>= 1).
 * @returns {<T>(fn: () => Promise<T>) => Promise<T>}
 */
export function pLimit(concurrency) {
  const max = Math.max(1, concurrency | 0);
  let active = 0;
  /** @type {Array<() => void>} */
  const queue = [];

  const next = () => {
    if (active >= max || queue.length === 0) return;
    active++;
    queue.shift()();
  };

  return function limit(fn) {
    return new Promise((resolve, reject) => {
      queue.push(() => {
        Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            active--;
            next();
          });
      });
      next();
    });
  };
}
