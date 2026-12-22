'use strict';
// Kartu Pengetahuan "Mengenal DIPA TA 2027": gambar per kartu dengan teksnya di samping,
// supaya isi bisa dibaca pembaca layar, dicari, dan tetap jelas di layar kecil.
(() => {
  let deck = null;
  let loading = null;
  let current = 1;
  const el = id => document.getElementById(id);
  const isCards = () => location.hash.split('?')[0] === '#kartu-dipa';
  const make = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const rupiah = value => 'Rp' + value.toLocaleString('id-ID', { minimumFractionDigits: 2 }) + ' T';
  function go(number) {
    location.hash = 'kartu-dipa?kartu=' + Math.max(1, Math.min(deck.cards.length, number));
  }
  function renderList() {
    const nav = el('kartu-daftar');
    nav.replaceChildren();
    for (const card of deck.cards) {
      const link = make('a', String(card.number));
      link.href = '#kartu-dipa?kartu=' + card.number;
      link.setAttribute('aria-label', `Kartu ${card.number}: ${card.title}`);
      if (card.number === current) link.setAttribute('aria-current', 'step');
      nav.append(link);
    }
  }
  function renderBody(card) {
    const body = el('kartu-teks');
    body.replaceChildren();
    const lead = card.lead ?? card.text; // lead: pembuka layar bila teks lengkap (untuk asisten) mengulang daftar
    if (lead && !card.figures) body.append(make('p', lead));
    if (card.figures) {
      if (card.total) body.append(make('p', card.total, 'kartu__total'));
      const max = Math.max(...card.figures.map(item => item.value));
      for (const group of [...new Set(card.figures.map(item => item.group))]) {
        body.append(make('h4', group));
        const list = make('dl', '', 'kartu__angka');
        for (const item of card.figures.filter(entry => entry.group === group)) {
          const row = make('div');
          const bar = make('span', '', 'kartu__batang');
          bar.style.setProperty('--isi', (item.value / max * 100).toFixed(1) + '%');
          row.append(make('dt', item.label), make('dd', rupiah(item.value)), bar);
          list.append(row);
        }
        body.append(list);
      }
      body.append(make('p', 'Angka dalam triliun rupiah, dibulatkan dua desimal.', 'kartu__catatan'));
    }
    if (card.points) {
      if (card.pointsTitle) body.append(make('h4', card.pointsTitle));
      const list = make(card.steps ? 'ol' : 'ul', '', card.steps ? 'kartu__langkah' : 'kartu__poin');
      for (const point of card.points) list.append(make('li', point));
      body.append(list);
    }
    if (card.note) body.append(make('p', card.note, 'kartu__penting'));
  }
  function render() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const requested = Number(params.get('kartu') || 1);
    current = Number.isInteger(requested) && requested >= 1 && requested <= deck.cards.length ? requested : 1;
    const card = deck.cards[current - 1];
    el('kartu-img').setAttribute('src', `kartu-dipa/kartu-${current}.webp`);
    el('kartu-img').setAttribute('alt', `Kartu ${current}: ${card.title}. Teks lengkapnya ada di samping gambar.`);
    el('kartu-posisi').textContent = `Kartu ${current} dari ${deck.cards.length}`;
    el('kartu-teks-judul').textContent = card.title;
    el('kartu-prev').disabled = current === 1;
    el('kartu-next').disabled = current === deck.cards.length;
    renderList();
    renderBody(card);
  }
  async function load() {
    if (!isCards()) return;
    if (deck) { render(); return; }
    if (loading) return loading;
    loading = (async () => {
      try {
        const response = await fetch('kartu-dipa.json');
        if (!response.ok) throw Error('Tidak dapat memuat kartu');
        const data = await response.json();
        if (!Array.isArray(data.cards) || !data.cards.length) throw Error('Data kartu tidak lengkap');
        deck = data;
        if (isCards()) render();
      } catch (error) {
        el('kartu-teks').replaceChildren(make('p', 'Kartu belum dapat dimuat. Periksa koneksi, atau unduh PDF-nya.'));
      } finally { loading = null; }
    })();
    return loading;
  }
  window.renderDipaCards = load;
  el('kartu-prev').addEventListener('click', () => deck && go(current - 1));
  el('kartu-next').addEventListener('click', () => deck && go(current + 1));
  document.addEventListener('keydown', event => {
    if (!deck || !isCards() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || '') || event.target?.isContentEditable) return;
    if (event.key === 'ArrowLeft' && current > 1) go(current - 1);
    if (event.key === 'ArrowRight' && current < deck.cards.length) go(current + 1);
  });
  window.addEventListener('hashchange', load);
  load();
})();
