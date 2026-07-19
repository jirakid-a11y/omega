// Generate a poster thumbnail from a video File, entirely in the browser: load
// the video, seek to a representative frame, draw it to a canvas, and export a
// small JPEG blob URL. Some containers (.mkv/.avi/.wmv) may not decode — the
// promise rejects and the caller shows a placeholder.

/**
 * @param {File} file
 * @param {{ width?: number, maxSeek?: number, quality?: number, timeoutMs?: number }} [opts]
 * @returns {Promise<{ url: string, duration: number }>}
 */
export function createThumbnail(file, { width = 320, maxSeek = 1, quality = 0.72, timeoutMs = 12000 } = {}) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      try { URL.revokeObjectURL(objectUrl); } catch (_) { /* noop */ }
      video.removeAttribute('src');
      try { video.load(); } catch (_) { /* noop */ }
    };
    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err || new Error('thumbnail failed'));
    };

    const timer = setTimeout(() => fail(new Error('thumbnail timeout')), timeoutMs);

    const draw = () => {
      if (settled) return;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return fail(new Error('no video dimensions'));
      try {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = Math.round((width * vh) / vw);
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return fail(new Error('encode failed'));
            settled = true;
            cleanup();
            resolve({
              url: URL.createObjectURL(blob),
              duration: Number.isFinite(video.duration) ? video.duration : 0,
            });
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        fail(err);
      }
    };

    video.addEventListener('loadeddata', () => {
      const d = video.duration;
      // Shallow, capped seek: skip a black frame 0 without paying for a deep
      // seek into large files — the main thumbnail-latency cost. Frame 0 needs
      // no seek at all.
      const t = Number.isFinite(d) && d > 0 ? Math.min(d * 0.1, maxSeek) : 0;
      if (t > 0) {
        try {
          video.currentTime = t;
        } catch (_) {
          draw();
        }
      } else {
        draw();
      }
    });

    video.addEventListener('seeked', draw);
    video.addEventListener('error', () => fail(new Error('cannot decode video')));
    video.src = objectUrl;
  });
}

/** Format seconds as m:ss or h:mm:ss. @param {number} sec */
export function formatDuration(sec) {
  if (!sec || !Number.isFinite(sec)) return '';
  const s = Math.floor(sec % 60);
  const m = Math.floor(sec / 60) % 60;
  const h = Math.floor(sec / 3600);
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
