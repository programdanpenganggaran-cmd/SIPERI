'use strict';
// Beranda "Satu tahun anggaran": periode bulan ini, kartu Bulan ini, garis kemajuan,
// judul per kata, tinggi hero, dan kemunculan bagian saat digulir.
(() => {
  const root = document.documentElement;
  const list = document.querySelector('.cycle-list');
  if (!list) return;
  const periods = [...list.querySelectorAll('.period')];
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const motion = () => root.classList.contains('motion-ok');

  // Tombol jeda/jalankan animasi di samping tombol tema. Pilihan disimpan di perangkat ini.
  const motionButton = document.getElementById('motion-toggle');
  function syncMotionButton() {
    const on = motion();
    const label = on ? 'Jeda animasi' : 'Jalankan animasi';
    motionButton.setAttribute('aria-label', label);
    motionButton.title = label;
    motionButton.setAttribute('aria-pressed', String(!on));
  }
  if (motionButton) {
    motionButton.addEventListener('click', () => {
      const on = !motion();
      root.classList.toggle('motion-ok', on);
      try { localStorage.setItem('siperi-motion', on ? 'on' : 'off'); } catch {}
      syncMotionButton();
      dispatchEvent(new Event('siperi-motion'));
    });
    syncMotionButton();
  }

  document.querySelectorAll('[data-year]').forEach(node => {
    node.textContent = String(year + Number(node.dataset.year || 0));
  });
  // Label jalur di ponsel ikut menyebut tahunnya.
  for (const [lane, offset] of [['lane-now', 0], ['lane-next', 1]]) {
    list.querySelectorAll(`.${lane} .lane-tag`).forEach(tag => { tag.textContent += ` ${year + offset}`; });
  }

  // Periode yang memuat bulan ini ditandai dan diringkas di kartu hero.
  const current = periods.find(period => period.dataset.months.split(' ').map(Number).includes(month));
  if (current) {
    current.classList.add('is-now');
    const badge = document.createElement('span');
    badge.className = 'now-badge';
    badge.textContent = 'Bulan ini';
    current.querySelector('.period-month').append(' ', badge);
    const card = document.getElementById('now-card');
    const work = lane => current.querySelector(`.${lane} .lane-work`)?.textContent || '';
    if (card) {
      document.getElementById('now-title').textContent = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(now);
      document.getElementById('now-current').textContent = work('lane-now');
      document.getElementById('now-next').textContent = work('lane-next');
      card.hidden = false;
    }
  }

  // Pengalih periode: enam periode diringkas menjadi satu panel agar siklus tidak memanjang ke bawah.
  // Bawaannya periode bulan ini. Tanpa JavaScript, daftar lengkap tetap tampil.
  const cycle = list.closest('.cycle');
  const tabs = document.createElement('div');
  tabs.className = 'period-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Periode tahun anggaran');
  const buttons = periods.map((period, index) => {
    const heading = period.querySelector('.period-month');
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `periode-${index + 1}`;
    button.className = 'period-tab';
    button.style.setProperty('--n', index);
    button.setAttribute('role', 'tab');
    period.id = `${button.id}-isi`;
    period.setAttribute('role', 'tabpanel');
    period.setAttribute('aria-labelledby', button.id);
    button.setAttribute('aria-controls', period.id);
    const dot = document.createElement('span');
    dot.className = 'period-tab-dot';
    dot.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'period-tab-label';
    label.textContent = heading.firstChild.textContent.trim();
    button.append(dot, label);
    if (period === current) {
      const mark = document.createElement('span');
      mark.className = 'period-tab-now';
      mark.textContent = 'Bulan ini';
      button.append(mark);
      button.classList.add('is-now');
    }
    return button;
  });
  tabs.append(...buttons);
  (cycle.querySelector('.cycle-lanes') || list).before(tabs);
  list.setAttribute('role', 'presentation');
  cycle.classList.add('is-tabbed');

  let selected = -1;
  function select(index, focus) {
    if (index === selected) { if (focus) buttons[index].focus({ preventScroll: true }); return; }
    const first = selected < 0;
    selected = index;
    buttons.forEach((button, i) => {
      const on = i === index;
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
      button.classList.toggle('is-past', i < index);
      periods[i].hidden = !on;
      periods[i].classList.toggle('is-active', on);
    });
    // Di ponsel deret periode bisa digeser; periode terpilih dibawa ke dalam pandangan tanpa menggulir halaman.
    if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({ left: Math.max(0, buttons[index].offsetLeft - 24), behavior: first || !motion() ? 'auto' : 'smooth' });
    if (focus) buttons[index].focus({ preventScroll: true });
    if (first) return;
    // Perpindahan periode: panel baru langsung utuh, isinya bergeser masuk sedikit searah pilihan.
    const panel = periods[index];
    panel.classList.add('is-in');
    if (motion() && panel.animate) {
      for (const [i, lane] of [...panel.querySelectorAll('.lane')].entries()) {
        lane.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
          { duration: 360, delay: i * 60, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' });
      }
    }
  }
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(index, false));
    button.addEventListener('keydown', event => {
      const last = buttons.length - 1;
      const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, true);
    });
  });
  select(Math.max(0, periods.indexOf(current)), false);

  // Bagian muncul sekali saat pertama kali terlihat.
  const entering = [...document.querySelectorAll('.sorotan, .cycle-head, .period-tabs, .period, .aplikasi, .rujukan')];
  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        reveal.unobserve(entry.target);
      }
    }, { threshold: .18, rootMargin: '0px 0px -8% 0px' });
    entering.forEach(element => reveal.observe(element));
  } else {
    entering.forEach(element => element.classList.add('is-in'));
  }

  // Judul naik per kata dari balik garisnya (hanya transform, dikerjakan GPU). Kata tetap teks biasa,
  // jadi pembaca layar membaca judul utuh; app.js boleh mengganti judulnya (halaman lain tampil tanpa animasi ini).
  for (const title of document.querySelectorAll('.is-home .intro h1, .cycle-head h2')) {
    const words = title.textContent.trim().split(/\s+/);
    title.replaceChildren(...words.flatMap((word, index) => {
      const outer = document.createElement('span');
      const inner = document.createElement('span');
      outer.className = 'kata';
      inner.textContent = word;
      inner.style.setProperty('--i', index);
      outer.append(inner);
      return index ? [' ', outer] : [outer];
    }));
  }

  // Pencarian besar di hero beranda: dikirim ke Pusat Pengetahuan, sama seperti pencarian di topbar.
  // Tombol / memfokuskan kotak pencarian yang sedang tampil (kecuali saat sedang mengetik di kolom lain).
  const heroForm = document.getElementById('hero-cari');
  const heroInput = document.getElementById('hero-kata');
  if (heroForm && heroInput) {
    heroForm.addEventListener('submit', event => {
      event.preventDefault();
      const query = heroInput.value.trim();
      location.hash = '#pengetahuan' + (query ? '?cari=' + encodeURIComponent(query) : '');
    });
    addEventListener('keydown', event => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const target = event.target;
      if (target.closest?.('input, textarea, select, [contenteditable="true"], dialog[open]')) return;
      const field = heroInput.getClientRects().length ? heroInput : document.getElementById('search');
      if (!field || !field.getClientRects().length) return;
      event.preventDefault();
      field.focus();
    });
  }

  // Hero beranda mengisi sisa layar di bawah header. Parallax hero kini digerakkan CSS
  // (animation-timeline), jadi tidak ada skrip yang berjalan setiap kali digulir.
  const hero = document.querySelector('.intro');
  function sizeLanding() {
    if (!hero || !hero.getClientRects().length) return;
    hero.style.setProperty('--landing-top', `${Math.max(0, hero.getBoundingClientRect().top + scrollY)}px`);
  }
  addEventListener('resize', sizeLanding, { passive: true });
  addEventListener('hashchange', () => requestAnimationFrame(sizeLanding));
  sizeLanding();

  // Menu atas menyatu dengan hero hanya di beranda saat belum digulir (atau bila bilah tidak menempel, di ponsel).
  const nav = document.querySelector('.site-navigation');
  const main = document.getElementById('main');
  let atas, menempel = true;
  const ukurNav = () => { if (nav) menempel = getComputedStyle(nav).position === 'sticky'; navState(); };
  function navState() {
    if (!nav || !main) return;
    const next = main.classList.contains('is-home') && (scrollY < 24 || !menempel);
    if (next !== atas) { atas = next; nav.classList.toggle('is-atas', next); }
  }
  addEventListener('scroll', navState, { passive: true });
  addEventListener('resize', ukurNav, { passive: true });
  addEventListener('hashchange', () => requestAnimationFrame(navState));
  // app.js bisa mengganti halaman setelah skrip ini jalan (tautan langsung seperti #kartu-dipa).
  if (main && typeof MutationObserver === 'function') new MutationObserver(navState).observe(main, { attributes: true, attributeFilter: ['class'] });
  ukurNav();
})();
