// Pesan singkat yang hilang sendiri, di atas layar dan sejajar dengan papan. Tidak menahan klik.
let box: HTMLElement | undefined;
let timer = 0;

/** Teks kosong langsung menutupnya. */
export function toast(text: string, ms = 3500) {
  if (!box) {
    box = Object.assign(document.createElement('div'), { className: 'toast', role: 'status' });
    document.body.append(box);
  }
  clearTimeout(timer);
  box.classList.toggle('show', !!text);
  if (!text) return;
  box.textContent = text;
  const board = document.getElementById('board')!.getBoundingClientRect();
  box.style.left = `${board.left + board.width / 2}px`;
  box.style.maxWidth = `${board.width - 24}px`;
  timer = window.setTimeout(() => box!.classList.remove('show'), ms);
}
