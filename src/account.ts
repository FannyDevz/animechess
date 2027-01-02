// Akun pemain: tombol di kepala halaman dan jendela masuk. Bermain tetap bisa tanpa akun.
import { inApp } from './app';
import { closeX, confirmDialog } from './confirm';
import { tr } from './i18n';
import { server } from './server-url';

interface User { name: string; email: string }
interface Methods { google: boolean; email: boolean }

class AccountError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(code);
  }
}

/** Ke server akun. Cookie masuk ikut terkirim; kegagalan selalu berupa AccountError. */
const api = <T>(path: string, body?: object) => call<T>(`/auth${path}`, body);
export async function call<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(`${server}${path}`, {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  }).catch(() => null);
  const data = await res?.json().catch(() => null);
  if (!res?.ok) throw new AccountError(data?.code ?? '', res?.status ?? 0);
  return data as T;
}

export function errorText(error: unknown): string {
  const { code, status } = error instanceof AccountError ? error : { code: '', status: 0 };
  const known: Record<string, string> = {
    INVALID_EMAIL: tr('That email address is not valid.', 'Alamat email itu tidak valid.'),
    INVALID_OTP: tr('Wrong code. Check the email and try again.', 'Kode salah. Periksa email lalu coba lagi.'),
    OTP_EXPIRED: tr('That code has expired. Ask for a new one.', 'Kode itu sudah kedaluwarsa. Minta kode baru.'),
    TOO_MANY_ATTEMPTS: tr('Too many wrong codes. Ask for a new one.', 'Terlalu banyak kode salah. Minta kode baru.'),
    INVALID_NAME: tr('Use 3 to 20 letters or numbers. Spaces, dots, dashes and underscores can go in between.', 'Pakai 3 sampai 20 huruf atau angka. Spasi, titik, strip, dan garis bawah boleh di tengah.'),
    MAIL_FAILED: tr('The email could not be sent. Try again in a moment.', 'Email gagal dikirim. Coba lagi sebentar.'),
    CHESSCOM_NOT_FOUND: tr('No active chess.com account has that username.', 'Tidak ada akun chess.com aktif dengan nama itu.'),
    CHESSCOM_FEW_GAMES: tr('That account needs at least 10 Rapid games on chess.com.', 'Akun itu harus punya paling sedikit 10 permainan Rapid di chess.com.'),
    CHESSCOM_NO_CODE: tr('The code is not visible yet. chess.com can take a few hours to update. Leave it there and check again later; the code stays the same.', 'Kodenya belum terlihat. chess.com bisa butuh beberapa jam untuk memperbarui. Biarkan kodenya di sana lalu periksa lagi nanti; kodenya tetap sama.'),
    CHESSCOM_TAKEN: tr('That chess.com account is already used by another player here.', 'Akun chess.com itu sudah dipakai pemain lain di sini.'),
    CHESSCOM_LATE: tr('You already have a Normal rating, so the starting rating can no longer change.', 'Anda sudah punya nilai Normal, jadi nilai awalnya tidak bisa diubah lagi.'),
    CHESSCOM_DOWN: tr('chess.com is not answering. Try again in a moment.', 'chess.com tidak menjawab. Coba lagi sebentar.'),
    BANNED: tr('This account is banned for breaking the rules. If you think this is a mistake, message us on Instagram.', 'Akun ini dibanned karena melanggar ketentuan. Kalau menurut Anda ini keliru, kirim pesan ke Instagram kami.'),
    NOT_ADMIN: tr('This account is not an admin.', 'Akun ini bukan admin.'),
    ADMIN_SAFE: tr('Admins cannot be banned.', 'Admin tidak bisa dibanned.'),
    NAME_TAKEN: tr('Another player already uses that name.', 'Nama itu sudah dipakai pemain lain.'),
    FRIEND_NOT_FOUND: tr('No player has that name. Check the spelling.', 'Tidak ada pemain dengan nama itu. Periksa ejaannya.'),
    FRIEND_SELF: tr('That is your own name.', 'Itu nama Anda sendiri.'),
    FRIEND_FULL: tr('One of you has too many friends or open requests.', 'Salah satu dari kalian sudah punya terlalu banyak teman atau permintaan.'),
    FRIEND_BLOCKED: tr('You blocked this player. Unblock them first.', 'Anda memblokir pemain ini. Buka blokirnya dulu.'),
    FRIEND_AWAY: tr('Your friend just left or is in a game. Try again later.', 'Teman Anda baru saja pergi atau sedang bermain. Coba lagi nanti.'),
    SESSION_EXPIRED: tr('For safety, sign out, sign in again, then delete your account.', 'Demi keamanan, keluar dan masuk lagi, lalu hapus akun.'),
  };
  if (known[code]) return known[code];
  if (status === 429) return tr('Too many tries. Wait a minute, then try again.', 'Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.');
  return tr('Cannot reach the server. Try again in a moment.', 'Tidak bisa menghubungi server. Coba lagi sebentar.');
}

export const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="7.5" r="4.5"/><path d="M3 21c0-4.4 4-7 9-7s9 2.6 9 7z"/></svg>';

let methods: Methods | undefined;
/** Login lewat kode email disembunyikan dulu; server tetap mendukungnya. Ubah ke true untuk menampilkannya lagi. */
const EMAIL_LOGIN = false;
let user: User | null = null;
let button: HTMLButtonElement | undefined;

let asked = false;
/** Benar setelah server menjawab, atau gagal dihubungi. */
export const accountsAsked = () => asked;
/** Benar kalau server menyediakan akun dan peringkat. */
export const accountsOn = () => !!methods;
export const signedIn = () => !!user;
/** Nama pemain, sudah aman untuk HTML. */
export const userName = () => escape(user?.name ?? '');
/** Halaman permainan tidak memeriksa akun; tanda ini memberi tahu apakah statusnya perlu dikabarkan ke teman. */
const SIGNED_IN = 'signed-in';
export const wasSignedIn = () => localStorage.getItem(SIGNED_IN) === '1';

/** Jumlah permintaan teman, terlihat di menu utama. */
export function showRequests(count: number) {
  const badge = document.querySelector<HTMLElement>('.tabbar .count');
  if (!badge) return;
  badge.hidden = !count;
  badge.textContent = String(count);
  badge.ariaLabel = tr(`${count} requests`, `${count} permintaan`);
}

function showUser(next: User | null) {
  user = next;
  if (user) localStorage.setItem(SIGNED_IN, '1');
  else localStorage.removeItem(SIGNED_IN);
  const label = user?.name ?? tr('Sign in', 'Masuk');
  button!.ariaLabel = user ? tr(`Profile: ${label}`, `Profil: ${label}`) : label;
  button!.ariaHasPopup = user ? null : 'dialog';
  button!.classList.toggle('primary', !user);
  button!.innerHTML = `${ICON}<span class="nav-label">${escape(label)}</span>`;
  showRequests(0);
  // Lobi dan halaman peringkat bergantung pada siapa yang masuk.
  dispatchEvent(new Event('account'));
}

/** Dipasang hanya kalau server menyediakan cara masuk; server lama tidak mengenal alamat ini. */
export async function mountAccount(tools: Element) {
  const found = server && await fetch(`${server}/methods`).then((r) => (r.ok ? (r.json() as Promise<Methods>) : r.status < 500 ? { google: false, email: false } : null)).catch(() => null);
  if (found) found.email &&= EMAIL_LOGIN;
  // Google menolak login dari dalam aplikasi Android; di sana bermain sebagai tamu dulu.
  if (found && inApp) found.google = false;
  const first = !asked;
  asked = true;
  if (!found || (!found.google && !found.email)) {
    if (first) dispatchEvent(new Event('account'));
    if (server && !found) setTimeout(() => void mountAccount(tools), 5000); // server sedang mati: tombol masuk muncul begitu ia kembali
    return;
  }
  methods = found;
  const session = await api<{ user: User } | null>('/get-session').catch(() => null);
  button = document.createElement('button');
  button.type = 'button';
  button.className = 'tool account-button';
  // Sudah masuk: menuju profil. Belum: langsung ke jendela masuk.
  button.addEventListener('click', () => (user ? location.assign('/#profil') : openAccount()));
  showUser(session?.user ?? null);
  tools.prepend(button);
  // Kembali dari Google tanpa berhasil masuk. Server hanya menolak membuat sesi untuk akun yang dibanned.
  const url = new URL(location.href);
  const error = url.searchParams.get('error');
  if (!error) return;
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  history.replaceState(null, '', url);
  openAccount(error === 'unable_to_create_session' ? errorText(new AccountError('BANNED', 403)) : tr('Google sign-in did not finish. Try again.', 'Masuk lewat Google belum berhasil. Coba lagi.'));
}

async function signOut() {
  await api('/sign-out', {});
  showUser(null);
}
/** Keluar langsung dari halaman profil; kegagalannya ditulis di jendela akun. */
export const quitAccount = () => signOut().catch((e) => openAccount(errorText(e)));

// Warna dan bentuk mengikuti pedoman tombol masuk Google; jangan diwarnai ulang.
const GOOGLE_LOGO = `<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;

const signInView = (email: string) => `
  <h2 id="account-title">${tr('Sign in', 'Masuk')}</h2>
  <p>${tr('You can also play without an account.', 'Anda juga bisa bermain tanpa akun.')}</p>
  ${methods?.google ? `<button type="button" class="button google" data-do="google">${GOOGLE_LOGO}${tr('Continue with Google', 'Lanjut dengan Google')}</button>` : ''}
  ${methods?.email ? `<form data-form="email">
    <label for="account-email">Email</label>
    <input id="account-email" name="email" type="email" autocomplete="email" required value="${escape(email)}" />
    <button class="button primary">${tr('Send me a code', 'Kirim kode')}</button>
  </form>` : ''}`;

const codeView = (email: string) => `
  <h2 id="account-title">${tr('Check your email', 'Periksa email Anda')}</h2>
  <p>${tr(`We sent a 6-digit code to ${escape(email)}. It works for 10 minutes.`, `Kode 6 angka sudah dikirim ke ${escape(email)}. Berlaku 10 menit.`)}</p>
  <form data-form="code">
    <label for="account-code">${tr('Code', 'Kode')}</label>
    <input id="account-code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required />
    <button class="button primary">${tr('Sign in', 'Masuk')}</button>
  </form>
  <button type="button" class="choose-cancel" data-do="back">${tr('New code or another email', 'Kode baru atau email lain')}</button>`;

const profileView = (me: User) => `
  <h2 id="account-title">${tr('Your account', 'Akun Anda')}</h2>
  <p>${escape(me.email)}</p>
  <form data-form="name">
    <label for="account-name">${tr('Display name', 'Nama tampil')}</label>
    <input id="account-name" name="name" autocomplete="nickname" minlength="3" maxlength="20" required value="${escape(me.name)}" />
    <button class="button primary">${tr('Save name', 'Simpan nama')}</button>
  </form>
  <button type="button" class="button" data-do="chesscom">${tr('Starting rating from chess.com', 'Nilai awal dari chess.com')}</button>
  <div class="account-actions">
    <button type="button" data-do="signout">${tr('Sign out', 'Keluar')}</button>
    <button type="button" class="account-delete" data-do="delete">${tr('Delete account', 'Hapus akun')}</button>
  </div>`;

interface Import { username: string; proof: string; rating: number; done: boolean }

const importView = () => `
  <h2 id="account-title">${tr('Starting rating from chess.com', 'Nilai awal dari chess.com')}</h2>
  <p>${tr('Use your chess.com Rapid rating as your first Normal rating here, up to 2000. This works once, before your first ranked Normal game.', 'Pakai nilai Rapid chess.com sebagai nilai Normal pertama Anda di sini, paling tinggi 2000. Hanya bisa sekali, sebelum permainan peringkat Normal pertama.')}</p>
  <form data-form="chesscom">
    <label for="account-chesscom">${tr('chess.com username', 'Nama pengguna chess.com')}</label>
    <input id="account-chesscom" name="chesscom" autocomplete="off" autocapitalize="none" spellcheck="false" minlength="2" maxlength="25" required />
    <button class="button primary">${tr('Look up rating', 'Lihat nilainya')}</button>
  </form>
  <button type="button" class="choose-cancel" data-do="back">${tr('Back to account', 'Kembali ke akun')}</button>`;

const proofView = ({ username, proof, rating }: Import) => `
  <h2 id="account-title">${tr(`Starting rating: ${rating}`, `Nilai awal: ${rating}`)}</h2>
  <p>${tr(`Show that ${escape(username)} is yours: on chess.com, open Settings, Profile, and put this code in Location.`, `Buktikan bahwa ${escape(username)} milik Anda: di chess.com, buka Settings, Profile, lalu tulis kode ini di kolom Location.`)}</p>
  <form data-form="proof">
    <label for="account-proof">${tr('Your code', 'Kode Anda')}</label>
    <input id="account-proof" readonly value="${proof}" />
    <button type="button" class="button" data-do="copy">${tr('Copy code', 'Salin kode')}</button>
    <p>${tr('chess.com can take a few hours to show the change. The code stays the same, so you can close this and come back. Remove it once your rating is set.', 'chess.com bisa butuh beberapa jam untuk menampilkan perubahannya. Kodenya tetap sama, jadi jendela ini boleh ditutup dulu. Hapus kodenya setelah nilai Anda terpasang.')}</p>
    <button class="button primary">${tr('Check the code', 'Periksa kode')}</button>
  </form>
  <button type="button" class="choose-cancel" data-do="chesscom">${tr('Another username', 'Nama pengguna lain')}</button>`;

export function openAccount(error = '') {
  if (document.querySelector('dialog.account')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm choose account';
  dialog.setAttribute('aria-labelledby', 'account-title');
  let email = '';
  let chesscom = '';

  const show = (view: string, problem = '', done = '') => {
    dialog.innerHTML = `${closeX('data-do="close"')}${view}<p role="alert">${problem}</p><p role="status">${done}</p>`;
    dialog.querySelector('input')?.focus();
  };
  const start = () => show(user ? profileView(user) : signInView(email));
  /** Menjalankan satu perintah: semua tombol dikunci, dan kegagalannya ditulis di jendela yang sama. */
  const run = async (task: () => Promise<void>) => {
    const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button:not([data-do="close"])')];
    for (const b of buttons) b.disabled = true;
    dialog.querySelector('[role="alert"]')!.textContent = '';
    dialog.querySelector('[role="status"]')!.textContent = tr('One moment…', 'Sebentar…');
    try {
      await task();
    } catch (e) {
      dialog.querySelector('[role="alert"]')!.textContent = errorText(e);
      dialog.querySelector('[role="status"]')!.textContent = '';
    }
    for (const b of buttons) b.disabled = false;
  };

  const actions: Record<string, () => unknown> = {
    close: () => dialog.close(),
    back: start,
    chesscom: () => show(importView()),
    async copy() {
      const input = dialog.querySelector<HTMLInputElement>('#account-proof')!;
      input.select();
      await navigator.clipboard.writeText(input.value).then(() => (dialog.querySelector('[role="status"]')!.textContent = tr('Code copied.', 'Kode tersalin.')), () => {});
    },
    google: () => run(async () => {
      const { url } = await api<{ url: string }>('/sign-in/social', { provider: 'google', callbackURL: location.href, errorCallbackURL: location.href });
      location.assign(url);
    }),
    signout: () => run(async () => {
      await signOut();
      start();
    }),
    async delete() {
      dialog.close();
      const sure = await confirmDialog({
        title: tr('Delete your account?', 'Hapus akun Anda?'),
        text: tr('Your name and email are erased from our server. This cannot be undone.', 'Nama dan email Anda dihapus dari server kami. Ini tidak bisa dibatalkan.'),
        confirm: tr('Yes, delete', 'Ya, hapus'),
        danger: true,
        icon: '⚠︎',
      });
      if (!sure) return openAccount();
      try {
        await api('/delete-user', {});
        showUser(null);
        openAccount();
      } catch (e) {
        openAccount(errorText(e));
      }
    },
  };
  const forms: Record<string, (value: string) => Promise<void>> = {
    async email(value) {
      await api('/email-otp/send-verification-otp', { email: value, type: 'sign-in' });
      email = value;
      show(codeView(email));
    },
    async code(value) {
      showUser((await api<{ user: User }>('/sign-in/email-otp', { email, otp: value })).user);
      show(profileView(user!), '', tr('You are signed in.', 'Anda sudah masuk.'));
    },
    async chesscom(value) {
      const found = await call<Import>('/chesscom', { username: value });
      chesscom = found.username;
      show(proofView(found));
    },
    async proof() {
      const { rating } = await call<Import>('/chesscom', { username: chesscom, confirm: true });
      dispatchEvent(new Event('account')); // halaman peringkat ikut diperbarui
      show(profileView(user!), '', tr(`Your Normal rating now starts at ${rating}. You can remove the code from chess.com.`, `Nilai Normal Anda sekarang mulai dari ${rating}. Kodenya boleh dihapus dari chess.com.`));
    },
    async name(value) {
      await api('/update-user', { name: value });
      showUser((await api<{ user: User }>('/get-session')).user);
      show(profileView(user!), '', tr('Name saved.', 'Nama tersimpan.'));
    },
  };

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) return dialog.close(); // klik di luar kotak
    const name = (event.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do;
    if (name) void actions[name]();
  });
  dialog.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const value = form.querySelector('input')!.value.trim();
    void run(() => forms[form.dataset.form!](value));
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  start();
  dialog.querySelector('[role="alert"]')!.textContent = error;
}
