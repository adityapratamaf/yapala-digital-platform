import { button } from '../../components/button.js';
import { CARD_CLASS } from '../../components/card.js';
import { notFoundState } from '../../components/states.js';

// Halaman 404 untuk route yang tidak terdaftar.
export default {
  render() {
    return `<div class="${CARD_CLASS} mt-2">
      ${notFoundState({
        title: 'Halaman tidak ditemukan',
        message: 'Alamat yang Anda buka tidak tersedia. Periksa kembali tautan atau kembali ke Dashboard.',
        action: button({ label: 'Ke Dashboard', icon: 'house', variant: 'primary', href: '#/dashboard' }),
      })}
    </div>`;
  },
};
