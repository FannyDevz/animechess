// Teman: daftar, permintaan, status online, dan ajakan main yang muncul di halaman mana pun selain permainan.
import type { FriendList, Reason } from '../server/friend-types';
import { accountsOn, call, errorText, escape, showRequests, signedIn, wasSignedIn } from './account';
import { chooseDialog, closeX, confirmDialog } from './confirm';
import { playUi } from './custom/ui-sound';
import { tr } from './i18n';
import { connect, type Line } from './online';
import { MODE_NAME, type Mode } from './prefs';
import { paged, turnPage } from './pager';
import { server } from './server-url';


const PAGE = 8;
let list: FriendList | null = null;
let query = ''; // saringan nama di daftar teman
let failed = false;
let line: Line | null = null;

async function load() {
  const next = await call<FriendList>('/friends').catch(() => null);
  if (!signedIn()) return;
  failed = !next;
  list = next ?? list;
  showRequests(list?.incoming.length ?? 0);
  paint();
  dispatchEvent(new Event('friends'));
}

/** Hanya daftarnya yang digambar ulang, supaya nama yang sedang diketik tidak hilang. */
export function paint() {
  for (const box of document.querySelectorAll<HTMLElement>('[data-friends]')) {
    const active = document.activeElement;
    if (box.dataset.friends === 'search') {
      box.hidden = (list?.friends.length ?? 0) <= PAGE;
      continue;
    }
    const focused = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-friend]')?.dataset;
    const turned = (active as HTMLElement | null)?.dataset.turn && box.contains(active);
    box.innerHTML = box.dataset.friends === 'invite' ? inviteHtml() : box.dataset.friends === 'requests' ? requestsHtml() : box.dataset.friends === 'sent' ? sentHtml() : box.dataset.friends === 'blocked' ? blockedHtml() : listHtml();
    if (turned) box.querySelector<HTMLElement>('.pager button:not(:disabled)')?.focus({ preventScroll: true });
    if (focused && box.contains(document.activeElement) === false) {
      [...box.querySelectorAll<HTMLElement>('[data-friend]')].find((b) => b.dataset.friend === focused.friend && b.dataset.name === focused.name)?.focus();
    }
  }
}

/** Dipasang sekali per halaman. Halaman permainan hanya mengabarkan "sedang bermain". */
export function mountFriends(playing: boolean) {
  if (!server) return;
  const live = server.replace(/^http/, 'ws');
  if (playing) {
    if (wasSignedIn()) {
      const own = connect(`${live}/live/playing`, { open() {}, message: (msg) => void (msg.type === 'guest' && own.close()) });
    }
    return;
  }
  addEventListener('account', () => {
    line?.close();
    line = null;
    list = null;
    failed = false;
    if (!signedIn()) return;
    const own = connect(`${live}/live/online`, {
      open: () => void load(),
      message(msg) {
        if (msg.type === 'guest') own.close();
        else if (msg.type === 'friends') void load();
        else if (msg.type === 'invite') showInvite(String(msg.from), String(msg.code), msg.mode === 'custom' ? 'custom' : 'normal');
      },
    });
    line = own;
  });
}

function showInvite(from: string, code: string, mode: Mode) {
  document.querySelector('.invite')?.remove();
  const box = document.createElement('div');
  box.className = 'invite';
  box.setAttribute('role', 'alert');
  box.innerHTML = `<p><strong>${escape(from)}</strong> ${tr(`invites you to a ${MODE_NAME[mode]} game.`, `mengajak Anda main ${MODE_NAME[mode]}.`)}</p>
    <button type="button" class="button primary">${tr('Join', 'Gabung')}</button>
    <button type="button" class="button">${tr('Not now', 'Nanti saja')}</button>`;
  const [join, later] = box.querySelectorAll('button');
  const gone = setTimeout(() => box.remove(), 60_000);
  const close = () => {
    clearTimeout(gone);
    box.remove();
  };
  join.addEventListener('click', () => {
    close();
    location.assign(`/#join/${code}/${mode}`);
  });
  later.addEventListener('click', close);
  // Jendela yang sedang terbuka menutupi sisa halaman, jadi ajakannya ditaruh di dalamnya.
  (document.querySelector('dialog[open]') ?? document.body).append(box);
  playUi('start');
}

const act = (action: string, name: string, more: object = {}) => call('/friends', { action, name, ...more });

/** Melaporkan atau memblokir lawan; null kalau dibatalkan. `room`: permainan tempat kejadiannya. */
export async function playerMenu(name: string, room: string): Promise<{ blocked: boolean; text: string } | null> {
  const choice = await chooseDialog(name, tr('What do you want to do?', 'Apa yang ingin Anda lakukan?'), [
    { value: 'report' as const, label: tr('Report', 'Laporkan'), detail: tr('Tell us what this player did wrong.', 'Beri tahu kami apa yang salah dari pemain ini.') },
    { value: 'block' as const, label: tr('Block', 'Blokir'), detail: tr('You will not be paired again, and they cannot send you friend requests. Unblock on the Friends page.', 'Kalian tidak dipertemukan lagi, dan ia tidak bisa meminta berteman. Buka blokir di halaman Teman.') },
  ]);
  if (!choice) return null;
  const reason = choice === 'report' && (await chooseDialog<Reason>(tr(`Report ${name}`, `Laporkan ${name}`), tr('Pick the closest reason.', 'Pilih alasan yang paling cocok.'), [
    { value: 'cheat', label: tr('Cheating', 'Curang'), detail: tr('Uses a chess engine or help from someone else.', 'Memakai mesin catur atau bantuan orang lain.') },
    { value: 'quit', label: tr('Stalling', 'Mengulur waktu'), detail: tr('Stops moving or leaves on purpose.', 'Sengaja diam atau meninggalkan permainan.') },
    { value: 'name', label: tr('Offensive name', 'Nama tidak pantas'), detail: tr('Insults others or pretends to be someone.', 'Menghina atau menyamar sebagai orang lain.') },
    { value: 'rude', label: tr('Annoying emotes', 'Emote mengganggu'), detail: tr('Sends emotes over and over.', 'Mengirim emote terus-menerus.') },
  ]));
  if (choice === 'report' && !reason) return null;
  try {
    await act(choice, name, { reason, room });
    return choice === 'block' ? { blocked: true, text: tr(`${name} is blocked.`, `${name} diblokir.`) } : { blocked: false, text: tr('Report sent. Thank you.', 'Laporan terkirim. Terima kasih.') };
  } catch (e) {
    return { blocked: false, text: errorText(e) };
  }
}

/** Mengirim ajakan ke room ini; mengembalikan kabar untuk ditampilkan. */
export const invite = (name: string, code: string, mode: Mode): Promise<{ ok: boolean; text: string }> =>
  act('invite', name, { code, mode }).then(
    () => ({ ok: true, text: tr(`Invitation sent to ${escape(name)}.`, `Ajakan terkirim ke ${escape(name)}.`) }),
    (e) => ({ ok: false, text: errorText(e) }),
  );

const STATUS = { online: tr('Online', 'Online'), playing: tr('In a game', 'Sedang bermain'), offline: tr('Offline', 'Offline') };
const button = (action: string, name: string, label: string, kind = '') => `<button type="button" class="button ${kind}" data-friend="${action}" data-name="${escape(name)}" aria-label="${label}: ${escape(name)}">${label}</button>`;
const removeX = (name: string) => closeX(`data-friend="unfriend" data-name="${escape(name)}"`).replace(/aria-label="[^"]*"/, `aria-label="${tr('Remove', 'Hapus')}: ${escape(name)}" title="${tr('Remove friend', 'Hapus teman')}"`);
const loading = () => failed
  ? `<p role="alert">${tr('Cannot reach the server.', 'Tidak bisa menghubungi server.')}</p><button type="button" class="button" data-friend="reload">${tr('Try again', 'Coba lagi')}</button>`
  : `<p role="status">${tr('Loading…', 'Memuat…')}</p>`;

const row = (name: string, note: string, buttons: string, dot = '', end = '') => `<li><span class="friend-name">${dot}${escape(name)}${note ? `<small>${note}</small>` : ''}</span>${buttons && `<span class="acts">${buttons}</span>`}${end}</li>`;
function section(key: string, title: string, rows: string[], count = '') {
  const { items, nav } = paged(key, rows, PAGE);
  return items.length ? `<section><h3>${title}${count}</h3><ul class="friends">${items.join('')}</ul>${nav}</section>` : '';
}

function requestsHtml(): string {
  if (!list) return '';
  return section('incoming', tr('Friend requests', 'Permintaan teman'), list.incoming.map((n) => row(n, '', button('add', n, tr('Accept', 'Terima'), 'primary') + button('remove', n, tr('Decline', 'Tolak')) + button('block', n, tr('Block', 'Blokir')))));
}

function listHtml(): string {
  if (!list) return loading();
  const order = { online: 0, playing: 1, offline: 2 };
  const friends = list.friends.filter((f) => f.name.toLowerCase().includes(query)).sort((a, b) => order[a.status] - order[b.status]);
  return (list.friends.length || list.incoming.length ? '' : `<p class="subtitle">${tr('No friends yet. Add someone by their display name.', 'Belum ada teman. Tambahkan lewat nama tampilnya.')}</p>`)
    + (query && !friends.length ? `<p class="subtitle">${tr('No friend with that name.', 'Tidak ada teman dengan nama itu.')}</p>` : '')
    + section('friends', tr('Your friends', 'Teman Anda'), friends.map(({ name, status }) => row(name, STATUS[status],
        (status === 'online' ? button('normal', name, tr('Invite: Normal', 'Ajak Normal')) + button('custom', name, tr('Invite: Anime', 'Ajak Anime')) : ''),
        `<i class="dot ${status}" aria-hidden="true"></i>`, removeX(name))), ` <small>${tr(`${onlineFriends()} of ${list.friends.length} online`, `${onlineFriends()} dari ${list.friends.length} online`)}</small>`);
}

function sentHtml(): string {
  return !list ? '' : section('outgoing', tr('Sent requests', 'Permintaan terkirim'), list.outgoing.map((n) => row(n, tr('Waiting for an answer', 'Menunggu jawaban'), button('remove', n, tr('Cancel', 'Batal'), 'cancel'))));
}

function blockedHtml(): string {
  return !list ? '' : section('blocked', tr('Blocked players', 'Pemain diblokir'), list.blocked.map((n) => row(n, '', button('unblock', n, tr('Unblock', 'Buka blokir')))));
}

/** Menyaring daftar teman selagi nama diketik. */
export function findFriend(text: string) {
  query = text.trim().toLowerCase();
  turnPage('friends:0');
  paint();
}

export const onlineFriends = () => list?.friends.filter((f) => f.status === 'online').length ?? 0;

/** Teman yang bisa diajak dari lobi. */
function inviteHtml(): string {
  const free = list?.friends.filter((f) => f.status === 'online') ?? [];
  if (!free.length) return `<p class="subtitle">${tr('No friend is online right now.', 'Belum ada teman yang online.')}</p>`;
  const { items, nav } = paged('invite', free, PAGE);
  return `<ul class="friends">${items.map(({ name }) => row(name, '', button('invite', name, tr('Invite', 'Ajak'), 'primary'), '<i class="dot online" aria-hidden="true"></i>')).join('')}</ul>${nav}`;
}

export function friendsView(): string {
  const head = `<h2>${tr('Friends', 'Teman')}</h2>`;
  if (!signedIn()) return `${head}<p class="subtitle">${accountsOn() ? tr('Sign in to add friends and invite them to a game.', 'Masuk akun dulu untuk menambah teman dan mengajaknya main.') : tr('Friends need an account, and the server is not offering one right now.', 'Fitur teman butuh akun, dan server sedang tidak menyediakannya.')}</p>${accountsOn() ? `<button type="button" class="button primary" data-account="1">${tr('Sign in', 'Masuk')}</button>` : ''}`;
  return `${head}
    <div class="friends-page">
    <form class="add-friend" data-add-friend>
      <label for="friend-name">${tr('Add by display name', 'Tambah lewat nama tampil')}</label>
      <input id="friend-name" autocomplete="off" spellcheck="false" minlength="3" maxlength="20" required />
      <button class="button primary">${tr('Send request', 'Kirim permintaan')}</button>
      <p id="friend-note" role="status"></p>
    </form>
    <div data-friends="requests">${requestsHtml()}</div>
    <div class="friends-main">
    <div class="add-friend" data-friends="search" ${(list?.friends.length ?? 0) > PAGE ? '' : 'hidden'}>
      <label for="find-friend">${tr('Find a friend in your list', 'Cari di daftar teman')}</label>
      <input id="find-friend" type="search" data-find-friend autocomplete="off" value="${escape(query)}" /></div>
    <div data-friends="list">${listHtml()}</div>
    </div>
    <div data-friends="sent">${sentHtml()}</div>
    <div data-friends="blocked">${blockedHtml()}</div>
    </div>`;
}

const note = (text: string) => {
  const box = document.getElementById('friend-note');
  if (box) box.textContent = text;
};

export async function addFriend(form: HTMLFormElement) {
  const input = form.querySelector('input')!;
  const submit = form.querySelector('button')!;
  const name = input.value.trim();
  submit.disabled = true;
  note(tr('One moment…', 'Sebentar…'));
  try {
    await act('add', name);
    await load();
    input.value = '';
    note(list?.friends.some((f) => f.name.toLowerCase() === name.toLowerCase()) ? tr('You are friends now.', 'Kalian sekarang berteman.') : tr('Request sent.', 'Permintaan terkirim.'));
  } catch (e) {
    note(errorText(e));
  }
  submit.disabled = false;
}

/** Tombol di daftar teman; ajakan ditangani menu karena butuh room. */
export async function friendButton(action: string, name: string) {
  if (action === 'reload') return load();
  if (action === 'unfriend' && !(await confirmDialog({
    title: tr('Remove this friend?', 'Hapus teman ini?'),
    text: tr(`${name} will also lose you from their list.`, `Anda juga hilang dari daftar teman ${name}.`),
    confirm: tr('Yes, remove', 'Ya, hapus'),
    danger: true,
    icon: '♟',
  }))) return;
  try {
    await act(action === 'unfriend' ? 'remove' : action, name);
    note('');
    await load();
  } catch (e) {
    note(errorText(e));
  }
}
