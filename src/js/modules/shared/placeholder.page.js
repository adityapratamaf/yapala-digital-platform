/**
 * Template halaman sementara untuk menu yang belum dikerjakan.
 * Tidak menampilkan tombol aksi agar tidak ada tombol dekoratif tanpa fungsi.
 */
import { pageHeader } from '../../components/page-header.js';
import { underConstructionState } from '../../components/states.js';
import { CARD_CLASS } from '../../components/card.js';

export function placeholderPage({ title, subtitle, icon, phase }) {
  return {
    render() {
      return `${pageHeader({ title, subtitle, icon })}
        <div class="${CARD_CLASS}">
          ${underConstructionState({
            title: `${title} sedang dikembangkan`,
            message: `Halaman ini akan diimplementasikan pada ${phase} sesuai dokumen module dan referensi UI.`,
          })}
        </div>`;
    },
  };
}
