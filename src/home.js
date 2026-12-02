import { loadData, initLayout, countCondition, showError } from './common.js';

initLayout();


async function showDashboard() {
  try {
    // Mengambil data GeoJSON asli
    const data = await loadData();

    const lines = data.drainase.features;
    const points = data.genangan.features;
    const areas = data.wilayah.features;

    // Menampilkan jumlah objek pada Home
    document.querySelector('#count-drainase').textContent = lines.length;
    document.querySelector('#count-genangan').textContent = points.length;
    document.querySelector('#count-wilayah').textContent = areas.length;
    document.querySelector('#donut-total').textContent = lines.length;

    // Menghitung kondisi drainase
    const baik = countCondition(lines, 'Baik');
    const sedang = countCondition(lines, 'Sedang');
    const buruk = countCondition(lines, 'Buruk');

    const total = lines.length;

    // Menghitung persentase kondisi
    const persenBaik = total ? (baik / total) * 100 : 0;
    const persenSedang = total ? (sedang / total) * 100 : 0;
    const persenBuruk = total ? (buruk / total) * 100 : 0;

    // Menampilkan grafik donut
    const donut = document.querySelector('#condition-donut');

    donut.style.background = total
      ? `conic-gradient(
          #21ab91 0% ${persenBaik}%,
          #ffbf6b ${persenBaik}% ${persenBaik + persenSedang}%,
          #ea7777 ${persenBaik + persenSedang}% 100%
        )`
      : '#e6edf1';

    // Menghitung kategori titik genangan dari data asli
    const kategori = {
      Rendah: 0,
      Sedang: 0,
      Tinggi: 0
    };

    points.forEach((point) => {
      const nilai = point.properties?.Kategori;

      if (nilai in kategori) {
        kategori[nilai]++;
      }
    });

    // Menampilkan ringkasan di bawah jumlah titik genangan
    const keterangan = document.querySelector('#count-genangan')
      ?.closest('.stat-card')
      ?.querySelector('small');

    if (keterangan) {
      keterangan.textContent =
        `${kategori.Rendah} rendah · ${kategori.Sedang} sedang · ${kategori.Tinggi} tinggi`;
    }

  } catch (error) {
    showError(error.message);
  }
}


showDashboard();
window.addEventListener("load", () => {
  const params = new URLSearchParams(window.location.search);

  if (params.get("scroll") !== "tentang") {
    return;
  }

  window.scrollTo({
    top: 0,
    behavior: "instant"
  });

  setTimeout(() => {
    const tujuan = document.getElementById("tentang");

    if (tujuan) {
      tujuan.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  }, 300);
});