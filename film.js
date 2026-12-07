/* Tirukkoyil · scroll film
   The shot is a composite, built the way a compositor would stack it:
   sanctum plate (back) → door jamb shadow → two door leaves in real 3D →
   doorframe plate with the opening cut out → light, rays, dust, grain. */
(() => {
  // Source plate geometry, in pixels of img/doors.jpg (filled in by build.sh → cfg.js-style constants)
  const PLATES = window.FILM_CFG;      // { land: {...}, port: {...} }: wide plate for desktop, tall plate for phones
  let C = PLATES.land;
  const SAN = { W: 2048, H: 1152 };

  const $ = id => document.getElementById(id);
  const pin = $('pin'), stage = $('stage'), frame = $('frame'), leaves = $('leaves'),
        leafL = $('leafL'), leafR = $('leafR'), jamb = $('jamb'), seam = $('seam'),
        spill = $('spill'), warm = $('warm'), rays = $('rays'), plate = $('sanctumPlate'),
        vignette = $('vignette'), scrim = $('scrim'), meter = $('meter'), nav = $('nav'), dust = $('dust');
  const shadeL = leafL.firstElementChild, shadeR = leafR.firstElementChild;
  const beats = [...document.querySelectorAll('.beat')].map(el => ({
    el, a: +el.dataset.in, b: +el.dataset.out, end: el.classList.contains('beat-end')
  }));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);
  const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const outExpo = t => t >= 1 ? 1 : 1 - Math.pow(2, -9 * t);

  let L = {};      // layout numbers, recomputed on resize
  let P = 0;       // film progress 0..1

  function layout() {
    const vw = pin.clientWidth || innerWidth, vh = pin.clientHeight || innerHeight;
    if (!vw || !vh) return;
    const want = (PLATES.port && vw / vh < .8) ? PLATES.port : PLATES.land;
    if (want !== C || !pin.style.getPropertyValue('--plate')) { C = want; pin.style.setProperty('--plate', `url(${C.src})`); }
    const dw = C.x1 - C.x0, dh = C.y1 - C.y0;
    let S = Math.max(vw / C.W, vh / C.H);           // cover the viewport…
    S = Math.min(S, (vw * 0.92) / dw, (vh * 0.8) / dh); // …but never crop the doors (phones)
    const sw = C.W * S, sh = C.H * S;
    const dcx = (C.x0 + C.x1) / 2 * S, dcy = (C.y0 + C.y1) / 2 * S;  // door centre in stage px
    const left = vw / 2 - dcx;                       // doors on the centre line
    const top = (vh - sh) / 2;
    Object.assign(stage.style, { width: sw + 'px', height: sh + 'px' });
    stage.classList.toggle('is-boxed', sh < vh - 2);
    const dx = C.x0 * S, dy = C.y0 * S, dW = dw * S, dH = dh * S;
    Object.assign(leaves.style, { left: dx + 'px', top: dy + 'px', width: dW + 'px', height: dH + 'px',
      perspective: (dH * 2.1) + 'px', perspectiveOrigin: '50% 46%' });
    Object.assign(jamb.style, { left: dx + 'px', top: dy + 'px', width: dW + 'px', height: dH + 'px' });
    const sm = (C.seam - C.x0) * S;                 // the seam is not always dead centre
    for (const [leaf, off, w] of [[leafL, 0, sm], [leafR, sm, dW - sm]]) {
      leaf.style.width = w + 'px';
      leaf.style.backgroundSize = sw + 'px ' + sh + 'px';
      leaf.style.backgroundPosition = (-(dx + off)) + 'px ' + (-dy) + 'px';
    }
    Object.assign(seam.style, { left: (dx + sm) + 'px', top: dy + 'px', height: dH + 'px' });
    Object.assign(spill.style, { left: (dx - dW * .45) + 'px', top: (dy + dH * .985) + 'px', width: (dW * 1.9) + 'px', height: Math.max(40, sh - dy - dH) * 1.1 + 'px' });
    const px = v => (v / C.W * 100).toFixed(3) + '%', py = v => (v / C.H * 100).toFixed(3) + '%';
    frame.style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${px(C.x0)} ${py(C.y0)},${px(C.x0)} ${py(C.y1)},${px(C.x1)} ${py(C.y1)},${px(C.x1)} ${py(C.y0)},${px(C.x0)} ${py(C.y0)})`;
    warm.style.setProperty('--dx', (dcx / sw * 100) + '%');
    warm.style.setProperty('--dy', (dcy / sh * 100) + '%');

    // sanctum plate: its resting size covers the viewport; it starts shrunk behind the doorway
    const cs = Math.max(vw / SAN.W, vh / SAN.H);
    const pw = SAN.W * cs, ph = SAN.H * cs;
    Object.assign(plate.style, { width: pw + 'px', height: ph + 'px', marginLeft: (-pw / 2) + 'px', marginTop: (-ph / 2) + 'px' });
    const s0 = Math.max((dW * 1.55) / pw, (dH * 1.12) / ph);
    const F = Math.max(vw / dW, vh / dH) * 1.22;     // frame scale at which the opening swallows the screen
    L = { vw, vh, S, sw, sh, left, top, dcx, dcy, dW, dH, s0, F,
          cx: left + dcx - vw / 2, cy: top + dcy - vh / 2 };
    rays.style.setProperty('--rx', (left + dcx) + 'px');
    rays.style.setProperty('--ry', (top + dcy - dH * .1) + 'px');
    sizeDust();
    render(P);
  }

  function render(p) {
    P = p;
    const seg = (a, b) => clamp((p - a) / (b - a));
    const approach = smooth(seg(0, .16));
    const crack = smooth(seg(.13, .23));
    const open = inOut(seg(.21, .58));
    const push = inOut(seg(.44, .84));
    const hold = seg(.82, 1);

    // doors: a small crack first, then the full inward swing; the right leaf trails by a breath
    const openR = inOut(seg(.225, .60));
    const aL = crack * 4.5 + open * 90, aR = crack * 3.2 + openR * 91.5;
    leafL.style.transform = `rotateY(${aL.toFixed(3)}deg)`;
    leafR.style.transform = `rotateY(${(-aR).toFixed(3)}deg)`;
    // as a leaf turns away from the hall lamps it falls into shadow; its inner edge catches the sanctum
    const sh = clamp(crack * .15 + open * .85);
    shadeL.style.opacity = shadeR.style.opacity = sh.toFixed(3);
    leafL.style.filter = leafR.style.filter = `brightness(${(1 - .42 * open).toFixed(3)})`;

    // camera: slow dolly to the threshold, then through it (exponential scale = constant forward speed)
    const fs = lerp(.93, 1, approach) * Math.pow(L.F, push);
    const fo = 1 - smooth(seg(.76, .86));
    const ox = L.left + L.dcx, oy = L.top + L.dcy;
    // scale the stage about the door centre, and bring that centre to the middle of the screen as we enter
    const tx = L.vw / 2 + (ox - L.vw / 2) * (1 - push) - L.dcx * fs;
    const ty = L.vh / 2 + (oy - L.vh / 2) * (1 - push) - L.dcy * fs;
    stage.style.transform = `translate3d(${tx.toFixed(2)}px,${ty.toFixed(2)}px,0) scale(${fs.toFixed(5)})`;
    stage.style.opacity = fo.toFixed(3);
    stage.style.visibility = fo <= 0 ? 'hidden' : 'visible';

    // sanctum plate sits deeper, so it grows more slowly than the frame: that difference is the parallax
    const ps = lerp(.93, 1, approach) * L.s0 * Math.pow(1 / L.s0, push) * (1 + .055 * smooth(hold));
    const pcx = (ox - L.vw / 2) * (1 - push), pcy = (oy - L.vh / 2 + L.dH * .02) * (1 - push) - L.vh * .035 * smooth(hold);
    plate.style.transform = `translate3d(${pcx.toFixed(2)}px,${pcy.toFixed(2)}px,0) scale(${ps.toFixed(5)})`;
    // eyes adjust: the room is over-bright through the first gap, then settles
    const expo = lerp(1.5, 1, outExpo(seg(.2, .62)));
    plate.style.filter = `brightness(${expo.toFixed(3)}) saturate(${lerp(.8, 1.06, open).toFixed(3)})`;
    plate.style.visibility = (crack > 0) ? 'visible' : 'hidden';

    // light
    seam.style.opacity = (crack * (1 - seg(.26, .36))).toFixed(3);
    seam.style.transform = `scaleX(${(1 + crack * 2 + open * 30).toFixed(2)})`;
    spill.style.opacity = (clamp(crack * .35 + open * .9) * (1 - push)).toFixed(3);
    warm.style.opacity = (clamp(crack * .2 + open * .5)).toFixed(3);
    rays.style.opacity = (clamp(crack * .55 + open * .45) * (1 - smooth(seg(.46, .64))) * .38).toFixed(3);
    rays.style.transform = `scale(${(1 + push * 1.4).toFixed(3)})`;
    rays.style.transformOrigin = `${ox}px ${oy}px`;
    scrim.style.opacity = smooth(seg(.84, .92)).toFixed(3);
    vignette.style.opacity = lerp(1, .62, smooth(hold)).toFixed(3);
    dustAlpha = clamp(crack * .4 + open * .8) * (1 - .45 * hold);

    for (const b of beats) {
      const fin = smooth(clamp((p - b.a) / .035)), fout = 1 - smooth(clamp((p - (b.b - .035)) / .035));
      const o = Math.min(fin, fout);
      b.el.style.opacity = o.toFixed(3);
      const y = (1 - fin) * 22 - (1 - fout) * 14;
      b.el.style.transform = b.end ? `translate(-50%,${y.toFixed(1)}px)` : `translateY(${y.toFixed(1)}px)`;
      b.el.style.visibility = o < .01 ? 'hidden' : 'visible';
    }
    meter.style.transform = `scaleY(${p.toFixed(4)})`;
  }

  /* dust in the light: motes drifting in the beam, brighter near the doorway */
  const ctx = dust.getContext('2d');
  let motes = [], dustAlpha = 0, dpr = 1, filmVisible = false, raf = 0, last = 0;
  function sizeDust() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    dust.width = Math.round(L.vw * dpr); dust.height = Math.round(L.vh * dpr);
    const n = Math.round(clamp(L.vw * L.vh / 9000, 60, 190));
    motes = Array.from({ length: n }, () => newMote(true));
  }
  function newMote(anywhere) {
    const z = Math.random();
    return { x: Math.random(), y: anywhere ? Math.random() : 1.05, z,
      r: .5 + z * 1.9, vx: (Math.random() - .5) * .006, vy: -(.004 + Math.random() * .012) * (.4 + z),
      ph: Math.random() * 6.28, tw: .6 + Math.random() * 1.6 };
  }
  function tick(t) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(.05, (t - last) / 1000 || .016); last = t;
    ctx.clearRect(0, 0, dust.width, dust.height);
    if (dustAlpha < .01 || !L.vw) return;
    const cx = (L.left + L.dcx) / L.vw, cy = (L.top + L.dcy) / L.vh;
    for (const m of motes) {
      m.x += (m.vx + Math.sin(t / 1900 + m.ph) * .004) * dt * 3; m.y += m.vy * dt * 3;
      if (m.y < -.05 || m.x < -.05 || m.x > 1.05) Object.assign(m, newMote(false));
      const d = Math.hypot((m.x - cx) * 1.25, (m.y - cy) * .9);
      const fall = clamp(1 - d / .62);                       // only lit inside the cone of lamp light
      const a = dustAlpha * fall * fall * (.35 + .65 * (.5 + .5 * Math.sin(t / 700 * m.tw + m.ph))) * (.35 + .65 * m.z);
      if (a < .012) continue;
      const x = m.x * dust.width, y = m.y * dust.height, r = m.r * dpr;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
      g.addColorStop(0, `rgba(255,222,168,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, 6.283); ctx.fill();
    }
  }

  /* film grain: one small noise tile, jittered by CSS */
  (function grain() {
    const c = document.createElement('canvas'); c.width = c.height = 160;
    const g = c.getContext('2d'), d = g.createImageData(160, 160);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    $('grain').style.backgroundImage = `url(${c.toDataURL()})`;
  })();

  function start() {
    layout();
    let rz = 0, lw = 0, lh = 0;
    new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => {
      if (pin.clientWidth === lw && pin.clientHeight === lh) return;
      lw = pin.clientWidth; lh = pin.clientHeight; layout();
    }); }).observe(pin);
    if (reduce || !window.gsap) {            // no scroll film: show the open sanctum
      document.querySelector('.film').style.height = '100svh'; render(1);
      beats.forEach(b => { if (!b.end) b.el.style.display = 'none'; });
      return;
    }
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    const state = { p: 0 };
    gsap.to(state, { p: 1, ease: 'none', onUpdate: () => render(state.p),
      scrollTrigger: { trigger: '#film', start: 'top top', end: () => '+=' + Math.round(innerHeight * (innerWidth < 700 ? 4.6 : 6.5)),
        pin: '#pin', scrub: .9, anticipatePin: 1, invalidateOnRefresh: true,
        onToggle: s => nav.classList.toggle('is-hidden', s.isActive) } });
    gsap.to('#heroImg', { yPercent: 9, scale: 1.08, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    new IntersectionObserver(([e]) => {
      filmVisible = e.isIntersecting;
      if (filmVisible && !raf) raf = requestAnimationFrame(tick);
      if (!filmVisible && raf) { cancelAnimationFrame(raf); raf = 0; }
    }).observe(pin);
  }
  // hold the film until both plates are decoded, so the doors never open on an empty room
  const need = [(PLATES.port && innerWidth / innerHeight < .8 ? PLATES.port : PLATES.land).src, 'img/sanctum.jpg'].map(src => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = src; }));
  Promise.all(need).then(start);
  window.__film = { render, layout, get L() { return L; } };
})();
