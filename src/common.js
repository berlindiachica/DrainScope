import './style.css';
import './account-menu.css';

// Folder public/ otomatis dapat diakses dari alamat /data/... oleh Vite.
const files = {
  drainase: '/data/drainase.json',
  genangan: '/data/titik_genangan.json',
  wilayah: '/data/wilayah.json',
};

// Membaca 3 file GeoJSON sekaligus.
export async function loadData() {
  const entries = await Promise.all(Object.entries(files).map(async ([key, url]) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Gagal mengambil ${url} (HTTP ${response.status})`);
    const data = await response.json();
    if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
      throw new Error(`${url} harus bertipe GeoJSON FeatureCollection.`);
    }
    return [key, data];
  }));
  return Object.fromEntries(entries);
}

export function initLayout() {
  const year = document.querySelector('#year');
  if (year) year.textContent = new Date().getFullYear();
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.nav-links');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const isOpen = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });
  }
  initPublicAccount();
}

export function countCondition(features, target) {
  return features.filter((feature) => {

    const kondisi = feature.properties?.Kondisi
      ?? feature.properties?.kondisi;

    return String(kondisi ?? "").trim().toLowerCase()
      === String(target).trim().toLowerCase();

  }).length;
}

export function showError(message) {
  const warning = document.createElement('div');
  warning.className = 'notice-inline';
  warning.style.color = '#a93a45';
  warning.textContent = `⚠ ${message}. Periksa file GeoJSON dan Console (F12).`;
  document.querySelector('main')?.prepend(warning);
  console.error(message);
}

const API_URL = `http://${window.location.hostname}:3001/api`;

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function initPublicAccount() {
  const headerRight = document.querySelector('.site-header .header-right');
  if (!headerRight || !headerRight.querySelector('.academic-info')) return;
  if (headerRight.querySelector('.ds-account')) return;

  headerRight.classList.add('ds-public-header');
  const root = createElement('div', 'ds-account');
  root.hidden = true;
  headerRight.append(root);

  function showLogin() {
    root.replaceChildren();
    const link = createElement('a', 'ds-login-link', 'Masuk');
    link.href = '/login.html';
    root.append(link);
    root.hidden = false;
  }

  function showProfile(account) {
    root.replaceChildren();
    const username = String(account.username || account.role || 'Pengguna');
    const roleLabel = account.role === 'admin' ? 'Administrator' : 'Pengguna';
    const initial = username.trim().slice(0, 1).toUpperCase() || 'U';
    const button = createElement('button', 'ds-account-button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'true');
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-label', `Akun ${username}, buka menu`);

    const avatar = createElement('span', 'ds-account-avatar', initial);
    avatar.setAttribute('aria-hidden', 'true');
    const label = createElement('span', 'ds-account-label');
    label.append(
      createElement('strong', '', username),
      createElement('small', '', roleLabel)
    );
    button.append(avatar, label, createElement('span', 'ds-account-chevron', '⌄'));

    const menu = createElement('div', 'ds-account-menu');
    menu.hidden = true;
    const header = createElement('div', 'ds-account-menu-head');
    header.append(
      createElement('span', 'ds-account-avatar', initial),
      (() => {
        const accountInfo = createElement('span', 'ds-account-menu-info');
        accountInfo.append(
          createElement('strong', '', username),
          createElement('small', '', `${roleLabel} · Sesi aktif`)
        );
        return accountInfo;
      })()
    );
    menu.append(header, createElement('div', 'ds-account-menu-separator'));

    if (account.role === 'admin') {
      const adminLink = createElement('a', 'ds-account-menu-link', 'Buka Dashboard Admin');
      adminLink.href = '/admin.html';
      menu.append(adminLink);
    }

    const logout = createElement('button', 'ds-account-logout', 'Keluar dari akun');
    logout.type = 'button';
    const feedback = createElement('p', 'ds-account-error');
    feedback.setAttribute('role', 'alert');
    menu.append(logout, feedback);

    function setOpen(open) {
      menu.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
    }

    button.addEventListener('click', () => setOpen(menu.hidden));
    document.addEventListener('click', (event) => {
      if (!root.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') setOpen(false);
    });

    logout.addEventListener('click', async () => {
      logout.disabled = true;
      logout.textContent = 'Mengeluarkan...';
      feedback.textContent = '';
      try {
        const response = await fetch(`${API_URL}/auth/logout`, {
          method: 'POST',
          credentials: 'include'
        });
        if (!response.ok) throw new Error('Logout gagal. Periksa koneksi backend.');
        window.location.replace('/login.html');
      } catch (error) {
        feedback.textContent = error.message;
        logout.disabled = false;
        logout.textContent = 'Keluar dari akun';
      }
    });

    root.append(button, menu);
    root.hidden = false;
  }

  fetch(`${API_URL}/auth/me`, {
    credentials: 'include',
    cache: 'no-store'
  })
    .then(async (response) => {
      if (!response.ok) return null;
      return response.json();
    })
    .then((account) => {
      if (account?.authenticated && ['admin', 'user'].includes(account.role)) {
        showProfile(account);
      } else {
        showLogin();
      }
    })
    .catch(() => showLogin());
}
