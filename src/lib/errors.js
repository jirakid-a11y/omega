'use strict';

/**
 * Small helpers for attaching a machine-readable code to an Error, so route
 * handlers can map service failures to HTTP statuses without string-matching.
 *
 * @param {string} message  Human-readable message (safe to send to the client).
 * @param {string} code     Discriminant, e.g. 'INVALID_PATH' | 'NOT_FOUND' | 'INVALID_ROOT'.
 * @returns {Error & { code: string }}
 */
function httpError(message, code) {
  const err = /** @type {Error & { code: string }} */ (new Error(message));
  err.code = code;
  return err;
}

module.exports = { httpError };
