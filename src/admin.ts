// Halaman admin: laporan dan daftar pemain. Hak aksesnya diperiksa server di tiap permintaan, bukan di sini.
import type { AdminList, AdminUser, Ban, ReportedUser } from '../server/admin-types';
import type { Reason } from '../server/friend-types';
import { accountsOn, call, errorText, escape, openAccount, signedIn } from './account';
import { ADMIN_PAGE, BAN_DAYS } from './admin-rules';
import { closeX, confirmDialog } from './confirm';
import { tr } from './i18n';
import { localizePage } from './i18n-dom';
import { hideLoader } from './loader';
import { MODE_NAME } from './prefs';
import './style.css';
import { mountTopbar } from './topbar';

const root = document.getElementById('admin')!;
const date = new Intl.DateTimeFormat(tr('en-GB', 'id-ID'), { dateStyle: 'medium' });
const REASON: Record<Reason, string> = {
  cheat: tr('Cheating', 'Curang'), quit: tr('Stalling', 'Mengulur waktu'), name: tr('Offensive name', 'Nama tidak pantas'), rude: tr('Annoying emotes', 'Emote mengganggu'),
};

let reports: ReportedUser[] = [];
let list: AdminList = { users: [], total: 0 };
let text = '';
let banned = false;
let page = 0;
let round = 0; // jawaban pencarian lama dibuang

const banText = ({ until, reason }: Ban) => `${until ? tr(`Banned until ${date.format(until)}`, `Dibanned sampai ${date.format(until)}`) : tr('Banned for good', 'Dibanned selamanya')}${reason ? `: ${escape(reason)}` : ''}`;
const button = (action: string, user: AdminUser, label: string, kind = '') => `<button type="button" class="button ${kind}" data-act="${action}" data-user="${escape(user.id)}" aria-label="${label}: ${escape(user.name)}">${label}</button>`;
const ratings = (user: AdminUser) => (['normal', 'custom'] as const).flatMap((m) => (user.ratings[m] === undefined ? [] : `${MODE_NAME[m]} ${user.ratings[m]}`)).join(', ');

function row(user: AdminUser, details = '', extra = ''): string {
  const facts = [tr(`Joined ${date.format(user.joined)}`, `Bergabung ${date.format(user.joined)}`), ratings(user), !details && user.reports ? tr(`${user.reports} open reports`, `${user.reports} laporan menunggu`) : ''].filter(Boolean).join('. ');
  return `<li><span class="friend-name">${escape(user.name)}<small>${facts}</small>${user.ban ? `<small class="banned-note">${banText(user.ban)}</small>` : ''}${details}</span>
    <span class="acts">${user.admin ? `<small>${tr('Admin', 'Admin')}</small>` : `${user.ban ? button('unban', user, tr('Lift ban', 'Buka ban')) : button('ban', user, 'Ban', 'cancel')}${button('rename', user, tr('Reset name', 'Reset nama'))}`}${extra}</span></li>`;
}

const reportList = (items: ReportedUser['reports']) => `<ul class="report-list">${items.map(({ reporter, reason, game, at }) =>
  `<li><span>${REASON[reason]}, ${date.format(at)}, ${tr('by', 'dari')} ${reporter ? escape(reporter) : tr('a deleted account', 'akun yang sudah dihapus')}</span>${game ? ` <a href="/${game.mode === 'custom' ? 'custom' : 'normal'}.html?replay=${game.id}&admin" target="_blank">${tr('Watch the game', 'Lihat permainannya')}</a>` : ''}</li>`).join('')}</ul>`;

function paint() {
  const pages = Math.max(1, Math.ceil(list.total / ADMIN_PAGE));
  root.querySelector('#reports')!.innerHTML = reports.length
    ? `<ul class="friends">${reports.map(({ user, reports }) => row(user, reportList(reports), button('dismiss', user, tr('Ignore', 'Abaikan')))).join('')}</ul>`
    : `<p class="subtitle">${tr('No open reports.', 'Tidak ada laporan yang menunggu.')}</p>`;
  root.querySelector('#count')!.textContent = tr(`${list.total} players`, `${list.total} pemain`);
  root.querySelector('#players')!.innerHTML = (list.users.length ? `<ul class="friends">${list.users.map((u) => row(u)).join('')}</ul>` : `<p class="subtitle">${tr('No player matches.', 'Tidak ada pemain yang cocok.')}</p>`)
    + (pages < 2 ? '' : `<div class="pager" role="group" aria-label="${tr('Pages', 'Halaman')}"><button type="button" data-page="${page - 1}" aria-label="${tr('Previous page', 'Halaman sebelumnya')}" ${page ? '' : 'disabled'}>‹</button><span>${tr(`Page ${page + 1} of ${pages}`, `Halaman ${page + 1} dari ${pages}`)}</span><button type="button" data-page="${page + 1}" aria-label="${tr('Next page', 'Halaman berikutnya')}" ${page + 1 < pages ? '' : 'disabled'}>›</button></div>`);
  for (const b of root.querySelectorAll<HTMLElement>('[data-banned]')) b.ariaPressed = String((b.dataset.banned === '1') === banned);
}

const say = (message: string, bad = false) => {
  root.querySelector('#admin-note')!.textContent = bad ? '' : message;
  root.querySelector('#admin-error')!.textContent = bad ? message : '';
};

async function load() {
  const mine = ++round;
  const query = new URLSearchParams({ q: text, page: String(page), banned: banned ? '1' : '0' });
  const [nextList, nextReports] = await Promise.all([call<AdminList>(`/admin?${query}`), call<ReportedUser[]>('/admin/reports')]);
  if (mine !== round) return;
  [list, reports] = [nextList, nextReports];
  // Halaman terakhir bisa kosong setelah ban dibuka.
  if (!list.users.length && page) return void ((page = Math.ceil(list.total / ADMIN_PAGE) - 1), (page = Math.max(0, page)), await load());
  paint();
}
const reload = () => load().catch((e) => say(errorText(e), true));

function shell(body: string) {
  root.innerHTML = `<h1>Admin</h1>${body}`;
}

/** Digambar ulang tiap kali status masuk berubah. */
async function open() {
  if (!signedIn()) {
    shell(accountsOn()
      ? `<p class="subtitle">${tr('Sign in with an admin account.', 'Masuk dengan akun admin.')}</p><button type="button" class="button primary" data-sign-in>${tr('Sign in', 'Masuk')}</button>`
      : `<p class="subtitle">${tr('The server is not offering accounts right now.', 'Server sedang tidak menyediakan akun.')}</p>`);
    return;
  }
  shell(`<p class="subtitle" role="status">${tr('Loading…', 'Memuat…')}</p>`);
  const mine = ++round;
  try {
    const first = await Promise.all([call<AdminList>('/admin'), call<ReportedUser[]>('/admin/reports')]);
    if (mine !== round) return;
    [list, reports] = first;
    [text, banned, page] = ['', false, 0];
  } catch (e) {
    shell(`<p role="alert">${errorText(e)}</p><button type="button" class="button" data-retry>${tr('Try again', 'Coba lagi')}</button>`);
    return;
  }
  shell(`
    <p id="admin-note" role="status"></p><p id="admin-error" role="alert"></p>
    <section><h2>${tr('Reports', 'Laporan')}</h2><div id="reports"></div></section>
    <section><h2>${tr('Players', 'Pemain')}</h2>
      <div class="admin-filter">
        <div class="add-friend"><label for="find-player">${tr('Search by display name', 'Cari nama tampil')}</label><input id="find-player" type="search" autocomplete="off" maxlength="20" /></div>
        <div class="segmented" role="group" aria-label="${tr('Show', 'Tampilkan')}"><button type="button" data-banned="0">${tr('Everyone', 'Semua')}</button><button type="button" data-banned="1">${tr('Banned', 'Dibanned')}</button></div>
      </div>
      <p id="count" class="subtitle" role="status"></p><div id="players"></div></section>`);
  paint();
}

/** Lama dan catatan ban; null kalau dibatalkan. */
function askBan(user: AdminUser): Promise<{ days: number | null; reason: string } | null> {
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm choose account';
  dialog.setAttribute('aria-labelledby', 'ban-title');
  const label = (days: number | null) => (days === null ? tr('For good', 'Selamanya') : tr(`${days} day${days > 1 ? 's' : ''}`, `${days} hari`));
  dialog.innerHTML = `${closeX()}<h2 id="ban-title">Ban ${escape(user.name)}?</h2>
    <p>${tr('They are signed out, cannot sign in, and disappear from the ranking. They can still play as a guest.', 'Pemain ini dikeluarkan, tidak bisa masuk lagi, dan hilang dari peringkat. Ia masih bisa main sebagai tamu.')}</p>
    <form method="dialog">
      <label for="ban-days">${tr('How long', 'Lamanya')}</label>
      <select id="ban-days">${BAN_DAYS.map((d) => `<option value="${d ?? ''}" ${d === 7 ? 'selected' : ''}>${label(d)}</option>`).join('')}</select>
      <label for="ban-reason">${tr('Note for admins (optional)', 'Catatan untuk admin (boleh kosong)')}</label>
      <input id="ban-reason" maxlength="200" autocomplete="off" />
      <button class="button cancel" value="ban">${tr('Ban player', 'Ban pemain')}</button>
    </form>`;
  document.body.append(dialog);
  dialog.querySelector('.close-x')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
  dialog.showModal();
  return new Promise((resolve) => dialog.addEventListener('close', () => {
    const days = dialog.querySelector('select')!.value;
    const reason = dialog.querySelector('input')!.value;
    dialog.remove();
    resolve(dialog.returnValue === 'ban' ? { days: days ? Number(days) : null, reason } : null);
  }));
}

async function act(action: string, user: AdminUser) {
  let more: object = {};
  if (action === 'ban') {
    const answer = await askBan(user);
    if (!answer) return;
    more = answer;
  } else if (action === 'rename' && !(await confirmDialog({
    title: tr('Reset this name?', 'Reset nama ini?'),
    text: tr(`${user.name} gets a random name and can pick a new one.`, `${user.name} diberi nama acak dan bisa memilih nama baru.`),
    confirm: tr('Reset name', 'Reset nama'),
    icon: '♟',
  }))) return;
  const done: Record<string, string> = {
    ban: tr(`${user.name} is banned.`, `${user.name} dibanned.`), unban: tr(`The ban on ${user.name} is lifted.`, `Ban ${user.name} dibuka.`),
    rename: tr(`${user.name} has a new random name.`, `${user.name} sudah diberi nama acak.`), dismiss: tr(`Reports about ${user.name} are closed.`, `Laporan tentang ${user.name} ditutup.`),
  };
  try {
    await call('/admin', { action, user: user.id, ...more });
    say(done[action]);
    await load();
  } catch (e) {
    say(errorText(e), true);
  }
}

root.addEventListener('click', async (event) => {
  const target = (event.target as HTMLElement).closest<HTMLElement>('button');
  if (!target) return;
  const { act: action, user, page: to, banned: only } = target.dataset;
  if (target.dataset.signIn !== undefined) return openAccount();
  if (target.dataset.retry !== undefined) return open();
  if (to !== undefined) [page] = [Number(to)];
  else if (only !== undefined) [banned, page] = [only === '1', 0];
  else if (action && user) {
    const who = [...list.users, ...reports.map((r) => r.user)].find((u) => u.id === user);
    return who && act(action, who);
  } else return;
  await reload();
});
let typing = 0;
root.addEventListener('input', (event) => {
  if ((event.target as HTMLElement).id !== 'find-player') return;
  text = (event.target as HTMLInputElement).value.trim();
  page = 0;
  clearTimeout(typing);
  typing = window.setTimeout(reload, 250);
});

localizePage();
mountTopbar();
addEventListener('account', () => void open());
shell(`<p class="subtitle" role="status">${tr('Loading…', 'Memuat…')}</p>`);
hideLoader();
