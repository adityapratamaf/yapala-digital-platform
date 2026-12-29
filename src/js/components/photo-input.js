/**
 * Input foto dengan preview lokal (D-045).
 * File HANYA di-preview di browser dan TIDAK dikirim lewat service sampai cara upload ke
 * Google Drive diputuskan (OQ-002). Batas format & ukuran mengikuti mockup (JPG/PNG/WEBP, maks 5 MB).
 */
import { escapeHtml, on } from '../core/dom.js';
import { icon } from '../core/icons.js';

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export function photoInput({ id, title = 'Foto Inventaris' } = {}) {
  return `<div data-photo-input="${escapeHtml(id)}">
    <label for="${escapeHtml(id)}" class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center transition-colors hover:border-primary-300 hover:bg-primary-50/40" data-photo-drop>
      <span class="text-primary-500">${icon('cloud-upload', { size: 'xl' })}</span>
      <span class="mt-2 text-sm font-semibold text-slate-800">Seret & lepas foto di sini</span>
      <span class="text-sm text-slate-600">atau klik untuk memilih file</span>
      <span class="mt-2 text-xs text-slate-500">Format: JPG, PNG, WEBP (Maks. 5 MB)</span>
      <input id="${escapeHtml(id)}" type="file" accept="${PHOTO_TYPES.join(',')}" multiple class="sr-only" aria-label="${escapeHtml(title)}">
    </label>
    <p class="mt-2 hidden text-xs text-red-600" data-photo-error role="alert"></p>
    <div class="mt-3 grid grid-cols-4 gap-2" data-photo-previews></div>
    <p class="mt-3 flex items-start gap-1.5 text-xs text-amber-700">${icon('info', { size: 14, className: 'mt-0.5' })}<span>Foto hanya ditampilkan sebagai pratinjau dan belum disimpan. Penyimpanan ke Google Drive aktif setelah integrasi backend.</span></p>
  </div>`;
}

/**
 * Pasang perilaku preview. Mengembalikan { files(), destroy() }.
 */
export function mountPhotoInput(root, id) {
  const wrapper = root.querySelector(`[data-photo-input="${CSS.escape(id)}"]`);
  if (!wrapper) return { files: () => [], destroy() {} };
  const input = wrapper.querySelector('input[type="file"]');
  const previews = wrapper.querySelector('[data-photo-previews]');
  const errorEl = wrapper.querySelector('[data-photo-error]');
  const drop = wrapper.querySelector('[data-photo-drop]');
  const items = []; // { key, file, url }
  let counter = 0;

  function render() {
    previews.innerHTML = items
      .map(
        (it) => `<div class="group relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
          <img src="${it.url}" alt="${escapeHtml(it.file.name)}" class="h-full w-full object-cover">
          <button type="button" data-photo-remove="${it.key}" class="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow hover:text-red-600" aria-label="Hapus foto ${escapeHtml(it.file.name)}">${icon('x', { size: 14 })}</button>
        </div>`,
      )
      .join('');
  }

  function addFiles(fileList) {
    const rejected = [];
    Array.from(fileList).forEach((file) => {
      if (!PHOTO_TYPES.includes(file.type)) rejected.push(`${file.name}: format tidak didukung`);
      else if (file.size > PHOTO_MAX_BYTES) rejected.push(`${file.name}: lebih dari 5 MB`);
      else items.push({ key: String(++counter), file, url: URL.createObjectURL(file) });
    });
    errorEl.textContent = rejected.join('; ');
    errorEl.classList.toggle('hidden', rejected.length === 0);
    render();
  }

  const offs = [
    on(wrapper, 'change', 'input[type="file"]', () => {
      addFiles(input.files);
      input.value = '';
    }),
    on(wrapper, 'click', '[data-photo-remove]', (_e, btn) => {
      const idx = items.findIndex((it) => it.key === btn.dataset.photoRemove);
      if (idx >= 0) {
        URL.revokeObjectURL(items[idx].url);
        items.splice(idx, 1);
        render();
      }
    }),
  ];
  const prevent = (e) => {
    e.preventDefault();
    drop.classList.toggle('border-primary-400', e.type === 'dragover');
  };
  const onDrop = (e) => {
    prevent(e);
    drop.classList.remove('border-primary-400');
    if (e.dataTransfer?.files) addFiles(e.dataTransfer.files);
  };
  drop.addEventListener('dragover', prevent);
  drop.addEventListener('dragleave', prevent);
  drop.addEventListener('drop', onDrop);

  return {
    files: () => items.map((it) => it.file),
    destroy() {
      offs.forEach((off) => off());
      drop.removeEventListener('dragover', prevent);
      drop.removeEventListener('dragleave', prevent);
      drop.removeEventListener('drop', onDrop);
      items.forEach((it) => URL.revokeObjectURL(it.url));
    },
  };
}
