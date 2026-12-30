/* ─── story.js ─── scroll story homepage: scrolling and dog names ─── */
/* The page scrolls normally. Each .scene in pages/home.html is taller than the screen and holds a pinned
   .stage: as you scroll through it, its progress p goes 0 → 1 and the function made by scene[name](el)
   paints it. p follows `y`, which glides after the real scroll position, so wheel steps don't show.
   Sizes and scroll lengths are in styles/story.css.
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

  const GLIDE = 95;     // ms for y to cover about two thirds of the way to the real scroll position

  // the stage's size, and the width of the 16:10 frame the desktop layout is drawn in (100 × --x in story.css)
  let vw = innerWidth, vh = innerHeight, frameW = vw;
  const small = () => innerWidth <= 760;

  const scene = {
    opening(el) {
      const w = $('.w', el), g = $('.g', el), lead = $('.lead', el), dog = $('.wag img', el), intro = $('.intro', el);
      return p => {
        const out = part(p, .04, .6), side = part(p, .1, .7), text = part(p, .36, .64), fade = part(p, .02, .26);
        move(w, -out * vw * .8, 0);
        move(g, out * vw * .8, 0);
        move(lead, 0, -fade * 60); lead.style.opacity = 1 - fade;
        move(dog, small() ? 0 : side * frameW * .22, 0, 1 + side * (small() ? .75 : .12));
        intro.style.opacity = text;
        intro.style.transform = `translateY(calc(-50% + ${(1 - text) * 50}px))`;
      };
    },
    vet(el) {
      const img = $('img', el), h2 = $('h2', el);
      return p => {
        const open = 1 - part(p, 0, .55);
        img.style.clipPath = `inset(${open * 20}% ${open * 44}% ${open * 6}% ${open * 5}% round ${open * 28}px)`;
        h2.style.transform = `translateY(${(1 - part(p, .55, .8)) * 101}%)`;
      };
    },
    count(el) {
      const lines = $$('li', el).map(li => $$('span', li)), pup = $('img', el);
      return p => {
        const at = steps(p * 4, .5);
        lines.forEach((spans, i) => {
          const y = `translateY(${clamp(i - at, -1.1, 1.1) * 110}%)`;
          spans.forEach(s => { s.style.transform = y; });
        });
        pup.style.transform = `translateY(${100 - 12 * p - 80 * part(p, .1, .95)}%)`;
      };
    },
    walk(el) {
      const [track, town, coral, plum, sun, win, dusk, h2, light, kaddu, tigger, boop] =
        ['.track', '.town', '.coral', '.plum', '.sun', '.win', '.road i', 'h2', '.s-boop .lamp i', '.s-kaddu img', '.s-tigger img', '.s-boop img'].map(s => $(s, el));
      let townStep = 0;
      const draw = p => {
        // f counts stops, 0 to 4; `at` is the same but rests at each dog, so there is time to read
        const f = p * 4, at = steps(f, .45), night = part(p, .55, .72);
        move(track, -at * vw, 0);
        move(town, -at * townStep, 0);
        coral.style.opacity = part(p, .22, .46);
        plum.style.opacity = night;
        win.style.opacity = part(p, .64, .82);
        dusk.style.opacity = night * .55;
        h2.style.color = night > .5 ? '#F3EDF0' : '';
        move(sun, -part(p, 0, .7) * frameW * .1, part(p, 0, .66) * vh * .9);
        light.style.opacity = part(p, .9, .97);
        // Kaddu bolts ahead, Tigger bounces, Boop slides into the light
        move(kaddu, part(at, 2.02, 2.7) * -vw * .5, 0);
        move(tigger, 0, -Math.abs(Math.sin((f - 2.6) * Math.PI * 3)) * vh * .09 * part(f, 2.5, 2.8) * (1 - part(f, 3.3, 3.6)));
        move(boop, (1 - part(p, .84, .95)) * vw * .35, 0);
      };
      // the skyline drifts slower than the road, and never so far that its end shows
      draw.measure = () => { townStep = Math.min(vw * .16, (town.offsetWidth - vw) / 4); };
      return draw;
    },
    names(el) {
      let all = [], lit = null;   // null: colours unknown, so set every one
      const draw = p => {
        const n = Math.round(part(p, .04, .86) * all.length);
        if (n === lit) return;
        // the last three lit are still warming up, so only names from there on can have changed
        const from = lit === null ? 0 : Math.max(0, Math.min(n, lit) - 3), to = lit === null ? all.length : Math.max(n, lit);
        for (let i = from; i < to; i++) {
          all[i].className = i < n ? (i >= n - 3 && n < all.length ? 'new' : 'on') : '';
        }
        lit = n;
      };
      draw.measure = () => { const now = $$('a', el); if (now[0] !== all[0]) { all = now; lit = null; } };
      return draw;
    }
  };

  // Things in the ordinary parts of the page that come in as they reach the screen. from and to are
  // how far down the screen their top edge is at the start and the end (1 = the bottom edge)
  const arrivals = el => [
    ...$$('.work li', el).map(li => ({ el: li, from: .98, to: () => .68, paint: t => { li.style.clipPath = `inset(0 ${(1 - t) * 100}% 0 0)`; } })),
    ...$$('.tile-photo img', el).map((img, i) => ({ el: img, box: img.parentElement, from: .95 - i * .06, to: () => .4 - i * .06, paint: t => { img.style.transform = `translateY(${(1 - t) * 70}%)`; } })),
    ...$$('.pack-head, .dinner div > *', el).map(e => ({ el: e, from: 1, to: () => .78, paint: t => { e.style.transform = `translateY(${(1 - t) * 56}px)`; e.style.opacity = t; } })),
    ...$$('.dinner > img', el).map(img => ({ el: img, from: 1, to: h => 1 - .32 * (1 + h / vh), paint: t => { img.style.clipPath = `inset(${(1 - t) * 45}% 0 0)`; } }))
  ];

  let story = null, scenes = [], items = [], frame = 0, watcher = null;
  let y = 0, last = 0;   // the glided scroll position, and the last frame's time
  const live = () => story.classList.contains('live');

  // The only place that reads the layout. It runs when something changes size, never while scrolling
  const measure = () => {
    const stage = $('.opening .stage', story), w = stage.offsetWidth, h = stage.offsetHeight;
    const resized = w !== vw || h !== vh, here = resized && scenes.find(s => s.run > 0 && y > s.top && y < s.top + s.run);
    const p = here && (y - here.top) / here.run;
    let moved = resized;
    vw = w; vh = h; frameW = Math.min(vw, vh * 1.6);
    scenes.forEach(s => {
      const top = s.el.offsetTop, run = s.el.offsetHeight - vh;
      // a change further down the page must not disturb what is on screen
      if ((top !== s.top || run !== s.run) && top < y + vh) moved = true;
      s.top = top; s.run = run; s.drawn = null;
      s.draw.measure?.();
    });
    const end = document.documentElement.scrollHeight - innerHeight;
    items.forEach(it => {
      const box = it.box || it.el;
      it.top = box.offsetTop;
      // whatever the screen height, everything is in place by the end of the page
      it.end = Math.min(it.from - .01, Math.max(it.to(box.offsetHeight), (it.top - end) / vh + .02));
      it.drawn = null;
    });
    if (here) scrollTo({ top: here.top + p * here.run, behavior: 'instant' });   // stay with the same dog
    if (moved) y = scrollY;
  };

  const paint = () => {
    const at = scrollY;   // read before anything is written
    scenes.forEach(s => {
      if (s.run <= 0) return;   // the names are hidden until they have loaded
      if (!s.ready && y > s.top - vh * 1.5 && y < s.top + s.run + vh * 1.5) {   // photos ready before they are needed
        s.ready = true;
        $$('img', s.el).forEach(i => { i.loading = 'eager'; });
      }
      const p = clamp((y - s.top) / s.run);
      if (p !== s.drawn) { s.draw(p); s.drawn = p; }
    });
    items.forEach(it => {
      const t = part((it.top - at) / vh, it.from, it.end);
      if (t !== it.drawn) { it.paint(t); it.drawn = t; }
    });
  };

  const tick = now => {
    frame = 0;
    if (!story || !live()) return;
    // by the clock, not by the frame, so it feels the same on a 60 Hz and a 120 Hz screen
    const dt = last ? Math.min(now - last, 50) : 1000 / 60, away = scrollY - y;
    if (Math.abs(away) < .5 || Math.abs(away) > vh * 2) y = scrollY;   // there, or a jump: lands at once
    else y += away * (1 - Math.exp(-dt / GLIDE));
    last = y === scrollY ? 0 : now;
    paint();
    if (last) ask();
  };
  const ask = () => { frame ||= requestAnimationFrame(tick); };
  const refresh = () => {
    if (!story || !live()) return;
    measure();
    paint();
    ask();
  };

  // Reduce Motion gets the still page: no pinning, and no leftover positions
  const setMotion = () => {
    if (!story) return;
    story.classList.toggle('live', !calm.matches);
    if (calm.matches) {
      $$('.scene .stage *', story).forEach(el => { if (!el.closest('svg') || el.matches('.win')) el.removeAttribute('style'); });
      items.forEach(({ el }) => { el.style.clipPath = el.style.transform = el.style.opacity = ''; });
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
      const i = $$('.stop', el).indexOf(e.target.closest('.stop')), { top, run } = scenes.find(s => s.name === 'walk');
      if (i >= 0) scrollTo({ top: top + run * i / 4, behavior: 'instant' });
    });
    fillNames(el);
  };

  const stopStory = () => {
    if (!story) return;
    removeEventListener('scroll', ask);
    watcher.disconnect();
    cancelAnimationFrame(frame); frame = last = 0;
    story = null;
  };
  const startStory = () => {
    stopStory();
    story = $('#page-home .story');
    if (!story) return;
    scenes = $$('[data-scene]', story).map(el => ({ el, name: el.dataset.scene, draw: scene[el.dataset.scene](el) }));
    items = arrivals(story);
    y = scrollY;
    setUp(story);
    setMotion();
    addEventListener('scroll', ask, { passive: true });
    watcher = new ResizeObserver(refresh);   // window size, fonts and the names arriving
    watcher.observe(story);
  };
  return { startStory, stopStory };
})();
