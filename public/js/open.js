// The "open a folder" flow: opens the native OS folder dialog (or the
// webkitdirectory fallback) and handles drag-and-drop of a folder. Produces a
// folder source (HandleSource or TreeSource) and hands it to the caller.

import { HandleSource, hasHandleApi } from './sources/handleSource.js';
import { TreeSource } from './sources/treeSource.js';

/**
 * @param {Object} deps
 * @param {(source: {name: string, list: Function, getFile: Function}) => void} deps.onSource
 * @param {(err: Error) => void} [deps.onError]
 * @returns {{ pick: () => Promise<void>, attachDropzone: (el: HTMLElement) => void }}
 */
export function createOpener({ onSource, onError }) {
  const fail = (err) => onError && onError(err);

  /** Open the native folder dialog. */
  async function pick() {
    try {
      if (hasHandleApi()) {
        const handle = await window.showDirectoryPicker({ mode: 'read' });
        onSource(new HandleSource(handle));
      } else {
        pickViaInput();
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return; // user cancelled the dialog
      fail(err);
    }
  }

  // Fallback for browsers without the File System Access API: a hidden
  // <input type="file" webkitdirectory> triggers the OS folder dialog too.
  function pickViaInput() {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.multiple = true;
    input.style.display = 'none';
    input.addEventListener('change', () => {
      if (input.files && input.files.length) onSource(TreeSource.fromFileList(input.files));
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  }

  /** Wire drag-and-drop of a folder onto an element. @param {HTMLElement} el */
  function attachDropzone(el) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('dragover');
    });
    el.addEventListener('dragleave', (e) => {
      if (e.target === el) el.classList.remove('dragover');
    });
    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      el.classList.remove('dragover');
      try {
        const source = await sourceFromDrop(e.dataTransfer);
        if (source) onSource(source);
        else fail(new Error('Please drop a folder, not a file.'));
      } catch (err) {
        fail(err);
      }
    });
  }

  return { pick, attachDropzone };
}

/** @param {DataTransfer} dt */
async function sourceFromDrop(dt) {
  for (const item of dt.items ? Array.from(dt.items) : []) {
    if (item.kind !== 'file') continue;
    // Chromium: a real directory handle -> lazy source.
    if (item.getAsFileSystemHandle) {
      const handle = await item.getAsFileSystemHandle();
      if (handle && handle.kind === 'directory') return new HandleSource(handle);
    }
    // Firefox/Safari: the older entry API -> eager tree source.
    if (item.webkitGetAsEntry) {
      const entry = item.webkitGetAsEntry();
      if (entry && entry.isDirectory) return TreeSource.fromEntry(entry);
    }
  }
  return null;
}
