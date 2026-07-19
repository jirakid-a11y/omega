// Thin wrapper around the <video> element. Plays a File directly in the browser
// via an object URL — no server round-trip. Object URLs are revoked when a new
// file plays (or on clear) so we don't leak blob references.

export class Player {
  /**
   * @param {HTMLVideoElement} videoEl
   * @param {HTMLElement} nowPlayingEl
   */
  constructor(videoEl, nowPlayingEl) {
    this.videoEl = videoEl;
    this.nowPlayingEl = nowPlayingEl;
    /** @type {string|null} */
    this._url = null;
    this._rotation = 0; // degrees: 0 | 90 | 180 | 270
  }

  /**
   * Play a video File. The browser streams it from disk and supports seeking
   * without loading the whole file into memory.
   * @param {File} file
   * @param {string} name
   */
  play(file, name) {
    this._revoke();
    this._url = URL.createObjectURL(file);
    this.videoEl.src = this._url;
    this.videoEl.play().catch(() => {
      /* autoplay may be blocked; user can press play */
    });
    this.nowPlayingEl.textContent = name;
    document.title = `${name} — Video Viewer`;
    this._rotation = 0; // each clip starts unrotated
    this._applyRotation();
  }

  /** Rotate the video 90° clockwise (cycles 0→90→180→270→0). */
  rotate() {
    this._rotation = (this._rotation + 90) % 360;
    this._applyRotation();
  }

  _applyRotation() {
    const v = this.videoEl;
    v.style.transform = this._rotation ? `rotate(${this._rotation}deg)` : '';
    // When sideways, swap the fit constraints (handled in CSS) so it still fits.
    v.classList.toggle('rotated', this._rotation % 180 !== 0);
  }

  /**
   * Seek relative to the current position, clamped to [0, duration].
   * @param {number} seconds  Positive = forward, negative = backward.
   */
  seekBy(seconds) {
    const v = this.videoEl;
    const max = Number.isFinite(v.duration) ? v.duration : Infinity;
    v.currentTime = Math.min(max, Math.max(0, (v.currentTime || 0) + seconds));
  }

  /** Stop playback and release the current object URL. */
  clear() {
    this._revoke();
    this.videoEl.removeAttribute('src');
    this.videoEl.load();
    this.nowPlayingEl.textContent = 'Select a video to play';
    document.title = 'Video Viewer';
    this._rotation = 0;
    this._applyRotation();
  }

  _revoke() {
    if (this._url) {
      URL.revokeObjectURL(this._url);
      this._url = null;
    }
  }
}
