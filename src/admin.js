
import { initLayout } from './common.js';

initLayout();

const API_URL = import.meta.env.DEV
  ? `http://${window.location.hostname}:3001/api`
  : '/api';
  
const config = {
  drainase: {
    title: 'Data Jaringan Drainase',
    columns: [
      ['Name', 'Kode'],
      ['Nama', 'Nama'],
      ['Lokasi', 'Lokasi'],
      ['tanggal_survei', 'Tanggal Survei'],
      ['Kondisi', 'Kondisi'],
      ['Masalah', 'Masalah']
    ]
  },

  genangan: {
    title: 'Data Titik Genangan',
    columns: [
      ['Name', 'Kode'],
      ['Lokasi', 'Lokasi'],
      ['Kategori', 'Kategori'],
      ['tinggi_genangan_cm', 'Tinggi (cm)']
    ]
  },

  wilayah: {
    title: 'Data Area Survei',
    columns: [
      ['Name', 'Kode'],
      ['Nama', 'Nama'],
      ['tanggal_survei', 'Tanggal Survei'],
      ['Kecamatan', 'Kecamatan'],
      ['Kelurahan', 'Kelurahan'],
      ['Luas_km2', 'Luas (km²)']
    ]
  }
};

const dataStore = {
  drainase: [],
  genangan: [],
  wilayah: []
};

let activeType = 'drainase';
let currentPage = 1;
const pageSize = 5;

const tableHeader = document.querySelector('#admin-table-header');
const tableBody = document.querySelector('#admin-table-body');
const searchInput = document.querySelector('#admin-search');
const addPointButton = document.querySelector('#add-point-button');
const pointDialog = document.querySelector('#genangan-dialog');
const pointForm = document.querySelector('#genangan-form');
const pointMessage = document.querySelector('#point-form-message');
const savePointButton = document.querySelector('#save-point-button');
const pointPhotoInput = document.querySelector('#point-photo');
const pointDialogTitle = document.querySelector('#point-dialog-title');

let editingCode = null;
let currentRole = null;

async function fetchData(jenis) {
  const response = await fetch(`${API_URL}/data/${jenis}`, { cache: 'no-store' });

  if (!response.ok) {
    throw new Error(`Gagal mengambil data ${jenis}`);
  }

  const data = await response.json();

  if (data.type !== 'FeatureCollection' ||
      !Array.isArray(data.features)) {
    throw new Error(`Format data ${jenis} tidak valid`);
  }

  return data.features;
}

function updateStats() {
  document.querySelector('#admin-drainase').textContent =
    dataStore.drainase.length;

  document.querySelector('#admin-genangan').textContent =
    dataStore.genangan.length;

  document.querySelector('#admin-wilayah').textContent =
    dataStore.wilayah.length;
}


function formatTanggalInput(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const get = (type) =>
    parts.find(part => part.type === type)?.value ?? '';

  return `${get('year')}-${get('month')}-${get('day')}`;
}


function formatTanggalTabel(value) {
  const input = formatTanggalInput(value);
  if (!input) return '—';
  const [tahun, bulan, hari] = input.split('-');
  return `${hari}/${bulan}/${tahun}`;
}

function renderTable() {
  const selected = config[activeType];
  addPointButton.hidden = currentRole !== 'admin' || activeType !== 'genangan';
  const keyword = searchInput.value.toLowerCase().trim();

  document.querySelector('#admin-table-title').textContent =
    selected.title;

  const rows = dataStore[activeType].filter((feature) =>
    Object.values(feature.properties ?? {})
      .some((value) =>
        String(value ?? '').toLowerCase().includes(keyword)
      )
  );

  const usePagination = activeType === 'genangan';
  const totalPages = usePagination
    ? Math.max(1, Math.ceil(rows.length / pageSize))
    : 1;

  currentPage = Math.min(currentPage, totalPages);

  const displayedRows = usePagination
    ? rows.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize
      )
    : rows;

  tableHeader.replaceChildren();
  tableBody.replaceChildren();

  const headerRow = document.createElement('tr');

  selected.columns.forEach(([, label]) => {
    const th = document.createElement('th');
    th.textContent = label;
    headerRow.appendChild(th);
  });


if (currentRole === 'admin') {
    const thAksi = document.createElement('th');
    thAksi.textContent = 'Aksi';
    headerRow.appendChild(thAksi);
  }


  tableHeader.appendChild(headerRow);

  displayedRows.forEach((feature) => {
    const tr = document.createElement('tr');
    const props = feature.properties ?? {};

    selected.columns.forEach(([key]) => {
      const td = document.createElement('td');
      const value = key === 'tanggal_survei'
        ? formatTanggalTabel(props[key])
        : key === 'Nama' && !props[key]
          ? (activeType === 'drainase' ? props.Lokasi : props.Kelurahan)
          : props[key];
      td.textContent = value ?? '—';
      tr.appendChild(td);
    });

    if (currentRole === 'admin' && activeType === 'genangan') {
    const td = document.createElement('td');
    const editButton = document.createElement('button');

    editButton.type = 'button';
    editButton.className = 'btn btn-outline small-btn';
    editButton.textContent = 'Edit';
    editButton.dataset.editPoint = props.Name;

    const deleteButton = document.createElement('button');

    deleteButton.type = 'button';
    deleteButton.className = 'btn btn-delete small-btn';
    deleteButton.textContent = 'Hapus';
    deleteButton.dataset.deletePoint = props.Name;

    td.className = 'admin-action-cell';
    td.append(editButton, deleteButton);
    tr.appendChild(td);

    }

    if (currentRole === 'admin' && (activeType === 'drainase' || activeType === 'wilayah')) {
    const td = document.createElement('td');
    const editButton = document.createElement('button');

    editButton.type = 'button';
    editButton.className = 'btn btn-outline small-btn';
    editButton.textContent = 'Edit';

    editButton.dataset.editLayer = props.Name;
    editButton.dataset.layerType = activeType;

    td.appendChild(editButton);
    tr.appendChild(td);
    }

    tableBody.appendChild(tr);
  });

  if (displayedRows.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');

    td.colSpan = selected.columns.length + (currentRole === 'admin' ? 1 : 0);
    td.textContent = 'Tidak ada data yang sesuai.';

    tr.appendChild(td);
    tableBody.appendChild(tr);
  }

  const start = rows.length === 0
    ? 0
    : (currentPage - 1) * pageSize + 1;

  const end = usePagination
    ? Math.min(currentPage * pageSize, rows.length)
    : rows.length;

  document.querySelector('#admin-table-count').textContent =
    usePagination
      ? `${start}–${end} dari ${rows.length} data`
      : `${rows.length} dari ${dataStore[activeType].length} data`;

  const pagination = document.querySelector('#admin-pagination');

  pagination.hidden = !usePagination || totalPages <= 1;

  document.querySelector('#page-indicator').textContent =
    `${currentPage} / ${totalPages}`;

  document.querySelector('#page-prev').disabled =
    currentPage === 1;

  document.querySelector('#page-next').disabled =
    currentPage === totalPages;
}


function selectType(jenis) {
  activeType = jenis;
  currentPage = 1;
  searchInput.value = '';

  document.querySelectorAll('.admin-menu')
    .forEach((button) => {
      button.classList.remove('active');
    });

  const selectedButton = document.querySelector(
    `[data-jenis="${jenis}"]`
  );

  if (selectedButton) {
    selectedButton.classList.add('active');
  }

  renderTable();
}

document.querySelectorAll('[data-jenis]')
  .forEach((button) => {
    button.addEventListener('click', () => {
      selectType(button.dataset.jenis);
    });
  });

document.querySelector('.admin-menu:not([data-jenis])')
  .addEventListener('click', () => {
    selectType('drainase');
  });


searchInput.addEventListener('input', () => {
  currentPage = 1;
  renderTable();
});

document.querySelector('#page-prev').addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    renderTable();
  }
});

document.querySelector('#page-next').addEventListener('click', () => {
  currentPage++;
  renderTable();
});

addPointButton.addEventListener('click', () => {
  if (currentRole !== 'admin') return;
  editingCode = null;
  const dateRow = document.querySelector('#point-date-row');
  const dateInput = document.querySelector('#point-survey-date');

    dateRow.hidden = true;
    dateInput.disabled = true;
    dateInput.value = '';

  pointForm.reset();
  pointMessage.textContent = '';

  pointDialogTitle.textContent = 'Tambah Titik Genangan';
  savePointButton.textContent = 'Simpan Data';

  pointDialog.showModal();
});

function closePointDialog() {
  if (!savePointButton.disabled) {
    pointDialog.close();
  }
}

document.querySelector('#close-point-form')
  .addEventListener('click', closePointDialog);

document.querySelector('#cancel-point-form')
  .addEventListener('click', closePointDialog);

pointDialog.addEventListener('cancel', (event) => {
  if (savePointButton.disabled) {
    event.preventDefault();
  }
});


pointForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (currentRole !== 'admin') return;

  const isEditing = Boolean(editingCode);
  const kodeEdit = editingCode;
  const foto = pointPhotoInput.files[0];

  if (foto) {
    const validJpg =
      /\.(jpg|jpeg)$/i.test(foto.name) &&
      foto.type === 'image/jpeg';

    if (!validJpg || foto.size > 5 * 1024 * 1024) {
      pointMessage.textContent =
        'Gunakan foto JPG/JPEG maksimal 5 MB.';
      return;
    }
  }

  const payload = {
    Lokasi: document.querySelector('#point-location').value.trim(),
    Kategori: document.querySelector('#point-category').value,
    tinggi_genangan_cm: Number(
      document.querySelector('#point-height').value
    ),
    longitude: Number(
      document.querySelector('#point-longitude').value
    ),
    latitude: Number(
      document.querySelector('#point-latitude').value
    )
  };


if (isEditing) {
  const tanggalBaru = document.querySelector(
    '#point-survey-date'
  ).value;

  const tanggalLama = formatTanggalInput(
    dataStore.genangan.find(
      item => item.properties?.Name === kodeEdit
    )?.properties?.tanggal_survei
  );

  if (tanggalBaru && tanggalBaru !== tanggalLama) {
    payload.tanggal_survei = tanggalBaru;
  }
}

  pointMessage.textContent = '';
  savePointButton.disabled = true;
  savePointButton.textContent = 'Menyimpan...';

  try {
    const endpoint = isEditing
      ? `${API_URL}/admin/genangan/${encodeURIComponent(kodeEdit)}`
      : `${API_URL}/admin/genangan`;

    const response = await fetch(endpoint, {
      method: isEditing ? 'PATCH' : 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Gagal menyimpan data');
    }

    const kode = isEditing
      ? kodeEdit
      : result.data.properties.Name;

    let fotoError = null;

    if (foto) {
      try {
        const formData = new FormData();
        formData.append('foto', foto);

        const uploadResponse = await fetch(
          `${API_URL}/admin/genangan/${encodeURIComponent(kode)}/foto`,
          {
            method: 'POST',
            credentials: 'include',
            body: formData
          }
        );

        if (!uploadResponse.ok) {
          const uploadResult = await uploadResponse.json();
          throw new Error(
            uploadResult.message || 'Upload foto gagal'
          );
        }
      } catch (error) {
        fotoError = error.message;
      }
    }

    dataStore.genangan = await fetchData('genangan');

    updateStats();

    activeType = 'genangan';

    if (!isEditing) {
      searchInput.value = '';

      currentPage = Math.max(
        1,
        Math.ceil(dataStore.genangan.length / pageSize)
      );
    }

    renderTable();
    pointDialog.close();
    editingCode = null;

    if (fotoError) {
      alert(
        `Data ${kode} berhasil disimpan, tetapi foto gagal: ${fotoError}`
      );
    } else {
      alert(
        `${kode} berhasil ${isEditing ? 'diperbarui' : 'ditambahkan'}!`
      );
    }

  } catch (error) {
    pointMessage.textContent = error.message;

  } finally {
    savePointButton.disabled = false;
    savePointButton.textContent = isEditing
      ? 'Simpan Perubahan'
      : 'Simpan Data';
  }
});


tableBody.addEventListener('click', (event) => {
  const button = event.target.closest('[data-edit-point]');

  if (!button) return;

  const kode = button.dataset.editPoint;

  const feature = dataStore.genangan.find(
    item => item.properties?.Name === kode
  );

  if (!feature) return;

  const props = feature.properties;
  const coordinates = feature.geometry.coordinates;

  editingCode = kode;

  pointForm.reset();
  pointMessage.textContent = '';

  document.querySelector('#point-location').value =
    props.Lokasi ?? '';

  document.querySelector('#point-category').value =
    props.Kategori ?? 'Rendah';

  document.querySelector('#point-height').value =
    props.tinggi_genangan_cm ?? 0;

  document.querySelector('#point-longitude').value =
    coordinates[0];

  document.querySelector('#point-latitude').value =
    coordinates[1];

    const dateRow = document.querySelector('#point-date-row');
    const dateInput = document.querySelector('#point-survey-date');

    dateRow.hidden = false;
    dateInput.disabled = false;

    dateInput.value = formatTanggalInput(
    props.tanggal_survei
    );


  pointPhotoInput.value = '';

  pointDialogTitle.textContent =
    `Edit Titik Genangan ${kode}`;

  savePointButton.textContent = 'Simpan Perubahan';

  pointDialog.showModal();
});

tableBody.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-delete-point]');

  if (!button) return;

  const kode = button.dataset.deletePoint;

  const feature = dataStore.genangan.find(
    item => item.properties?.Name === kode
  );

  if (!feature) return;

  const lokasi = feature.properties?.Lokasi ?? 'Lokasi tidak tersedia';

  const yakin = window.confirm(
    `Yakin ingin menghapus ${kode}?\n\n` +
    `Lokasi: ${lokasi}\n\n` +
    `Data dan foto akan dihapus secara permanen.`
  );

  if (!yakin) return;

  button.disabled = true;
  button.textContent = 'Menghapus...';

  try {
    const response = await fetch(
      `${API_URL}/admin/genangan/${encodeURIComponent(kode)}`,
      {
        method: 'DELETE',
        credentials: 'include'
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Gagal menghapus data');
    }

    dataStore.genangan = await fetchData('genangan');

    updateStats();
    renderTable();

    if (result.photoWarning) {
      alert(
        `${kode} berhasil dihapus.\n\n${result.photoWarning}`
      );
    } else {
      alert(`${kode} berhasil dihapus!`);
    }

  } catch (error) {
    alert(error.message);

    button.disabled = false;
    button.textContent = 'Hapus';
  }
});

async function initAdmin() {
  const status = document.querySelector('#api-status');

  try {
    const [drainase, genangan, wilayah] = await Promise.all([
      fetchData('drainase'),
      fetchData('genangan'),
      fetchData('wilayah')
    ]);

    dataStore.drainase = drainase;
    dataStore.genangan = genangan;
    dataStore.wilayah = wilayah;

    updateStats();
    renderTable();

    status.textContent = 'API Terhubung';
    status.classList.add('connected');

  } catch (error) {
    status.textContent = 'API Tidak Terhubung';
    status.classList.add('disconnected');

    tableBody.replaceChildren();

    const row = document.createElement('tr');
    const cell = document.createElement('td');

    cell.textContent =
      'Tidak dapat memuat data. Pastikan backend berjalan pada port 3001.';

    row.appendChild(cell);
    tableBody.appendChild(row);

    console.error(error);
  }
}


const layerDialog = document.querySelector('#layer-edit-dialog');
const layerForm = document.querySelector('#layer-edit-form');
const layerMessage = document.querySelector('#layer-edit-message');
const layerSaveButton = document.querySelector('#save-layer-edit');

let editingLayer = null;

tableBody.addEventListener('click', (event) => {
  const button = event.target.closest('[data-edit-layer]');

  if (!button) return;

  const jenis = button.dataset.layerType;
  const kode = button.dataset.editLayer;

  const feature = dataStore[jenis]?.find(
    item => item.properties?.Name === kode
  );

  if (!feature) return;

  const props = feature.properties;

const namaAwal = props.Nama ??
  (jenis === 'drainase'
    ? props.Lokasi ?? ''
    : props.Kelurahan ?? '');

const tanggalAwal = formatTanggalInput(
  props.tanggal_survei
);

editingLayer = {
  jenis,
  kode,
  namaAwal,
  tanggalAwal
};
  layerForm.reset();
  layerMessage.textContent = '';

  document.querySelector('#layer-edit-title').textContent =
    jenis === 'drainase'
      ? `Edit Jaringan Drainase ${kode}`
      : `Edit Area Survei ${kode}`;

  document.querySelector('#layer-edit-code').value = kode;

  document.querySelector('#layer-edit-name').value =
    props.Nama ??
    (jenis === 'drainase'
      ? props.Lokasi ?? ''
      : props.Kelurahan ?? '');

  document.querySelector('#layer-edit-date').value = tanggalAwal;
  document.querySelector('#layer-edit-date-hint').hidden = Boolean(tanggalAwal);

  layerDialog.showModal();
});

document.querySelector('#cancel-layer-edit')
  .addEventListener('click', () => {
    layerDialog.close();
    editingLayer = null;
  });

layerDialog.addEventListener('close', () => {
  editingLayer = null;
});

layerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (currentRole !== 'admin') return;
  if (!editingLayer) return;

  const { jenis, kode, namaAwal, tanggalAwal } = editingLayer;
  const nama = document.querySelector('#layer-edit-name').value.trim();
  const tanggal = document.querySelector('#layer-edit-date').value;
  const foto = document.querySelector('#layer-edit-photo').files[0];
  const perubahan = {};

  if (nama !== namaAwal) {
    if (!nama) {
      layerMessage.textContent = 'Nama tidak boleh kosong.';
      return;
    }
    perubahan.Nama = nama;
  }

  if (tanggal && tanggal !== tanggalAwal) {
    perubahan.tanggal_survei = tanggal;
  }

  if (foto && (!/\.jpe?g$/i.test(foto.name) ||
      foto.type !== 'image/jpeg' || foto.size > 5 * 1024 * 1024)) {
    layerMessage.textContent = 'Foto harus JPG/JPEG maksimal 5 MB.';
    return;
  }

  if (Object.keys(perubahan).length === 0 && !foto) {
    layerMessage.textContent = 'Belum ada perubahan yang dipilih.';
    return;
  }

  layerSaveButton.disabled = true;
  layerSaveButton.textContent = 'Menyimpan...';
  layerMessage.textContent = '';

  let dataTersimpan = false;
  let fotoError = null;

  try {
    if (Object.keys(perubahan).length > 0) {
      const response = await fetch(
        `${API_URL}/admin/layer/${jenis}/${encodeURIComponent(kode)}`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(perubahan)
        }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || 'Gagal menyimpan perubahan');
      }
      dataTersimpan = true;
    }

    if (foto) {
      const formData = new FormData();
      formData.append('foto', foto);
      try {
        const response = await fetch(
          `${API_URL}/admin/layer/${jenis}/${encodeURIComponent(kode)}/foto`,
          { method: 'POST', credentials: 'include', body: formData }
        );
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.message || 'Gagal mengunggah foto');
        }
        dataTersimpan = true;
      } catch (error) {
        fotoError = error.message;
      }
    }

    dataStore[jenis] = await fetchData(jenis);
    updateStats();
    renderTable();

    if (fotoError && !dataTersimpan) {
      layerMessage.textContent = `Foto gagal diunggah: ${fotoError}`;
      return;
    }

    layerDialog.close();
    alert(fotoError
      ? `Data ${kode} tersimpan, tetapi foto gagal: ${fotoError}`
      : `Data ${kode} berhasil diperbarui!`);
  } catch (error) {
    layerMessage.textContent = error.message;
  } finally {
    layerSaveButton.disabled = false;
    layerSaveButton.textContent = 'Simpan Perubahan';
  }
});

const profileToggle = document.querySelector('#admin-profile-toggle');
const profileMenu = document.querySelector('#admin-profile-menu');
const logoutButton = document.querySelector('#admin-logout');

function closeProfileMenu() {
  profileMenu.hidden = true;
  profileToggle.setAttribute('aria-expanded', 'false');
}

profileToggle.addEventListener('click', () => {
  const willOpen = profileMenu.hidden;
  profileMenu.hidden = !willOpen;
  profileToggle.setAttribute('aria-expanded', String(willOpen));
});

document.addEventListener('click', (event) => {
  if (!document.querySelector('#admin-profile').contains(event.target)) {
    closeProfileMenu();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeProfileMenu();
});

async function checkAdminSession() {
  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      credentials: 'include',
      cache: 'no-store'
    });

    if (response.status === 401) {
      window.location.replace('/login.html');
      return;
    }

    if (!response.ok) {
      throw new Error('Backend belum dapat memeriksa sesi admin.');
    }

    const account = await response.json();
    if (!account.authenticated) {
      window.location.replace('/login.html');
      return;
    }

    if (account.role !== 'admin') {
      window.location.replace('/index.html');
      return;
    }

    currentRole = account.role === 'admin' ? 'admin' : 'user';
    const isAdmin = currentRole === 'admin';
    const roleName = isAdmin ? 'Administrator' : 'Pengguna';
    document.querySelector('#header-role-badge').textContent = isAdmin
      ? 'PANEL ADMIN' : 'PANEL PENGGUNA';
    document.querySelector('#admin-profile-role').textContent = roleName;
    document.querySelector('#admin-menu-role').textContent = `${roleName} · Sesi aktif`;
    document.querySelector('#admin-heading-role').textContent = isAdmin ? 'Admin.' : 'Pengguna.';
    document.querySelector('#admin-sidebar-heading').textContent = isAdmin
      ? 'DrainScope Admin' : 'DrainScope Pengguna';
    document.querySelector('#admin-sidebar-subtitle').textContent = isAdmin
      ? 'Panel pengelolaan data' : 'Panel informasi survei';
    document.querySelector('#admin-sidebar-role-title').textContent = isAdmin
      ? 'Pengelolaan data' : 'Mode lihat data';
    document.querySelector('#admin-sidebar-role-detail').textContent = isAdmin
      ? 'Point: CRUD · Line dan Area: Edit'
      : 'Akun pengguna hanya dapat melihat data';

    const username = String(account.username || (isAdmin ? 'admin' : 'user'));
    const initial = username.trim().charAt(0).toUpperCase() || 'A';
    document.querySelector('#admin-profile-username').textContent = username;
    document.querySelector('#admin-menu-username').textContent = username;
    document.querySelector('#admin-profile-avatar').textContent = initial;
    document.querySelector('#admin-menu-avatar').textContent = initial;

    document.querySelector('#admin-main').hidden = false;
    await initAdmin();
  } catch (error) {
    console.error('Tidak dapat memeriksa sesi:', error);
    document.querySelector('#admin-main').hidden = false;
    const status = document.querySelector('#api-status');
    status.textContent = 'Koneksi backend terputus. Muat ulang halaman.';
    status.classList.add('disconnected');
  }
}

logoutButton.addEventListener('click', async () => {
  logoutButton.disabled = true;
  logoutButton.textContent = 'Keluar...';

  try {
    const response = await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      credentials: 'include'
    });

    if (!response.ok) throw new Error('Gagal logout');
    window.location.replace('/login.html');
  } catch (error) {
    console.error(error);
    logoutButton.disabled = false;
    logoutButton.textContent = '↪ Keluar dari akun';
    alert('Logout gagal. Periksa koneksi backend.');
  }
});

checkAdminSession();
