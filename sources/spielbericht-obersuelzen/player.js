(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const qa = selector => [...document.querySelectorAll(selector)];
  const rows = qa('.event'), filters = $('filters'), pageSize = 8;
  const normalize = text => text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('ß','ss');
  let matches = rows, page = 0;
  function showPage(scroll = false) {
    const first = page * pageSize, subset = matches.slice(first, first + pageSize);
    rows.forEach(row => row.hidden = !subset.includes(row));
    $('prev').disabled = page === 0;
    $('next').disabled = first + pageSize >= matches.length;
    $('range').textContent = matches.length ? (first + 1) + ' bis ' + (first + subset.length) + ' von ' + matches.length : 'Keine Treffer';
    $('total').textContent = matches.length ? matches.length + (matches.length === 1 ? ' Szene' : ' Szenen') : 'Keine passende Szene gefunden';
    if (scroll) document.querySelector('.listhead').scrollIntoView({block:'start'});
  }
  function search() {
    const data = Object.fromEntries(new FormData(filters));
    matches = rows.filter(row => ['team','half','kind'].every(k => !data[k] || data[k] === row.dataset[k]) &&
      normalize(row.textContent).includes(normalize(data.search)));
    page = 0;
    showPage();
  }
  $('prev').onclick = () => { page--; showPage(true) };
  $('next').onclick = () => { page++; showPage(true) };
  filters.addEventListener('input', search);
  filters.addEventListener('reset', () => setTimeout(search,0));
  filters.onsubmit = e => { e.preventDefault(); search() };
  search();

  const sortButton = $('order-grades');
  const squads = qa('.rating-team ul').map(list => ({list, original: [...list.children]}));
  const score = row => Number(row.dataset.grade || Infinity);
  sortButton.hidden = false;
  sortButton.onclick = () => {
    const ranked = sortButton.getAttribute('aria-pressed') !== 'true';
    sortButton.setAttribute('aria-pressed', String(ranked));
    for (const {list, original} of squads) {
      list.replaceChildren(...(ranked ? [...original].sort((a, b) => score(a) - score(b)) : original));
    }
  };

  $('draw').onclick = () => {
    const hide = document.body.classList.toggle('no-draw');
    $('draw').setAttribute('aria-pressed',String(!hide));
    $('draw').textContent = hide ? 'Markierungen einblenden' : 'Markierungen ausblenden';
  };
  const nav = qa('.links a');
  function mark(force = false) {
    const active = nav.filter(a => document.querySelector(a.hash).getBoundingClientRect().top <= 110).pop() || nav[0];
    if (force || !active.hasAttribute('aria-current')) {
      nav.forEach(a => a.removeAttribute('aria-current'));
      active.setAttribute('aria-current','location');
      const menu = active.parentElement;
      if (menu.scrollWidth > menu.clientWidth) menu.scrollLeft += active.getBoundingClientRect().left - menu.getBoundingClientRect().left - 20;
    }
  }
  window.addEventListener('scroll',() => mark(),{passive:true});
  window.addEventListener('resize',() => mark(true));
  mark();

  const modal = $('player'), film = $('film'), status = $('status');
  const shortURL = 'https://loggel.github.io/static-pages/spielbericht-obersuelzen/';
  let selected, queue = [], end = null, start = 0, rate = 1, generation = 0;
  function continueFull() {
    end = null;
    $('plus').textContent = 'Freie Wiedergabe';
    $('plus').disabled = true;
    status.textContent = '';
  }
  function playHere(seconds) {
    const thisGeneration = ++generation;
    film.currentTime = seconds;
    film.playbackRate = rate;
    film.play().catch(err => {
      if (generation !== thisGeneration || err.name === 'AbortError') return;
      status.textContent = err.name === 'NotAllowedError' ? 'Zum Starten im Video auf Wiedergabe tippen.' :
        'Das Video konnte nicht geladen werden. Die Szene lässt sich über den Veo-Link direkt öffnen.';
    });
  }
  function openScene(row) {
    if (!row) return;
    selected = row;
    const pos = queue.indexOf(row);
    $('back').disabled = pos <= 0;
    $('ahead').disabled = pos >= queue.length - 1;
    $('video-title').textContent = row.querySelector('h3').textContent;
    $('video-note').textContent = row.querySelector('p').textContent;
    $('video-meta').textContent = row.querySelector('.evmin').textContent + ' · ' + row.querySelector('.byline').textContent + ' · ' + row.querySelector('.watch').textContent.trim();
    $('copy').textContent = 'Link kopieren';
    $('open').href = row.querySelector('a').href;
    start = +row.dataset.in;
    end = +row.dataset.out;
    $('plus').textContent = 'Weiterlaufen';
    $('plus').disabled = false;
    status.textContent = '';
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    playHere(start);
  }
  qa('[data-event]').forEach(a => a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !modal.showModal || !film.canPlayType('video/mp4')) return;
    e.preventDefault();
    const rating = a.closest('.rating-team li, .standout');
    if (rating) {
      queue = [...rating.querySelectorAll('[data-event]')].map(link => rows.find(r => r.dataset.id === link.dataset.event));
    } else {
      queue = a.closest('.event') ? matches : rows;
    }
    openScene(queue.find(row => row.dataset.id === a.dataset.event));
  }));
  function closePlayer() {
    film.pause();
    modal.close();
  }
  $('close').onclick = closePlayer;
  modal.addEventListener('cancel', () => film.pause());
  modal.addEventListener('close', () => { film.pause(); end = null; ++generation; });
  modal.addEventListener('click',e => {
    if (e.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) closePlayer();
  });
  $('back').onclick = () => openScene(queue[queue.indexOf(selected)-1]);
  $('ahead').onclick = () => openScene(queue[queue.indexOf(selected)+1]);
  $('replay').onclick = () => openScene(selected);
  $('slow').onclick = () => {
    rate = rate === 1 ? .5 : 1;
    film.playbackRate = rate;
    $('slow').setAttribute('aria-pressed',String(rate !== 1));
  };
  $('plus').onclick = () => {
    continueFull();
    if (film.paused) film.play().catch(()=>{status.textContent='Auf Wiedergabe tippen, um das Spiel fortzusetzen.'});
  };
  film.addEventListener('timeupdate', () => {
    if (end !== null && !film.seeking && !film.paused && film.currentTime >= end) {
      end = null;
      film.pause();
      status.textContent = 'Szenenende. Mit „Weiterlaufen“ geht das Spiel weiter.';
    }
  });
  film.addEventListener('playing', () => status.textContent='');
  film.addEventListener('error', () => status.textContent='Das Original ist momentan nicht erreichbar. Direktlink über Veo versuchen.');
  $('copy').onclick = async () => {
    const url = shortURL + '#szene-' + selected.dataset.id;
    try {
      await navigator.clipboard.writeText(url);
      $('copy').textContent = 'Kopiert';
    } catch { status.textContent = url; }
  };
  function anchor() {
    const match = location.hash.match(/^#szene-(\d+)$/);
    if (!match) return;
    queue = rows;
    openScene(rows.find(row => row.dataset.id === match[1]));
  }
  window.addEventListener('hashchange',anchor);
  anchor();
})();
