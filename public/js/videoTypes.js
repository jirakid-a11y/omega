// Client-side list of which files count as videos. Mirrors the server list;
// kept here because file filtering now happens entirely in the browser.

const VIDEO_EXTS = new Set([
  'mp4', 'mov', 'm4v', 'webm', 'ogv', 'mkv', 'avi', 'wmv', 'flv', 'mpg', 'mpeg', '3gp',
]);

/** @param {string} name @returns {boolean} */
export function isVideo(name) {
  const dot = name.lastIndexOf('.');
  return dot >= 0 && VIDEO_EXTS.has(name.slice(dot + 1).toLowerCase());
}

/**
 * Hidden / OS-metadata entries that should never be shown. Covers all dotfiles,
 * which includes macOS AppleDouble sidecars (`._name`) that appear next to real
 * files on external/exFAT disks, plus `.DS_Store`, `.Trashes`, etc.
 * @param {string} name
 * @returns {boolean}
 */
export function isHidden(name) {
  return name.startsWith('.');
}

/** Human-readable list of supported formats, for the empty-state screen. */
export const VIDEO_FORMATS = 'MP4 · MOV · M4V · WebM · OGV · MKV · AVI · WMV · FLV · MPG · 3GP';
