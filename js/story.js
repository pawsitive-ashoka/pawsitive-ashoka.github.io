/* ─── story.js ─── scroll story homepage: scrolling, menu bar, dog names ─── */
/* Each .scene in pages/home.html is taller than the screen and holds a pinned .stage.
   As you scroll through a scene, its progress p goes 0 → 1 and draw[name](el, p) paints it.
   app.js calls startStory() when the homepage is shown and stopStory() when it is left. */
const { startStory, stopStory } = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  // progress of p through the window a..b, eased at both ends
  const part = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
  // moves between whole steps but rests on each one; `rest` is the share of a step spent still
  const steps = (f, rest) => { const i = Math.floor(f); return i + part(f - i, rest / 2, 1 - rest / 2); };
  const move = (el, x, y, s = 1) => { el.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})`; };

  let vw = innerWidth, vh = innerHeight;
  const small = () => innerWidth <= 760;

  const draw = {
    opening(el, p) {
      const out = part(p, .04, .6), side = part(p, .1, .7), text = part(p, .36, .64);
      move($('.w', el), -out * vw * .8, 0);
      move($('.g', el), out * vw * .8, 0);
      const lead = $('.lead', el), fade = part(p, .02, .26);
      move(lead, 0, -fade * 60); lead.style.opacity = 1 - fade;
      move($('.wag img', el), small() ? 0 : side * vw * .22, 0, 1 + side * (small() ? .75 : .12));
      const intro = $('.intro', el);
      intro.style.opacity = text;
      intro.style.transform = `translateY(calc(-50% + ${(1 - text) * 50}px))`;
    },
    vet(el, p) {
      const open = 1 - part(p, 0, .55);
      $('img', el).style.clipPath = `inset(${open * 20}% ${open * 44}% ${open * 6}% ${open * 5}% round ${open * 28}px)`;
      $('h2', el).style.transform = `translateY(${(1 - part(p, .55, .8)) * 101}%)`;
    },
    count(el, p) {
      const at = steps(p * 4, .5);
      $$('li', el).forEach((li, i) => $$('span', li).forEach(s => { s.style.transform = `translateY(${clamp(i - at, -1.1, 1.1) * 110}%)`; }));
      $('img', el).style.transform = `translateY(${100 - 12 * p - 80 * part(p, .1, .95)}%)`;
    },
    walk(el, p) {
      if (!el._ready) { el._ready = true; $$('img', el).forEach(i => { i.loading = 'eager'; }); }  // don't wait for each dog to slide in
      const f = p * 4, at = steps(f, .45), night = part(p, .55, .72);
      move($('.track', el), -at * vw, 0);
      move($('.town', el), -at * vw * .16, 0);
      $('.coral', el).style.opacity = part(p, .22, .46);
      $('.plum', el).style.opacity = night;
      $('.win', el).style.opacity = part(p, .64, .82);
      $('.road i', el).style.opacity = night * .55;
      $('h2', el).style.color = night > .5 ? '#F3EDF0' : '';
      move($('.sun', el), -part(p, 0, .7) * vw * .1, part(p, 0, .66) * vh * .9);
      $('.s-boop .lamp i', el).style.opacity = part(p, .9, .97);
      // Kaddu bolts ahead, Tigger bounces, Boop slides into the light
      move($('.s-kaddu img', el), part(at, 2.02, 2.7) * -vw * .5, 0);
      move($('.s-tigger img', el), 0, -Math.abs(Math.sin((f - 2.6) * Math.PI * 3)) * vh * .09 * part(f, 2.5, 2.8) * (1 - part(f, 3.3, 3.6)));
      move($('.s-boop img', el), (1 - part(p, .84, .95)) * vw * .35, 0);
    },
    names(el, p) {
      const all = el._names ??= $$('a', el), n = Math.round(part(p, .04, .86) * all.length);
      if (n === el._n) return;
      el._n = n;
      all.forEach((s, i) => { s.className = i < n ? (i >= n - 3 && n < all.length ? 'new' : 'on') : ''; });
    }
  };

  let story = null, scenes = [], rows = [], tiles = [], boxes = [], frame = 0, lastY = 0, watcher = null;
  const live = () => story.classList.contains('live');

  const measure = () => {
    vw = $('.stop', story).offsetWidth; vh = $('.opening .stage', story).offsetHeight;
    boxes = scenes.map(({ el }) => ({ top: el.offsetTop, run: el.offsetHeight - vh }));
  };

  // clear over the opening, then out of the way until you scroll back up
  const menu = () => {
    const nav = $('body > nav'), past = scrollY > $('.opening', story).offsetHeight - innerHeight * (live() ? 1 : .2);
    nav.classList.toggle('solid', past);
    if (!past || scrollY < lastY - 4) nav.classList.remove('away');
    else if (scrollY > lastY + 4) nav.classList.add('away');
    if (Math.abs(scrollY - lastY) > 4) lastY = scrollY;
  };

  const tick = () => {
    frame = 0;
    if (!story) return;
    menu();
    if (!live()) return;
    let busy = false;
    scenes.forEach((s, i) => {
      if (boxes[i].run <= 0) return;
      const { top, run } = boxes[i], goal = clamp((scrollY - top) / run);
      if (s.p === null || Math.abs(goal - s.p) * run > vh * 2) s.p = goal;   // a jump lands at once
      else s.p += (goal - s.p) * .16;                                          // a scroll glides
      if (Math.abs(goal - s.p) * run < .5) s.p = goal; else busy = true;
      const near = scrollY > top - vh * 1.2 && scrollY < top + run + vh * 1.2;
      if (near && s.drawn !== s.p) { draw[s.name](s.el, s.p); s.drawn = s.p; }
    });
    rows.forEach(li => {
      const t = part(li.getBoundingClientRect().top / vh, .98, .68);
      li.style.clipPath = `inset(0 ${(1 - t) * 100}% 0 0)`;
    });
    tiles.forEach((img, i) => {
      const t = part(img.parentElement.getBoundingClientRect().top / vh, .95 - i * .06, .4 - i * .06);
      img.style.transform = `translateY(${(1 - t) * 70}%)`;
    });
    if (busy) ask();
  };
  const ask = () => { frame ||= requestAnimationFrame(tick); };
  const refresh = () => {
    if (live()) { measure(); scenes.forEach(s => { s.p = null; s.drawn = undefined; }); }
    ask();
  };

  // Reduce Motion gets the still page: no pinning, and no leftover positions
  const setMotion = () => {
    if (!story) return;
    story.classList.toggle('live', !calm.matches);
    if (calm.matches) {
      $$('.scene .stage *', story).forEach(el => { if (!el.closest('svg') || el.matches('.win')) el.removeAttribute('style'); });
      rows.forEach(el => { el.style.clipPath = ''; });
      tiles.forEach(el => { el.style.transform = ''; });
    }
    refresh();
  };
  calm.addEventListener('change', setMotion);

  const UNITS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
  const TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const inWords = n => {
    if (n > 99) return String(n);
    const w = n < 20 ? UNITS[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + UNITS[n % 10] : '');
    return w[0].toUpperCase() + w.slice(1);
  };

  // every dog's name, and how many there are, from the same manifest the dogs page uses
  const fillNames = async el => {
    try {
      const res = await fetch('public/dogs/manifest.json');
      const { names } = await res.json();
      if (!names?.length) return;
      $('.names p', el).replaceChildren(...names.flatMap((name, i) => {
        const a = document.createElement('a');
        a.href = '#dogs'; a.dataset.dog = name; a.tabIndex = -1;   // "See everyone" is the keyboard route
        a.textContent = name + (i < names.length - 1 ? ',' : '.');
        return [a, ' '];
      }));
      $('.pack-count', el).textContent = inWords(names.length);
      $('.names', el).hidden = false;
    } catch { /* the page still reads fine without the names scene */ }
  };

  const setUp = el => {
    if (el._setUp) return;
    el._setUp = true;
    $$('[data-born]', el).forEach(s => {
      s.textContent = ', ' + calcAge(s.dataset.born).replace('~', '').replace(/yr(s?)$/, 'year$1');
    });
    el.addEventListener('click', e => {
      const dog = e.target.closest('a, img')?.closest('[data-dog]');
      if (!dog) return;
      e.preventDefault();
      showDog(dog.dataset.dog);
    });
    // tabbing to a dog further along the road walks there
    $('.walk', el).addEventListener('focusin', e => {
      if (!live() || !e.target.matches(':focus-visible')) return;
      const i = $$('.stop', el).indexOf(e.target.closest('.stop')), walk = $('.walk', el);
      if (i >= 0) scrollTo({ top: walk.offsetTop + (walk.offsetHeight - vh) * i / 4, behavior: 'instant' });
    });
    fillNames(el);
  };

  const stopStory = () => {
    if (!story) return;
    removeEventListener('scroll', ask);
    watcher.disconnect();
    cancelAnimationFrame(frame); frame = 0;
    $('body > nav').classList.remove('solid', 'away');
    story = null;
  };
  const startStory = () => {
    stopStory();
    story = $('#page-home .story');
    if (!story) return;
    scenes = $$('[data-scene]', story).map(el => ({ el, name: el.dataset.scene, p: null }));
    rows = $$('.work li', story); tiles = $$('.tile-photo img', story);
    lastY = scrollY;
    setUp(story);
    setMotion();
    addEventListener('scroll', ask, { passive: true });
    watcher = new ResizeObserver(refresh);   // window size, fonts and the names arriving
    watcher.observe(story);
  };
  return { startStory, stopStory };
})();
