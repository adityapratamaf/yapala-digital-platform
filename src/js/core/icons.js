/**
 * Registry Lucide Icons (D-005).
 * Hanya ikon yang didaftarkan di sini yang ikut ter-bundle (tree-shaking),
 * sehingga ukuran file single-file untuk GAS tetap kecil.
 * Tambahkan ikon baru ke objek `registry` bila dibutuhkan.
 */
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Bell,
  BellOff,
  BookOpen,
  Boxes,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Construction,
  Download,
  Ellipsis,
  Eye,
  Funnel,
  GraduationCap,
  House,
  Image,
  Inbox,
  Info,
  LayoutGrid,
  Layers,
  List,
  LoaderCircle,
  Lock,
  Menu,
  Package,
  Paperclip,
  Pencil,
  Plus,
  RotateCw,
  Save,
  Search,
  SearchX,
  ServerCrash,
  Trash2,
  TriangleAlert,
  Upload,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide';
import { escapeHtml } from './dom.js';

const registry = {
  'arrow-down': ArrowDown,
  'arrow-left': ArrowLeft,
  'arrow-left-right': ArrowLeftRight,
  'arrow-right': ArrowRight,
  'arrow-up': ArrowUp,
  'arrow-up-down': ArrowUpDown,
  bell: Bell,
  'bell-off': BellOff,
  'book-open': BookOpen,
  boxes: Boxes,
  'calendar-days': CalendarDays,
  'chart-column': ChartColumn,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  'circle-alert': CircleAlert,
  'circle-check': CircleCheck,
  'circle-x': CircleX,
  'clipboard-check': ClipboardCheck,
  'clipboard-list': ClipboardList,
  compass: Compass,
  construction: Construction,
  download: Download,
  ellipsis: Ellipsis,
  eye: Eye,
  funnel: Funnel,
  'graduation-cap': GraduationCap,
  house: House,
  image: Image,
  inbox: Inbox,
  info: Info,
  'layout-grid': LayoutGrid,
  layers: Layers,
  list: List,
  'loader-circle': LoaderCircle,
  lock: Lock,
  menu: Menu,
  package: Package,
  paperclip: Paperclip,
  pencil: Pencil,
  plus: Plus,
  'rotate-cw': RotateCw,
  save: Save,
  search: Search,
  'search-x': SearchX,
  'server-crash': ServerCrash,
  'trash-2': Trash2,
  'triangle-alert': TriangleAlert,
  upload: Upload,
  'user-round': UserRound,
  users: Users,
  wrench: Wrench,
  x: X,
};

/** Ukuran dan stroke standar agar konsisten di seluruh aplikasi. */
export const ICON_SIZE = { xs: 14, sm: 16, md: 20, lg: 24, xl: 32 };
export const ICON_STROKE = 2;

export function hasIcon(name) {
  return Object.prototype.hasOwnProperty.call(registry, name);
}

export function iconNames() {
  return Object.keys(registry);
}

/**
 * Render ikon sebagai string SVG.
 * @param {string} name   nama ikon di registry (kebab-case)
 * @param {object} [opts] { size: 'sm'|'md'|..|number, className, strokeWidth, label }
 */
export function icon(name, opts = {}) {
  const node = registry[name];
  if (!node) {
    if (import.meta.env?.DEV) console.warn(`[icons] Ikon "${name}" belum didaftarkan.`);
    return '';
  }
  const size = typeof opts.size === 'number' ? opts.size : ICON_SIZE[opts.size || 'md'];
  const stroke = opts.strokeWidth ?? ICON_STROKE;
  const a11y = opts.label
    ? `role="img" aria-label="${escapeHtml(opts.label)}"`
    : 'aria-hidden="true" focusable="false"';
  const children = node
    .map(([tag, attributes]) => {
      const attr = Object.entries(attributes)
        .map(([k, v]) => `${k}="${escapeHtml(v)}"`)
        .join(' ');
      return `<${tag} ${attr}></${tag}>`;
    })
    .join('');
  const cls = ['icon', opts.className].filter(Boolean).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" class="${escapeHtml(cls)}" ${a11y}>${children}</svg>`;
}
