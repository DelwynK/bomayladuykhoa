/* Trông chờ cái dell j — mọi xử lý đều chạy trên trình duyệt. */
(() => {
  'use strict';

  const CFG = window.ALBUM_CONFIG || { photos: [], card: { defaultMessage: '', suggestions: [] } };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const raf = () => new Promise((r) => requestAnimationFrame(r));

  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceMQ.matches;
  reduceMQ.addEventListener && reduceMQ.addEventListener('change', (e) => { reduce = e.matches; });
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } }
  };

  const state = { name: '', scene: 'name', busy: false };

  /* ---------------- Chữ hiện theo từng từ ---------------- */
  function split(el) {
    if (!el || el.dataset.splitDone) return;
    let i = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'w';
            const wi = document.createElement('span'); wi.className = 'wi';
            wi.style.setProperty('--i', i++);
            wi.textContent = part;
            w.append(wi); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
    el.dataset.splitDone = '1';
  }
  $$('[data-split]').forEach(split);

  /* ---------------- Tiến trình ---------------- */
  const order = ['name', 'gift', 'album'];
  const labels = { name: ['01', 'Tên của bạn'], gift: ['02', 'Mở quà'], album: ['03', 'Nhìn lại'] };
  const pSteps = $$('.progress li');
  function setProgress(idx) {
    $('.progress').style.setProperty('--p', idx / (order.length - 1));
    pSteps.forEach((li, i) => {
      li.classList.toggle('is-done', i < idx);
      li.classList.toggle('is-active', i === idx);
      if (i === idx) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
  }

  /* ---------------- Chuyển cảnh cinematic ---------------- */
  const scenes = {};
  $$('.scene').forEach((s) => { scenes[s.dataset.scene] = s; });
  const curtain = $('#curtain');
  const c1 = $('.c1', curtain), c2 = $('.c2', curtain), cLabel = $('.c-label', curtain);
  const EASE = 'cubic-bezier(.76,0,.24,1)';
  // Nếu trình duyệt tạm dừng hiệu ứng (tab ẩn, máy yếu) thì tự kết thúc để không kẹt chuyển cảnh.
  const anim = (el, kf, opts) => {
    const a = el.animate(kf, Object.assign({ fill: 'forwards' }, opts));
    const ms = (opts.duration || 0) + (opts.delay || 0) + 400;
    return Promise.race([
      a.finished.catch(() => {}),
      new Promise((r) => setTimeout(() => { try { a.finish(); } catch (e) {} r(); }, ms))
    ]);
  };

  async function curtainIn(lbl) {
    $('.c-num', curtain).textContent = lbl[0];
    $('.c-text', curtain).textContent = lbl[1];
    curtain.classList.add('on');
    if (reduce) {
      await anim(c2, [{ transform: 'none', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260 });
      return;
    }
    await Promise.all([
      anim(c1, [{ transform: 'translate3d(0,101%,0)' }, { transform: 'translate3d(0,0,0)' }], { duration: 720, easing: EASE }),
      anim(c2, [{ transform: 'translate3d(0,101%,0)' }, { transform: 'translate3d(0,0,0)' }], { duration: 720, delay: 110, easing: EASE })
    ]);
    await anim(cLabel, [{ opacity: 0, transform: 'translate3d(0,24px,0)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.22,1,.36,1)' });
    await wait(300);
  }
  async function curtainOut() {
    if (reduce) {
      await anim(c2, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    } else {
      anim(cLabel, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate3d(0,-18px,0)' }], { duration: 380, easing: 'ease-in' });
      await Promise.all([
        anim(c2, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-101%,0)' }], { duration: 820, delay: 160, easing: EASE }),
        anim(c1, [{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(0,-101%,0)' }], { duration: 820, delay: 260, easing: EASE })
      ]);
    }
    curtain.classList.remove('on');
    [c1, c2, cLabel].forEach((e) => e.getAnimations().forEach((a) => a.cancel()));
  }

  function enter(sc) {
    sc.classList.remove('is-in');
    void sc.offsetWidth;
    requestAnimationFrame(() => sc.classList.add('is-in'));
  }

  async function go(to) {
    if (state.busy || to === state.scene) return;
    state.busy = true;
    const from = scenes[state.scene], next = scenes[to];
    await curtainIn(labels[to]);

    from.hidden = true; from.classList.remove('is-in');
    if (to === 'gift') prepareGift();
    if (to === 'album') buildAlbum();
    if (to === 'name') resetAll();
    next.hidden = false;
    state.scene = to;
    window.scrollTo(0, 0);
    setProgress(order.indexOf(to));
    if (to === 'album') { measure(); updateCarousel(); }

    enter(next);
    await curtainOut();
    const h = $('[tabindex="-1"]', next);
    if (h) h.focus({ preventScroll: true });
    if (to === 'album') afterAlbumEnter();
    state.busy = false;
  }

  /* ---------------- Bước 1: nhập tên ---------------- */
  const nameForm = $('#name-form'), nameInput = $('#name'), nameField = $('#name-field'), nameErr = $('#name-error');
  nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = nameInput.value.trim().replace(/\s+/g, ' ');
    if (!v) {
      nameErr.textContent = 'Nhập tên hoặc biệt danh trước đã nhé.';
      nameInput.setAttribute('aria-invalid', 'true');
      nameField.classList.remove('shake'); void nameField.offsetWidth; nameField.classList.add('shake');
      nameInput.focus();
      return;
    }
    state.name = v;
    nameInput.blur();
    if (store.get('music') !== 'off') music.start();
    go('gift');
  });
  nameInput.addEventListener('input', () => {
    if (nameErr.textContent) { nameErr.textContent = ''; nameInput.removeAttribute('aria-invalid'); }
  });

  /* ---------------- Bước 2: mở quà ---------------- */
  const gift = $('#gift'), openBtn = $('#open-gift'), greet = $('#greet');
  function prepareGift() {
    greet.textContent = 'Gửi ';
    const nw = document.createElement('span'); nw.className = 'nw';
    const em = document.createElement('em'); em.textContent = state.name;
    nw.append(em, document.createTextNode(','));
    greet.append(nw);
    delete greet.dataset.splitDone;
    greet.setAttribute('aria-label', 'Gửi ' + state.name + ',');
    split(greet);
    gift.classList.remove('opening');
    openBtn.disabled = false;
    prank.classList.remove('show');
    scenes.gift.classList.remove('revealing');
  }
  async function openGift() {
    if (gift.classList.contains('opening') || state.busy) return;
    gift.classList.add('opening');
    openBtn.disabled = true;
    preloadPhotos();
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) { /* */ } }
    music.chime();
    setTimeout(() => {
      const r = gift.getBoundingClientRect();
      fx.burst(r.left + r.width / 2, r.top + r.height * 0.36);
    }, reduce ? 0 : 560);

    // Chữ bất ngờ bay ra từ hộp
    await wait(reduce ? 150 : 700);
    scenes.gift.classList.add('revealing');
    prank.classList.add('show');
    if (!reduce) {
      setTimeout(() => {
        const r = $('.prank-text', prank).getBoundingClientRect();
        fx.burst(r.left + r.width * 0.15, r.bottom);
        fx.burst(r.right - r.width * 0.15, r.bottom);
        music.chime();
      }, 1000);
    }
    await wait(reduce ? 1800 : 3600);
    go('album');
  }

  // Tách chữ bất ngờ thành từng ký tự để bay lên lần lượt
  const prank = $('#prank');
  (() => {
    const box = $('.prank-text', prank);
    const text = box.textContent;
    box.textContent = '';
    box.setAttribute('aria-label', text);
    Array.from(text).forEach((c, i) => {
      const s = document.createElement('span');
      s.className = 'ch'; s.setAttribute('aria-hidden', 'true');
      s.textContent = c;
      s.style.setProperty('--i', i);
      s.style.setProperty('--x', ((Math.random() - 0.5) * 120).toFixed(0) + 'px');
      s.style.setProperty('--r', ((Math.random() - 0.5) * 70).toFixed(0) + 'deg');
      box.append(s);
    });
  })();
  gift.addEventListener('click', openGift);
  openBtn.addEventListener('click', openGift);

  /* ---------------- Bước 3: album ---------------- */
  const track = $('#track');
  let slides = [], pols = [], metrics = [], active = 0, built = false;

  function preloadPhotos() {
    CFG.photos.slice(0, 3).forEach((p) => { const i = new Image(); i.decoding = 'async'; i.src = p.src; });
  }

  function buildAlbum() {
    $('#album-for').textContent = state.name || 'bạn';
    if (built) return;
    built = true;
    const frag = document.createDocumentFragment();
    CFG.photos.forEach((p, i) => {
      const slide = document.createElement('div');
      slide.className = 'slide';
      slide.style.setProperty('--i', i);
      slide.innerHTML =
        '<div class="pol" role="button" tabindex="0" aria-pressed="false">' +
          '<div class="flip">' +
            '<figure class="face face-front"><div class="photo"><img alt="" draggable="false" width="600" height="600"></div><figcaption class="caption"></figcaption></figure>' +
            '<div class="face face-back" aria-hidden="true"><p class="back-date"></p><p class="back-note"></p><p class="back-hint">chạm để lật lại</p></div>' +
          '</div>' +
        '</div>';
      const img = $('img', slide);
      img.decoding = 'async';
      img.loading = i < 2 ? 'eager' : 'lazy';
      img.src = p.src; img.alt = p.alt || '';
      $('.caption', slide).textContent = p.caption || '';
      $('.back-date', slide).textContent = p.date || '';
      $('.back-note', slide).textContent = p.note || '';
      const pol = $('.pol', slide);
      if (p.video) {
        const ph = $('.photo', slide);
        if (p.preview && !reduce) {
          const v = document.createElement('video');
          v.className = 'vprev'; v.muted = true; v.loop = true; v.playsInline = true;
          v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
          v.preload = 'none'; v.poster = p.src; v.dataset.src = p.preview;
          ph.append(v);
        }
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'vplay';
        b.setAttribute('aria-label', 'Xem video có tiếng');
        b.innerHTML = '<span class="vplay-ic" aria-hidden="true"></span><span class="vplay-t">xem có tiếng</span>';
        ph.append(b);
        pol.classList.add('is-video');
      }
      pol.dataset.rot = ((i % 2 ? 1 : -1) * (1.6 + ((i * 7) % 3) * 0.7)).toFixed(2);
      pol.setAttribute('aria-label', 'Ảnh ' + (i + 1) + ': ' + (p.caption || '') + '. Nhấn để lật xem mặt sau.');
      frag.append(slide);
    });
    track.append(frag);
    slides = $$('.slide', track);
    pols = slides.map((s) => $('.pol', s));
    $('#count-all').textContent = String(slides.length).padStart(2, '0');
  }

  function measure() {
    metrics = slides.map((s) => ({ c: s.offsetLeft + s.offsetWidth / 2, w: s.offsetWidth }));
  }

  let ticking = false;
  function updateCarousel() {
    ticking = false;
    if (!slides.length) return;
    const center = track.scrollLeft + track.clientWidth / 2;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < slides.length; i++) {
      const m = metrics[i];
      const d = (m.c - center) / m.w;
      const a = Math.min(Math.abs(d), 1);
      const pol = pols[i];
      if (reduce) {
        pol.style.transform = '';
        pol.style.opacity = String(1 - a * 0.3);
      } else {
        const rot = (+pol.dataset.rot) * a + Math.max(-1.5, Math.min(1.5, d)) * 3;
        pol.style.transform = 'translate3d(0,' + (a * 18).toFixed(2) + 'px,0) rotate(' + rot.toFixed(2) + 'deg) scale(' + (1 - a * 0.1).toFixed(3) + ')';
        pol.style.opacity = String(1 - a * 0.35);
      }
      if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
    }
    if (best !== active) setActive(best); else updateCtrl();
  }
  function setActive(i) {
    active = i;
    const num = String(i + 1).padStart(2, '0');
    $('#count-now').textContent = num;
    updateCtrl();
    // Số lớn phía sau đổi theo ảnh
    const big = $('#bignum');
    if (big.textContent !== num) {
      if (reduce) big.textContent = num;
      else {
        big.getAnimations().forEach((a) => a.cancel());
        big.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate3d(0,-30%,0)', opacity: 0 }], { duration: 260, easing: 'ease-in' })
          .finished.then(() => {
            big.textContent = num;
            big.animate([{ transform: 'translate3d(0,30%,0)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'cubic-bezier(.22,1,.36,1)' });
          }).catch(() => {});
      }
    }
    // Màu nền theo ảnh
    const p = CFG.photos[i];
    if (p && p.tone) scenes.album.style.setProperty('--tone', p.tone);
    // Ảnh "rửa" dần khi lần đầu được xem
    clearTimeout(developT);
    developT = setTimeout(() => develop(i), 280);
    syncPreviews();
  }
  // Video xem trước: chỉ chạy ở tấm đang xem
  function syncPreviews() {
    pols.forEach((pol, k) => {
      const v = $('.vprev', pol);
      if (!v) return;
      if (k === active && state.scene === 'album' && !vp.open) {
        if (!v.src) v.src = v.dataset.src;
        const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});
      } else if (!v.paused) v.pause();
    });
  }
  let developT = 0;
  function develop(i) {
    const pol = pols[i];
    if (pol && !pol.classList.contains('developed')) pol.classList.add('developed');
  }
  function updateCtrl() {
    $('#prev').disabled = active <= 0;
    $('#next').disabled = active >= slides.length - 1;
  }
  track.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(updateCarousel); }
  }, { passive: true });

  function goTo(i, smooth = true) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    const m = metrics[i];
    if (!m) return;
    track.scrollTo({ left: m.c - track.clientWidth / 2, behavior: smooth && !reduce ? 'smooth' : 'auto' });
  }
  $('#prev').addEventListener('click', () => goTo(active - 1));
  $('#next').addEventListener('click', () => goTo(active + 1));
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(active + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(active - 1); }
  });

  function flip(pol) {
    const on = !pol.classList.contains('is-flipped');
    pol.classList.toggle('is-flipped', on);
    pol.setAttribute('aria-pressed', String(on));
    $('.face-back', pol).setAttribute('aria-hidden', String(!on));
    music.tick();
  }

  // Kéo bằng chuột trên desktop (cảm ứng dùng cuộn gốc của trình duyệt)
  let drag = null, suppressClick = false, snapTimer = 0;
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    suppressClick = false;
    drag = { x: e.clientX, sl: track.scrollLeft, moved: false, lastX: e.clientX, v: 0, t: performance.now() };
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; clearTimeout(snapTimer); track.classList.add('dragging'); }
    if (drag.moved) {
      const now = performance.now();
      drag.v = (e.clientX - drag.lastX) / Math.max(1, now - drag.t);
      drag.lastX = e.clientX; drag.t = now;
      track.scrollLeft = drag.sl - dx;
    }
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    if (drag.moved) {
      suppressClick = true;
      const fling = Math.abs(drag.v) > 0.5 ? (drag.v < 0 ? 1 : -1) : 0;
      updateCarousel();
      goTo(active + fling);
      snapTimer = setTimeout(() => track.classList.remove('dragging'), 650);
    }
    drag = null;
  });
  track.addEventListener('click', (e) => {
    if (suppressClick) { e.stopPropagation(); e.preventDefault(); suppressClick = false; return; }
    const pol = e.target.closest('.pol');
    if (!pol) return;
    const i = pols.indexOf(pol);
    if (i !== active) { e.preventDefault(); goTo(i); return; }
    if (e.target.closest('.vplay')) { e.stopPropagation(); openVideo(CFG.photos[i], e.target.closest('.vplay')); return; }
    flip(pol);
  }, true);

  /* ---------------- Trình phát video toàn màn hình ---------------- */
  const vp = { open: false, el: $('#vplayer'), video: $('#vplayer video'), wasMusic: false, back: null };
  function openVideo(p, from) {
    if (!p || !p.video || vp.open) return;
    vp.open = true; vp.back = from;
    vp.wasMusic = music.isOn();
    if (vp.wasMusic) music.stop();
    syncPreviews();
    if (vp.video.getAttribute('src') !== p.video) { vp.video.src = p.video; vp.video.poster = p.src; }
    $('.vp-cap', vp.el).textContent = p.caption || '';
    vp.el.hidden = false;
    requestAnimationFrame(() => vp.el.classList.add('on'));
    vp.video.currentTime = 0;
    const pr = vp.video.play(); if (pr && pr.catch) pr.catch(() => {});
    $('.vp-close', vp.el).focus({ preventScroll: true });
  }
  function closeVideo() {
    if (!vp.open) return;
    vp.open = false;
    vp.video.pause();
    vp.el.classList.remove('on');
    setTimeout(() => { if (!vp.open) vp.el.hidden = true; }, reduce ? 0 : 380);
    if (vp.wasMusic) music.start();
    syncPreviews();
    if (vp.back) vp.back.focus({ preventScroll: true });
  }
  $('.vp-close', vp.el).addEventListener('click', closeVideo);
  vp.el.addEventListener('click', (e) => { if (e.target === vp.el) closeVideo(); });
  vp.video.addEventListener('ended', closeVideo);
  document.addEventListener('keydown', (e) => { if (vp.open && e.key === 'Escape') closeVideo(); });
  track.addEventListener('keydown', (e) => {
    const pol = e.target.closest && e.target.closest('.pol');
    if (pol && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('.vplay')) {
      e.preventDefault();
      const i = pols.indexOf(pol);
      if (i !== active) goTo(i); else flip(pol);
    }
  });
  track.addEventListener('focusin', (e) => {
    const pol = e.target.closest('.pol');
    if (pol) { const i = pols.indexOf(pol); if (i !== active) goTo(i); }
  });

  function afterAlbumEnter() {
    if (!pols[0]) return;
    setTimeout(() => setActive(active), reduce ? 0 : 700);
    if (reduce) return;
    setTimeout(() => {
      if (state.scene !== 'album' || pols[0].classList.contains('is-flipped')) return;
      const p = pols[active];
      p.classList.add('peek');
      p.addEventListener('animationend', () => p.classList.remove('peek'), { once: true });
    }, 2300);
  }

  let rz = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(rz);
    rz = requestAnimationFrame(() => { if (state.scene === 'album') { measure(); updateCarousel(); goTo(active, false); } fx.resize(); });
  });

  // Đoạn kết hiện khi cuộn tới
  const outro = $('#outro');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) outro.classList.add('revealed'); });
    }, { threshold: 0.2 }).observe(outro);
  } else outro.classList.add('revealed');

  $('#restart').addEventListener('click', () => go('name'));
  function resetAll() {
    pols.forEach((p) => { p.classList.remove('is-flipped'); p.setAttribute('aria-pressed', 'false'); });
    track.scrollLeft = 0; active = 0;
    $$('.vprev', track).forEach((v) => v.pause());
    outro.classList.remove('revealed');
    gift.classList.remove('opening');
    nameInput.value = state.name;
    nameInput.dispatchEvent(new Event('input'));
  }

  /* ---------------- Nhạc (tạo bằng Web Audio, không cần file) ---------------- */
  const music = (() => {
    const AC = window.AudioContext || window.webkitAudioContext;
    let ctx = null, master, bus, timer = 0, next = 0, step = 0, on = false;
    const btn = $('#music');
    const spb = 60 / 76 / 2;
    const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const CHORDS = [[48, 55, 64, 67, 71], [45, 52, 60, 64, 67], [41, 48, 57, 60, 64], [43, 50, 59, 62, 67]];
    const ARP = [1, 2, 3, 4, 3, 2, 3, 2];
    const MEL = [76, 0, 74, 0, 72, 0, 74, 76, 72, 0, 0, 0, 69, 0, 72, 0, 69, 0, 72, 74, 76, 0, 74, 0, 74, 0, 0, 71, 0, 72, 74, 0];

    function init() {
      if (ctx) return true;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
      const delay = ctx.createDelay(1); delay.delayTime.value = spb * 1.5;
      const fb = ctx.createGain(); fb.gain.value = 0.3;
      const wet = ctx.createGain(); wet.gain.value = 0.3;
      bus = ctx.createGain();
      bus.connect(lp); bus.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(lp);
      lp.connect(master); master.connect(ctx.destination);
      return true;
    }
    function note(freq, t, dur, vol, type) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(bus);
      o.start(t); o.stop(t + dur + 0.05);
    }
    function play(s, t) {
      const chord = CHORDS[Math.floor(s / 8) % 4];
      if (s % 8 === 0) note(f(chord[0] - 12), t, 2.8, 0.09, 'triangle');
      note(f(chord[ARP[s % 8]]), t, 1.4, 0.045, 'sine');
      const m = MEL[s % 32];
      if (m && Math.floor(s / 32) % 2 === 1) {
        note(f(m), t, 1.8, 0.07, 'sine');
        note(f(m) * 2, t, 0.6, 0.012, 'sine');
      }
    }
    function schedule() {
      while (next < ctx.currentTime + 0.25) { play(step, next); next += spb; step++; }
    }
    function setBtn() {
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? 'Tắt nhạc' : 'Bật nhạc');
    }
    function start() {
      if (!init()) return;
      ctx.resume();
      if (on) return;
      on = true; setBtn();
      next = ctx.currentTime + 0.08;
      clearInterval(timer); timer = setInterval(schedule, 60);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 1.8);
    }
    function stop() {
      if (!on) return;
      on = false; setBtn();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
      setTimeout(() => { if (!on) clearInterval(timer); }, 700);
    }
    function chime() {
      if (!on || !ctx) return;
      const t = ctx.currentTime + 0.5;
      [84, 88, 91, 96].forEach((m, i) => note(f(m), t + i * 0.09, 1.6, 0.05, 'sine'));
    }
    function tick() {
      if (!on || !ctx) return;
      note(f(91), ctx.currentTime, 0.4, 0.03, 'triangle');
    }
    btn.addEventListener('click', () => {
      if (on) { stop(); store.set('music', 'off'); } else { start(); store.set('music', 'on'); }
    });
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else if (on) ctx.resume();
    });
    return { start, stop, chime, tick, isOn: () => on };
  })();

  /* ---------------- Hạt bụi sao ---------------- */
  const fx = (() => {
    const cv = $('#fx'), ctx = cv.getContext('2d');
    const P = [];
    const COLORS = ['#B4533A', '#5B6B3F', '#D9A441', '#E9C9A0', '#8F3E2A'];
    let w = 0, h = 0, running = false, last = 0;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = innerWidth; h = innerHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    function add(p) {
      if (P.length > 280) P.shift();
      P.push(p);
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); }
    }
    function sparkle(x, y, r, rot) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
      ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
      ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
      ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
      ctx.fill(); ctx.restore();
    }
    function loop(now) {
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      ctx.clearRect(0, 0, w, h);
      for (let i = P.length - 1; i >= 0; i--) {
        const p = P[i];
        p.life -= dt;
        if (p.life <= 0) { P.splice(i, 1); continue; }
        const k = Math.pow(p.drag, dt * 60);
        p.vx *= k; p.vy = p.vy * k + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        const a = Math.min(1, (p.life / p.max) * 1.6);
        ctx.globalAlpha = a; ctx.fillStyle = p.c;
        if (p.shape === 0) {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (0.4 + 0.6 * a), 0, 6.2832); ctx.fill();
        } else if (p.shape === 1) {
          sparkle(p.x, p.y, p.s * (0.5 + 0.5 * a), p.rot);
        } else {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 2));
          ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      if (P.length) requestAnimationFrame(loop);
      else { running = false; ctx.clearRect(0, 0, w, h); }
    }
    const R = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[(Math.random() * arr.length) | 0];
    function dust(x, y, n) {
      for (let i = 0; i < n; i++) {
        const big = Math.random() < 0.35;
        const life = R(0.5, 1.1);
        add({ x: x + R(-4, 4), y: y + R(-4, 4), vx: R(-24, 24), vy: R(-20, 14), g: 40, drag: 0.95,
          s: big ? R(4, 7) : R(1.2, 2.6), shape: big ? 1 : 0, rot: R(0, 3), vr: R(-3, 3),
          c: pick(COLORS), life, max: life });
      }
    }
    function burst(x, y) {
      if (reduce) return;
      for (let i = 0; i < 90; i++) {
        const ang = -Math.PI / 2 + R(-1.15, 1.15), sp = R(180, 560);
        const life = R(1.2, 2.2);
        add({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 560, drag: 0.982,
          s: R(5, 12), shape: Math.random() < 0.55 ? 1 : 2, rot: R(0, 6), vr: R(-8, 8),
          c: pick(COLORS), life, max: life });
      }
    }
    return { resize, dust, burst };
  })();

  // Bụi sao theo con trỏ (chỉ desktop)
  if (finePointer) {
    let lx = 0, ly = 0;
    window.addEventListener('pointermove', (e) => {
      if (reduce || e.pointerType !== 'mouse') return;
      const d = Math.hypot(e.clientX - lx, e.clientY - ly);
      if (d < 7) return;
      lx = e.clientX; ly = e.clientY;
      fx.dust(e.clientX, e.clientY, Math.min(3, 1 + (d / 24) | 0));
    }, { passive: true });

    // Con trỏ tùy biến: ngôi sao xoay, phóng to khi rê lên vật bấm được
    if (!reduce) {
      const html = document.documentElement;
      const starEl = $('.cur-star');
      html.classList.add('has-cursor');
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        starEl.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)';
        html.classList.add('m-on');
      }, { passive: true });
      const setMode = (mode) => {
        html.classList.toggle('m-hover', mode === 'hover');
        html.classList.toggle('m-big', mode === 'big');
        html.classList.toggle('m-text', mode === 'text');
      };
      const evaluate = (t) => {
        if (!t || !t.closest) return setMode('');
        if (t.closest('input[type="text"], textarea')) return setMode('text');
        if (t.closest('.pol, .gift')) return setMode('big');
        if (t.closest('a, button, label, [role="button"], [role="tab"], .sw')) return setMode('hover');
        setMode('');
      };
      document.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') evaluate(e.target); });
      document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) html.classList.remove('m-on'); });
      window.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') return;
        html.classList.add('m-down');
        fx.dust(e.clientX, e.clientY, 6);
      });
      window.addEventListener('pointerup', () => html.classList.remove('m-down'));
    }

    // Nút "nam châm"
    $$('.btn-primary').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        if (reduce) return;
        const r = b.getBoundingClientRect();
        b.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * 0.18).toFixed(1) + 'px');
        b.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1) + 'px');
      });
      b.addEventListener('pointerleave', () => { b.style.setProperty('--mx', '0px'); b.style.setProperty('--my', '0px'); });
    });
  }

  /* ---------------- Làm thiệp ---------------- */
  const sheet = $('#sheet'), sheetBody = $('#sheet-body'), canvas = $('#card-canvas'), cctx = canvas.getContext('2d');
  const cTo = $('#c-to'), cMsg = $('#c-msg'), cSign = $('#c-sign'), cCount = $('#c-count');
  const tabW = $('#tab-write'), tabP = $('#tab-preview'), tabs = $('.tabs'), footPrev = $('#foot-preview');
  let lastFocus = null;

  cMsg.value = CFG.card.defaultMessage || '';
  const chips = $('#chips');
  (CFG.card.suggestions || []).forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = s.label;
    b.addEventListener('click', () => { cMsg.value = s.text; onCardInput(); });
    chips.append(b);
  });

  const THEMES = {
    kem: { paper: '#F7F1E6', ink: '#2B2A26', soft: 'rgba(43,42,38,.55)', accent: '#B4533A', line: 'rgba(91,107,63,.2)', margin: 'rgba(180,83,58,.35)', tape: 'rgba(217,198,160,.85)', star: '#5B6B3F' },
    reu: { paper: '#5B6B3F', ink: '#F7F1E6', soft: 'rgba(247,241,230,.6)', accent: '#F1D7A8', line: 'rgba(247,241,230,.14)', margin: 'rgba(241,215,168,.35)', tape: 'rgba(180,83,58,.75)', star: '#F1D7A8' },
    gach: { paper: '#B4533A', ink: '#FBF4E8', soft: 'rgba(251,244,232,.65)', accent: '#F1D7A8', line: 'rgba(251,244,232,.15)', margin: 'rgba(241,215,168,.4)', tape: 'rgba(91,107,63,.75)', star: '#F1D7A8' }
  };
  const fontsReady = (async () => {
    try {
      await Promise.all([
        document.fonts.load('500 88px "Fraunces"', 'Gửi ạ'),
        document.fonts.load('italic 400 88px "Fraunces"', 'Gửi ạ'),
        document.fonts.load('52px "Patrick Hand"', 'Gửi ạ'),
        document.fonts.load('600 24px "Be Vietnam Pro"', 'Gửi ạ')
      ]);
    } catch (e) { /* dùng font dự phòng */ }
  })();

  function data() {
    const t = $('input[name="theme"]:checked');
    return {
      to: cTo.value.trim(),
      msg: cMsg.value.trim(),
      sign: cSign.value.trim(),
      theme: t ? t.value : 'kem'
    };
  }

  function wrap(ctx, text, maxW) {
    const out = [];
    text.split('\n').forEach((par) => {
      const words = par.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      let line = '';
      words.forEach((word) => {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width <= maxW) { line = t; return; }
        if (line) out.push(line);
        let wd = word;
        while (ctx.measureText(wd).width > maxW && wd.length > 1) {
          let k = wd.length;
          while (k > 1 && ctx.measureText(wd.slice(0, k)).width > maxW) k--;
          out.push(wd.slice(0, k)); wd = wd.slice(k);
        }
        line = wd;
      });
      out.push(line);
    });
    return out;
  }

  function star(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.15, y - r * 0.15, x + r, y);
    ctx.quadraticCurveTo(x + r * 0.15, y + r * 0.15, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.15, y + r * 0.15, x - r, y);
    ctx.quadraticCurveTo(x - r * 0.15, y - r * 0.15, x, y - r);
    ctx.fill();
  }

  function drawCard(ctx, d) {
    const W = 1080, H = 1350, T = THEMES[d.theme] || THEMES.kem;
    const LINE0 = 482, LH = 74, LEFT = 180, RIGHT = 960;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H);
    const vg = ctx.createRadialGradient(W / 2, H * 0.4, 200, W / 2, H / 2, 900);
    vg.addColorStop(0, 'rgba(255,255,255,0.06)'); vg.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    // Dòng kẻ + lề
    ctx.strokeStyle = T.line; ctx.lineWidth = 2;
    for (let y = LINE0; y <= 1140; y += LH) { ctx.beginPath(); ctx.moveTo(80, y); ctx.lineTo(1000, y); ctx.stroke(); }
    ctx.strokeStyle = T.margin; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(140, 60); ctx.lineTo(140, H - 60); ctx.stroke();

    // Băng keo
    ctx.save(); ctx.translate(W / 2, 34); ctx.rotate(-0.04);
    ctx.fillStyle = T.tape; ctx.fillRect(-120, -28, 240, 62); ctx.restore();

    // Nhãn
    ctx.fillStyle = T.soft; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ctx.font = '600 24px "Be Vietnam Pro", system-ui, sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
    ctx.fillText('SỔ TAY KỶ NIỆM', LEFT, 170);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

    // Con dấu 26.11
    ctx.save(); ctx.translate(890, 190); ctx.rotate(-0.14);
    ctx.strokeStyle = T.accent; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = T.accent; ctx.textAlign = 'center';
    ctx.font = '500 46px "Fraunces", Georgia, serif'; ctx.fillText('26.11', 0, 14);
    ctx.font = '600 15px "Be Vietnam Pro", system-ui, sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.fillText('NGÀY VUI', 2, 44);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();

    // Tiêu đề
    ctx.textAlign = 'left'; ctx.fillStyle = T.ink;
    const title = 'Gửi ' + (d.to || 'bạn') + ',';
    let fs = 92;
    do { ctx.font = 'italic 400 ' + fs + 'px "Fraunces", Georgia, serif'; fs -= 4; } while (ctx.measureText(title).width > 640 && fs > 44);
    ctx.fillText(title, LEFT, 360);

    // Lời nhắn
    const msg = d.msg || '…';
    let size = 62, lines;
    const maxLines = Math.floor((1140 - LINE0) / LH) + 1;
    for (;;) {
      ctx.font = size + 'px "Patrick Hand", "Comic Sans MS", cursive';
      lines = wrap(ctx, msg, RIGHT - LEFT);
      if (lines.length <= maxLines || size <= 38) break;
      size -= 4;
    }
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] += '…'; }
    ctx.fillStyle = T.ink;
    lines.forEach((ln, i) => ctx.fillText(ln, LEFT, LINE0 - 12 + i * LH));

    // Ký tên
    ctx.textAlign = 'right'; ctx.fillStyle = T.accent;
    ctx.font = '62px "Patrick Hand", "Comic Sans MS", cursive';
    ctx.fillText('— ' + (d.sign || state.name || 'mình'), RIGHT, 1218);

    // Sao trang trí
    ctx.fillStyle = T.star;
    star(ctx, 214, 1206, 20); star(ctx, 252, 1176, 10);
    ctx.globalAlpha = 0.6; star(ctx, 760, 108, 14); ctx.globalAlpha = 1;

    // Chân thiệp
    ctx.textAlign = 'center'; ctx.fillStyle = T.soft;
    ctx.font = '500 22px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText('Trông chờ cái dell j · 26.11', W / 2, 1300);
    ctx.restore();
  }

  let renderQ = 0;
  function render() { cancelAnimationFrame(renderQ); renderQ = requestAnimationFrame(() => drawCard(cctx, data())); }
  function onCardInput() { cCount.textContent = cMsg.value.length + '/280'; render(); }
  [cTo, cMsg, cSign].forEach((el) => el.addEventListener('input', onCardInput));
  $$('input[name="theme"]').forEach((r) => r.addEventListener('change', render));
  fontsReady.then(render);

  function setView(v) {
    sheetBody.dataset.view = v;
    const p = v === 'preview';
    tabW.setAttribute('aria-selected', String(!p));
    tabP.setAttribute('aria-selected', String(p));
    tabs.classList.toggle('is-preview', p);
    footPrev.textContent = p ? 'Sửa tiếp' : 'Xem trước';
    if (p) render();
  }
  tabW.addEventListener('click', () => setView('write'));
  tabP.addEventListener('click', () => setView('preview'));
  footPrev.addEventListener('click', () => setView(sheetBody.dataset.view === 'preview' ? 'write' : 'preview'));

  function openSheet() {
    lastFocus = document.activeElement;
    if (!cSign.value) cSign.value = state.name;
    onCardInput();
    setView('write');
    sheet.hidden = false;
    document.body.classList.add('lock');
    void sheet.offsetWidth;
    sheet.classList.add('open');
    setTimeout(() => cTo.focus({ preventScroll: true }), reduce ? 0 : 450);
  }
  function closeSheet() {
    sheet.classList.remove('open');
    document.body.classList.remove('lock');
    setTimeout(() => { if (!sheet.classList.contains('open')) sheet.hidden = true; }, reduce ? 0 : 650);
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  $('#open-card').addEventListener('click', openSheet);
  $$('[data-close]', sheet).forEach((b) => b.addEventListener('click', closeSheet));
  document.addEventListener('keydown', (e) => {
    if (sheet.hidden) return;
    if (e.key === 'Escape') closeSheet();
    if (e.key === 'Tab') {
      const items = $$('button, input, textarea', sheet).filter((el) => el.offsetParent !== null && !el.disabled);
      if (!items.length) return;
      const first = items[0], lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });

  function slug(s) {
    return (s || 'ban').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ban';
  }
  const toastEl = $('#toast');
  let toastT = 0;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  $('#download').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    await fontsReady;
    drawCard(cctx, data());
    canvas.toBlob((blob) => {
      btn.disabled = false;
      if (!blob) { toast('Không tạo được ảnh, thử lại nhé.'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'thiep-26-11-' + slug(data().to || state.name) + '.png';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast('Đã tải thiệp về máy.');
      const r = btn.getBoundingClientRect();
      fx.burst(r.left + r.width / 2, r.top);
      music.chime();
    }, 'image/png');
  });

  /* ---------------- Tên nhảy theo khi gõ ---------------- */
  const echo = $('#echo'), echoName = $('#echo-name');
  let echoLen = 0;
  nameInput.addEventListener('input', () => {
    const v = nameInput.value.replace(/\s+/g, ' ').trimStart();
    const chars = Array.from(v);
    echo.classList.toggle('on', chars.length > 0);
    echoName.textContent = '';
    chars.forEach((c, i) => {
      const s = document.createElement('span');
      s.textContent = c;
      if (i >= echoLen && !reduce) s.className = 'pop';
      echoName.append(s);
    });
    echoLen = chars.length;
  });

  /* ---------------- Bụi bay nền ---------------- */
  (() => {
    const box = $('#motes');
    const cols = ['#B4533A', '#5B6B3F', '#D9A441', '#8F3E2A'];
    const n = innerWidth < 600 ? 14 : 24;
    const R = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      const star = Math.random() < 0.3;
      if (star) s.className = 'st';
      const size = star ? R(8, 14) : R(2, 5);
      const vars = {
        '--x': R(0, 100) + '%', '--y': R(0, 100) + '%', '--s': size + 'px',
        '--c': cols[(Math.random() * cols.length) | 0], '--o': (star ? R(0.25, 0.5) : R(0.15, 0.4)).toFixed(2),
        '--t': R(7, 15).toFixed(1) + 's', '--d': (-R(0, 15)).toFixed(1) + 's',
        '--dx': R(-40, 40).toFixed(0) + 'px', '--dy': R(-60, 20).toFixed(0) + 'px', '--rr': R(-90, 90).toFixed(0) + 'deg',
        '--k': (size * (star ? 1.6 : 4)).toFixed(0) + 'px'
      };
      for (const k in vars) s.style.setProperty(k, vars[k]);
      box.append(s);
    }
  })();

  /* ---------------- Parallax theo chuột / nghiêng máy + hộp quà 3D ---------------- */
  (() => {
    if (reduce) return;
    const root = document.documentElement;
    let tx = 0, ty = 0, cx = 0, cy = 0, on = false;
    const step = () => {
      cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
      root.style.setProperty('--px', cx.toFixed(3));
      root.style.setProperty('--py', cy.toFixed(3));
      if (state.scene === 'gift' && !gift.classList.contains('opening')) {
        gift.style.setProperty('--gry', (cx * 16).toFixed(2) + 'deg');
        gift.style.setProperty('--grx', (-cy * 12).toFixed(2) + 'deg');
      }
      if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002) requestAnimationFrame(step); else on = false;
    };
    const set = (x, y) => {
      tx = Math.max(-1, Math.min(1, x)); ty = Math.max(-1, Math.min(1, y));
      if (!on) { on = true; requestAnimationFrame(step); }
    };
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    }, { passive: true });
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null) return;
      set(e.gamma / 30, (e.beta - 45) / 30);
    }, { passive: true });
  })();

  /* ---------------- Màn mở đầu ---------------- */
  async function runIntro() {
    const intro = $('#intro');
    if (!intro) return;
    if (reduce) { intro.remove(); return; }
    const bar = $('#intro-bar'), num = $('#intro-num');
    const D = 1700, t0 = performance.now();
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    await new Promise((res) => {
      const tick = (now) => {
        const t = Math.min(1, (now - t0) / D);
        const e = 1 - Math.pow(1 - t, 3);
        bar.style.transform = 'scaleX(' + e.toFixed(3) + ')';
        num.textContent = Math.round(e * 100);
        if (t < 1) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    await Promise.race([fonts, wait(1500)]);
    await wait(250);
    intro.classList.add('done');
    await wait(450);
    setTimeout(() => intro.remove(), 900);
  }

  /* ---------------- Khởi động ---------------- */
  setProgress(0);
  if (store.get('music') === 'off') $('#music').setAttribute('aria-pressed', 'false');
  runIntro().then(() => raf()).then(() => enter(scenes.name));
  setTimeout(() => { if (!scenes.name.classList.contains('is-in')) enter(scenes.name); }, 6000);
})();
