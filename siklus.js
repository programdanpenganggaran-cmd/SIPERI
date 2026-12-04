'use strict';
// Beranda "Satu tahun anggaran": periode bulan ini, kartu Bulan ini, garis kemajuan,
// peta persil yang tergambar, parallax hero, dan kemunculan bagian saat digulir.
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

  // Peta dimuat sebagai SVG inline agar garis persil dapat digambar saat halaman dibuka.
  // Bila gagal, lapisan kembali memakai gambar latar biasa.
  const layers = [...document.querySelectorAll('.map-layer')];
  for (const layer of layers) {
    const source = layer.classList.contains('map-far') ? 'peta-kontur.svg' : 'peta-persil.svg';
    if (!window.fetch) { layer.classList.add('is-static'); continue; }
    const fallback = setTimeout(() => layer.classList.add('is-static'), 2500);
    fetch(source).then(response => response.ok ? response.text() : Promise.reject())
      .then(text => {
        if (layer.classList.contains('is-static')) return;
        clearTimeout(fallback);
        const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
        if (svg.nodeName !== 'svg') throw new Error('bukan SVG');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        layer.append(document.importNode(svg, true));
        layer.classList.add('is-inline');
      })
      .catch(() => { clearTimeout(fallback); layer.classList.add('is-static'); });
  }

  // Bagian muncul sekali saat pertama kali terlihat.
  const entering = [...document.querySelectorAll('.cycle-head, .period, .app-showcase')];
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

  // Mask penyingkap judul hanya dipakai selama animasinya; setelah selesai dilepas agar judul tidak
  // menjadi lapisan bermask yang harus disusun ulang setiap kali digulir.
  for (const title of document.querySelectorAll('.is-home .intro h1, .cycle-head h2')) {
    const done = event => { if (event.animationName === 'siperi-reveal') title.classList.add('is-revealed'); };
    title.addEventListener('animationend', done);
    title.addEventListener('animationcancel', done);
  }

  const hero = document.querySelector('.intro');
  // Lapisan parallax dan kecepatannya (bagian dari tinggi layar per satu layar gulir).
  const drift = [
    ...[...document.querySelectorAll('.map-far')].map(node => ({ node, speed: .16, prop: 'transform' })),
    ...[...document.querySelectorAll('.map-near')].map(node => ({ node, speed: .38, prop: 'transform' })),
    ...[...document.querySelectorAll('.is-home .intro h1, .is-home .intro > p:not(.eyebrow)')].map(node => ({ node, speed: -.07, prop: 'translate' })),
    ...(document.getElementById('now-card') ? [{ node: document.getElementById('now-card'), speed: -.03, prop: 'translate' }] : [])
  ];
  let frame = 0;
  let heroVisible = true;
  let viewHeight = innerHeight;
  let lastHero = -1;

  function render() {
    frame = 0;
    // Kemajuan gulir di hero (0 di atas, 1 setelah satu layar) menggeser lapisan parallax secara langsung.
    if (hero && heroVisible) {
      const on = motion();
      const progress = on ? Math.max(0, Math.min(1, scrollY / Math.max(1, hero.offsetTop + hero.offsetHeight))) : 0;
      const shift = Math.round(progress * viewHeight * 10) / 10;
      if (shift !== lastHero) {
        lastHero = shift;
        for (const { node, speed, prop } of drift) {
          const y = (shift * speed).toFixed(1);
          if (!on) node.style[prop] = '';
          else if (prop === 'transform') node.style.transform = `translate3d(0, ${y}px, 0)`;
          else node.style.translate = `0 ${y}px`;
        }
      }
    }
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(render); };

  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; schedule(); }).observe(hero);
  }
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('siperi-motion', () => { lastHero = -1; schedule(); });
  addEventListener('resize', () => { viewHeight = innerHeight; lastHero = -1; schedule(); }, { passive: true });
  addEventListener('hashchange', schedule);
  schedule();
})();
