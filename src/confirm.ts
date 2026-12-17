// Modal konfirmasi bersama, pengganti window.confirm.
import { tr } from './i18n';

interface Options {
  title: string;
  text: string;
  confirm: string;
  /** Tombol konfirmasi merah untuk tindakan yang merugikan (menyerah). */
  danger?: boolean;
  icon?: string;
}

export function confirmDialog({ title, text, confirm, danger = false, icon = '❓' }: Options): Promise<boolean> {
  document.querySelector('dialog.confirm')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = `confirm${danger ? ' danger' : ''}`;
  dialog.setAttribute('aria-labelledby', 'confirm-title');
  const mark = document.createElement('span');
  mark.className = 'confirm-icon';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = icon;
  const heading = document.createElement('h2');
  heading.id = 'confirm-title';
  heading.textContent = title;
  const body = document.createElement('p');
  body.textContent = text;
  const row = document.createElement('div');
  row.className = 'confirm-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'confirm-cancel';
  cancel.textContent = tr('Cancel', 'Batal');
  const ok = document.createElement('button');
  ok.type = 'button';
  ok.className = 'confirm-ok';
  ok.textContent = confirm;
  row.append(cancel, ok);
  dialog.append(mark, heading, body, row);
  document.body.append(dialog);
  return new Promise((resolve) => {
    let answer = false;
    ok.addEventListener('click', () => ((answer = true), dialog.close()));
    cancel.addEventListener('click', () => dialog.close());
    // Klik di luar kotak dan tombol Esc berarti batal.
    dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    dialog.showModal();
    cancel.focus(); // bawaan aman: Enter tidak langsung menyerah
  });
}

export const confirmResign = () =>
  confirmDialog({
    title: tr('Resign this game?', 'Menyerah di permainan ini?'),
    text: tr('Your opponent will win. This cannot be undone.', 'Lawan akan menang. Ini tidak bisa dibatalkan.'),
    confirm: tr('Yes, resign', 'Ya, menyerah'),
    danger: true,
    icon: '🏳',
  });

export const confirmNewGame = (online = false) =>
  confirmDialog({
    title: tr('Start a new game?', 'Mulai permainan baru?'),
    text: online
      ? tr('You will leave this room and create a new one.', 'Anda akan keluar dari ruangan ini dan membuat yang baru.')
      : tr('The current game will be discarded.', 'Permainan yang sedang berjalan akan dibuang.'),
    confirm: tr('New game', 'Permainan baru'),
    icon: '♟',
  });

export interface Choice<T> {
  /** Gambar kecil (SVG buatan sendiri) di samping pilihan. */
  icon?: string;
  value: T;
  label: string;
  detail: string;
  /** Biaya, ditampilkan sebagai lencana. */
  badge?: string;
  /** Alasan tidak bisa dipilih; kosong berarti bisa. */
  disabled?: string;
}

/** Modal daftar pilihan. Mengembalikan nilai yang dipilih, atau null kalau dibatalkan. */
export function chooseDialog<T>(title: string, hint: string, choices: Choice<T>[]): Promise<T | null> {
  document.querySelector('dialog.confirm')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'confirm choose';
  dialog.setAttribute('aria-labelledby', 'confirm-title');
  const heading = document.createElement('h2');
  heading.id = 'confirm-title';
  heading.textContent = title;
  const note = document.createElement('p');
  note.textContent = hint;
  const list = document.createElement('div');
  list.className = 'choose-list';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'choose-cancel';
  cancel.textContent = tr('Cancel', 'Batal');
  dialog.append(heading, note, list, cancel);
  return new Promise((resolve) => {
    let answer: T | null = null;
    for (const choice of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choose-item';
      button.disabled = Boolean(choice.disabled);
      const top = document.createElement('span');
      top.className = 'choose-top';
      const name = document.createElement('strong');
      name.textContent = choice.label;
      top.append(name);
      if (choice.icon) {
        button.classList.add('with-icon');
        const icon = document.createElement('span');
        icon.className = 'choose-icon';
        icon.innerHTML = choice.icon; // SVG buatan sendiri, bukan masukan pengguna
        button.append(icon);
      }
      if (choice.badge) {
        const badge = document.createElement('i');
        badge.textContent = choice.badge;
        top.append(badge);
      }
      const detail = document.createElement('span');
      detail.className = 'choose-detail';
      detail.textContent = choice.disabled ? `${choice.disabled}. ${choice.detail}` : choice.detail;
      button.append(top, detail);
      button.addEventListener('click', () => ((answer = choice.value), dialog.close()));
      list.append(button);
    }
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => event.target === dialog && dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
    list.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  });
}
