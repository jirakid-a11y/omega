'use strict';

/**
 * Minimal promise-concurrency limiter — no dependency.
 *
 * Why this exists: listing a folder stats every video file. Firing thousands of
 * `fs.stat` calls at once (a naive `Promise.all(map)`) can exhaust file
 * descriptors and stall the event loop on large libraries. This caps how many
 * run concurrently while still keeping them parallel.
 *
 * @param {number} concurrency Max tasks running at once (>= 1).
 * @returns {<T>(fn: () => Promise<T>) => Promise<T>} A wrapper that queues fn.
 */
function pLimit(concurrency) {
  const max = Math.max(1, concurrency | 0);
  let active = 0;
  /** @type {Array<() => void>} */
  const queue = [];

  const next = () => {
    if (active >= max || queue.length === 0) return;
    active++;
    const run = queue.shift();
    run();
  };

  return function limit(fn) {
    return new Promise((resolve, reject) => {
      const run = () => {
        Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            active--;
            next();
          });
      };
      queue.push(run);
      next();
    });
  };
}

module.exports = { pLimit };
