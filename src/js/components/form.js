/**
 * Komponen form. Setiap field dibungkus `field()` yang menyediakan label, tanda wajib,
 * hint, counter karakter, dan slot pesan error ([data-error-for]).
 * Error dari backend (VALIDATION_ERROR → errors[{field,message}]) dipasang dengan applyFieldErrors().
 * Validasi frontend hanya untuk usability; backend tetap wajib memvalidasi ulang.
 */
import { attrs, cx, escapeHtml, qsa } from '../core/dom.js';
import { icon } from '../core/icons.js';

const CONTROL_BASE =
  'block w-full rounded-lg border bg-white text-sm text-slate-800 placeholder:text-slate-400 transition-colors ' +
  'focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100 ' +
  'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 read-only:bg-slate-50';

function controlClass(error, extra) {
  return cx(CONTROL_BASE, error ? 'border-red-400' : 'border-slate-200', extra);
}

export function field({ id, name, label, required = false, optionalHint = false, hint, error, maxLength, value = '', control, className } = {}) {
  const fieldName = name || id;
  const length = String(value ?? '').length;
  return `<div class="${cx('min-w-0', className)}" data-field="${escapeHtml(fieldName)}">
    ${
      label
        ? `<label for="${escapeHtml(id)}" id="${escapeHtml(id)}-label" class="mb-1.5 block text-sm font-medium text-slate-700">${escapeHtml(label)}${
            required ? '<span class="ml-0.5 text-red-500" aria-hidden="true">*</span>' : ''
          }${optionalHint ? '<span class="ml-1 font-normal text-slate-400">(opsional)</span>' : ''}</label>`
        : ''
    }
    ${control}
    <div class="mt-1 flex items-start justify-between gap-3 text-xs">
      <p class="text-red-600 ${error ? '' : 'hidden'}" data-error-for="${escapeHtml(fieldName)}" id="${escapeHtml(id)}-error">${escapeHtml(error ?? '')}</p>
      ${hint ? `<p class="text-slate-500 ${error ? 'hidden' : ''}" data-hint-for="${escapeHtml(fieldName)}">${escapeHtml(hint)}</p>` : ''}
      ${maxLength ? `<p class="ml-auto shrink-0 text-slate-400" data-counter-for="${escapeHtml(id)}">${length} / ${maxLength}</p>` : ''}
    </div>
  </div>`;
}

function describedBy(id, error) {
  return error ? `${id}-error` : undefined;
}

export function textInput({ id, name, type = 'text', value = '', placeholder, icon: iconName, error, required, disabled, readOnly, maxLength, inputMode, autocomplete, trailing, attributes = {} } = {}) {
  const input = `<input${attrs({
    id,
    name: name || id,
    type,
    value,
    placeholder,
    required,
    disabled,
    readonly: readOnly,
    maxlength: maxLength,
    inputmode: inputMode,
    autocomplete,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy(id, error),
    'data-counter-source': maxLength ? id : undefined,
    class: controlClass(error, cx('h-10', iconName ? 'pl-10' : 'pl-3', trailing ? 'pr-10' : 'pr-3')),
    ...attributes,
  })}>`;
  if (!iconName && !trailing) return input;
  return `<div class="relative">
    ${iconName ? `<span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">${icon(iconName, { size: 'sm' })}</span>` : ''}
    ${input}
    ${trailing ? `<span class="absolute inset-y-0 right-3 flex items-center text-slate-400">${trailing}</span>` : ''}
  </div>`;
}

export function searchInput({ id, value = '', placeholder = 'Cari…', ariaLabel } = {}) {
  return textInput({
    id,
    type: 'search',
    value,
    placeholder,
    icon: 'search',
    autocomplete: 'off',
    attributes: { 'aria-label': ariaLabel || placeholder },
  });
}

let selectSeq = 0;

/**
 * Select dengan dropdown custom (D-052). options: [{ value, label, disabled? }]
 * <select> asli tetap ada (tersembunyi) sebagai sumber nilai; `attributes` (data-*, aria-label)
 * dipasang di <select> asli sehingga event change dan pembacaan .value tidak berubah.
 * Perilaku buka/tutup ditangani components/custom-select.js.
 */
export function select({ id, name, options = [], value = '', placeholder, error, required, disabled, size = 'md', attributes = {} } = {}) {
  const selectId = id || `select-auto-${++selectSeq}`;
  const opts = [
    placeholder !== undefined ? { value: '', label: placeholder } : null,
    ...options,
  ].filter(Boolean);
  const selected = opts.find((o) => String(o.value) === String(value)) ?? opts[0];
  const ariaLabel = attributes['aria-label'];
  return `<div class="relative" data-custom-select>
    <select${attrs({
      id: selectId,
      name: name || id,
      required,
      disabled,
      tabindex: '-1',
      'aria-hidden': 'true',
      'data-native-select': '',
      class: 'sr-only',
      ...attributes,
    })}>${opts
      .map((o) => `<option${attrs({ value: o.value, selected: o === selected, disabled: o.disabled })}>${escapeHtml(o.label)}</option>`)
      .join('')}</select>
    <button type="button" id="${escapeHtml(selectId)}-btn" data-select-trigger aria-haspopup="listbox" aria-expanded="false"${attrs({
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabel ? undefined : `${selectId}-label ${selectId}-btn`,
      'aria-invalid': error ? 'true' : undefined,
      'aria-describedby': describedBy(selectId, error),
      disabled,
    })} class="${cx(
      // Tidak memakai CONTROL_BASE: <button> cocok dengan :read-only sehingga akan berlatar abu-abu.
      'flex w-full items-center justify-between gap-2 rounded-lg border bg-white pr-2.5 pl-3 text-left text-sm transition-colors',
      'hover:border-slate-300 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 focus:outline-none',
      'aria-expanded:border-primary-400 aria-expanded:ring-2 aria-expanded:ring-primary-100',
      'disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500',
      error ? 'border-red-400' : 'border-slate-200',
      size === 'sm' ? 'h-9' : 'h-10',
    )}">
      <span data-select-label class="truncate ${selected?.value ? 'text-slate-800' : 'text-slate-500'}">${escapeHtml(selected?.label ?? '')}</span>
      <span class="shrink-0 text-slate-500">${icon('chevron-down', { size: 'sm' })}</span>
    </button>
  </div>`;
}

export function textarea({ id, name, value = '', placeholder, rows = 3, maxLength, error, required, disabled, attributes = {} } = {}) {
  return `<textarea${attrs({
    id,
    name: name || id,
    rows,
    placeholder,
    maxlength: maxLength,
    required,
    disabled,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy(id, error),
    'data-counter-source': maxLength ? id : undefined,
    class: controlClass(error, 'resize-y px-3 py-2.5'),
    ...attributes,
  })}>${escapeHtml(value)}</textarea>`;
}

/**
 * Date picker – memakai input date native (value ISO "YYYY-MM-DD", D-015).
 * Tampilan format tanggal pada kontrol mengikuti browser/perangkat.
 */
export function dateInput({ id, name, value = '', min, max, error, required, disabled, attributes = {} } = {}) {
  return `<input${attrs({
    id,
    name: name || id,
    type: 'date',
    value,
    min,
    max,
    required,
    disabled,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy(id, error),
    class: controlClass(error, 'h-10 px-3'),
    ...attributes,
  })}>`;
}

/** suffix: HTML tambahan setelah teks label, mis. infoTip() (D-079). */
export function checkbox({ id, name, value, label, checked = false, disabled, suffix = '', attributes = {} } = {}) {
  return `<label class="inline-flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-slate-700 has-disabled:cursor-not-allowed has-disabled:opacity-60">
    <input${attrs({
      id,
      type: 'checkbox',
      name,
      value,
      checked,
      disabled,
      class: 'h-4.5 w-4.5 shrink-0 cursor-pointer rounded border-slate-300 accent-primary-500',
      ...attributes,
    })}>
    <span>${escapeHtml(label)}</span>${suffix}
  </label>`;
}

export function radio({ id, name, value, label, checked = false, disabled, attributes = {} } = {}) {
  return `<label class="inline-flex min-h-8 cursor-pointer items-center gap-2.5 text-sm text-slate-700">
    <input${attrs({ id, type: 'radio', name, value, checked, disabled, class: 'h-4.5 w-4.5 shrink-0 accent-primary-500', ...attributes })}>
    <span>${escapeHtml(label)}</span>
  </label>`;
}

/** Kartu pilihan radio (seperti pilihan tipe tracking pada mockup). */
export function radioCard({ id, name, value, title, description, icon: iconName, checked = false, disabled } = {}) {
  return `<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-primary-200 has-checked:border-primary-400 has-checked:bg-primary-50/60 has-disabled:cursor-not-allowed has-disabled:opacity-60">
    <input${attrs({ id, type: 'radio', name, value, checked, disabled, class: 'mt-0.5 h-4.5 w-4.5 shrink-0 accent-primary-500' })}>
    ${iconName ? `<span class="mt-0.5 text-slate-700">${icon(iconName, { size: 'md' })}</span>` : ''}
    <span class="min-w-0">
      <span class="block text-sm font-semibold text-slate-800">${escapeHtml(title)}</span>
      ${description ? `<span class="mt-0.5 block text-xs leading-relaxed text-slate-500">${escapeHtml(description)}</span>` : ''}
    </span>
  </label>`;
}

/* ---------- Error handling helper ---------- */

export function setFieldError(form, fieldName, message) {
  const wrapper = form.querySelector(`[data-field="${CSS.escape(fieldName)}"]`);
  if (!wrapper) return false;
  const errorEl = wrapper.querySelector(`[data-error-for="${CSS.escape(fieldName)}"]`);
  const hintEl = wrapper.querySelector('[data-hint-for]');
  // Select custom: penanda error dipasang di tombol yang terlihat, bukan <select> tersembunyi.
  const control = wrapper.querySelector('[data-select-trigger], input:not([type="hidden"]), textarea, select:not([data-native-select])');
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.classList.toggle('hidden', !message);
  }
  hintEl?.classList.toggle('hidden', Boolean(message));
  if (control) {
    control.classList.toggle('border-red-400', Boolean(message));
    control.classList.toggle('border-slate-200', !message);
    if (message) {
      control.setAttribute('aria-invalid', 'true');
      control.setAttribute('aria-describedby', errorEl?.id ?? '');
    } else {
      control.removeAttribute('aria-invalid');
    }
  }
  return true;
}

export function clearFieldErrors(form) {
  qsa('[data-field]', form).forEach((el) => setFieldError(form, el.dataset.field, ''));
}

/**
 * Pasang errors dari response backend/mock. Mengembalikan error yang tidak punya field di form
 * (agar dapat ditampilkan sebagai pesan umum). Fokus dipindah ke field error pertama.
 */
export function applyFieldErrors(form, errors = []) {
  clearFieldErrors(form);
  const unmatched = [];
  errors.forEach(({ field: name, message }) => {
    if (!setFieldError(form, name, message)) unmatched.push({ field: name, message });
  });
  const first = form.querySelector('[aria-invalid="true"]:not([data-native-select])');
  first?.focus();
  return unmatched;
}

/** Update counter karakter "n / max" – dipanggil oleh behavior global. */
export function updateCounter(control) {
  const counter = document.querySelector(`[data-counter-for="${CSS.escape(control.id)}"]`);
  if (counter) counter.textContent = `${control.value.length} / ${control.maxLength}`;
}
