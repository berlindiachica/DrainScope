
import { initLayout } from './common.js';

initLayout();

const API_URL = import.meta.env.DEV
  ? `http://${window.location.hostname}:3001/api`
  : '/api';
  
function tujuanLogin(role) {
  return role === 'admin' ? '/admin.html' : '/index.html';
}

const loginForm = document.querySelector('#login-form');
const usernameInput = document.querySelector('#username');
const passwordInput = document.querySelector('#password');
const loginMessage = document.querySelector('#login-message');
const loginButton = document.querySelector('#login-button');
const togglePassword = document.querySelector('#toggle-password');

togglePassword.addEventListener('click', () => {
  const isHidden = passwordInput.type === 'password';

  passwordInput.type = isHidden ? 'text' : 'password';
  togglePassword.textContent = isHidden ? 'Sembunyikan' : 'Lihat';
  togglePassword.setAttribute('aria-pressed', String(isHidden));
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const username = usernameInput.value.trim();
  const password = passwordInput.value;

  loginMessage.textContent = '';
  loginButton.disabled = true;
  loginButton.textContent = 'Memverifikasi akun...';

  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        username,
        password
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Login gagal');
    }

    if (result.role !== 'admin' && result.role !== 'user') {
      throw new Error('Peran akun tidak dikenali');
    }

    passwordInput.value = '';
    window.location.replace(tujuanLogin(result.role));

  } catch (error) {
    loginMessage.textContent =
      error instanceof TypeError
        ? 'Tidak dapat terhubung ke server. Periksa backend.'
        : error.message;

    loginButton.disabled = false;
    loginButton.textContent = 'Masuk';
  }
});
