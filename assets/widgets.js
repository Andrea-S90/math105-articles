/* Math105 interactive article widgets.
 * Plain JS, no build step. KaTeX (with auto-render) is optional: without it,
 * formulas fall back to raw TeX text.
 *
 * Widgets are declared in HTML with data-widget="<name>" and built on load.
 * Reusable across sessions: explorer, epsgame, squeeze, quiz, classify,
 * stepper, predict, vote, newton, zeno (scrollytelling); for functions:
 * fplot, approach, epsdelta, unitcircle, growth, squeeze (data-mode="fun"),
 * contcheck, bisect, evt (continuity, IVT and EVT); for derivatives:
 * secant, slopetrace, zoomlin, numdiff; timer (countdown for activities);
 * for differentiation rules: prodrect, chainlines, expbase, sinnudge,
 * derivcheck, autodiff (expression parser + dual-number differentiation);
 * Session 6: implicit (implicit curves and tangents), invslope (inverse
 * functions mirrored in y = x), dtower (higher derivatives), implot.
 * Session 7: graph (static labelled graph), mvt (secant vs tangent),
 * boxopt (open-box volume, explore first).
 * Session 8: linked (f, f′, f″ on one x-axis, sign bands).
 *
 * Step-by-step reveal (projector mode only): elements with class="step"
 * inside a slide stay hidden until the next n / → / PageDown, in document
 * order, like \pause in Beamer. p / ← hides them again in reverse order;
 * Shift+→ jumps to the next slide, skipping the steps; a reveals them all.
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------- helpers
  const SVGNS = 'http://www.w3.org/2000/svg';

  function s(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v);
      }
    }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  }

  function typeset(root) {
    if (window.renderMathInElement) {
      window.renderMathInElement(root, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '$', right: '$', display: false },
        ],
        throwOnError: false,
      });
    }
  }

  function tex(target, src, display = false) {
    if (window.katex) {
      window.katex.render(src, target, { throwOnError: false, displayMode: display });
    } else {
      target.textContent = src;
    }
  }

  const store = {
    get(k) {
      try { return localStorage.getItem('m105:' + k); } catch { return null; }
    },
    set(k, v) {
      try { localStorage.setItem('m105:' + k, v); } catch { /* storage unavailable */ }
    },
  };

  function fmt(v) {
    if (!isFinite(v)) return String(v);
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e6 || a < 1e-4)) return v.toExponential(3);
    return String(+v.toPrecision(6));
  }

  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const sub = (n) => String(n).replace(/\d/g, (d) => SUB[d]);

  function readJSON(root) {
    const node = root.querySelector('script[type="application/json"]');
    if (!node) return null;
    try { return JSON.parse(node.textContent); } catch (e) {
      console.error('Bad widget JSON', e, root);
      return null;
    }
  }

  // -------------------------------------------------------------- sequences
  const newtonCache = [2];
  function newton(n) {
    while (newtonCache.length < n) {
      const a = newtonCache[newtonCache.length - 1];
      newtonCache.push((a + 2 / a) / 2);
    }
    return newtonCache[n - 1];
  }

  const SEQ = {
    inv:    { label: '1/n',                  tex: 'a_n = \\dfrac{1}{n}',                     f: (n) => 1 / n,                       L: 0 },
    alt:    { label: '(−1)ⁿ',                tex: 'a_n = (-1)^n',                             f: (n) => (n % 2 ? -1 : 1),            L: null },
    frac:   { label: 'n/(n+1)',              tex: 'a_n = \\dfrac{n}{n+1}',                    f: (n) => n / (n + 1),                 L: 1 },
    altinv: { label: '(−1)ⁿ/n',              tex: 'a_n = \\dfrac{(-1)^n}{n}',                 f: (n) => (n % 2 ? -1 : 1) / n,        L: 0 },
    e:      { label: '(1 + 1/n)ⁿ',           tex: 'a_n = \\left(1+\\dfrac{1}{n}\\right)^n',   f: (n) => Math.pow(1 + 1 / n, n),      L: Math.E },
    newton: { label: 'Newton for √2',        tex: 'a_1 = 2,\\quad a_{n+1} = \\tfrac12\\left(a_n + \\tfrac{2}{a_n}\\right)', f: newton, L: Math.SQRT2 },
    sin:    { label: 'sin n',                tex: 'a_n = \\sin n',                            f: (n) => Math.sin(n),                 L: null },
    sq:     { label: 'n²',                   tex: 'a_n = n^2',                                f: (n) => n * n,                       L: null },
    slow:   { label: '1 + sin(n)/√n',        tex: 'a_n = 1 + \\dfrac{\\sin n}{\\sqrt n}',     f: (n) => 1 + Math.sin(n) / Math.sqrt(n), L: 1 },
    nines:  { label: '0.99…9 (n nines)',     tex: 'a_n = 0.\\underbrace{9\\cdots 9}_{n} = 1 - 10^{-n}', f: (n) => 1 - Math.pow(10, -n), L: 1 },
    sinn:   { label: 'sin(n)/n',             tex: 'a_n = \\dfrac{\\sin n}{n}',                f: (n) => Math.sin(n) / n,             L: 0 },
  };

  const values = (seq, n) => Array.from({ length: n }, (_, i) => seq.f(i + 1));

  // ------------------------------------------------------------------- plot
  function niceStep(span, count) {
    const raw = span / count;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const r = raw / mag;
    return mag * (r >= 7.5 ? 10 : r >= 3.5 ? 5 : r >= 1.5 ? 2 : 1);
  }

  function ticks(lo, hi, count) {
    const step = niceStep(hi - lo, count);
    const out = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi + step * 1e-9; t += step) {
      out.push(Math.abs(t) < step * 1e-9 ? 0 : +t.toPrecision(12));
    }
    return out;
  }

  let clipCounter = 0;

  /** Dot plot of sequences: x = index n, y = value. */
  function makePlot(parent, W = 640, H = 300) {
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img' }, parent);
    const M = { l: 54, r: 14, t: 12, b: 34 };
    const id = 'm105clip' + ++clipCounter;

    function draw(o) {
      svg.replaceChildren();
      const { n, yMin, yMax } = o;
      const pw = W - M.l - M.r;
      const ph = H - M.t - M.b;
      const sx = (i) => M.l + ((i - 0.5) / n) * pw;
      const sy = (y) => M.t + ((yMax - y) / (yMax - yMin)) * ph;

      const defs = s('defs', null, svg);
      s('rect', { x: M.l, y: M.t, width: pw, height: ph }, s('clipPath', { id }, defs));

      const grid = s('g', { class: 'grid' }, svg);
      for (const t of ticks(yMin, yMax, 5)) {
        s('line', { x1: M.l, x2: W - M.r, y1: sy(t), y2: sy(t) }, grid);
        s('text', { x: M.l - 8, y: sy(t) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = fmt(t);
      }
      for (const t of ticks(1, Math.max(n, 2), 6)) {
        if (!Number.isInteger(t) || t < 1 || t > n) continue;
        s('text', { x: sx(t), y: H - M.b + 18, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = t;
      }
      s('text', { x: W - M.r, y: H - 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = 'n →';
      if (yMin < 0 && yMax > 0) s('line', { x1: M.l, x2: W - M.r, y1: sy(0), y2: sy(0), class: 'axis' }, svg);

      const area = s('g', { 'clip-path': `url(#${id})` }, svg);

      if (o.band) {
        const { L, eps } = o.band;
        const top = sy(Math.min(yMax, L + eps));
        const bot = sy(Math.max(yMin, L - eps));
        if (bot > top) s('rect', { x: M.l, y: top, width: pw, height: bot - top, class: 'band' }, area);
        s('line', { x1: M.l, x2: W - M.r, y1: sy(L), y2: sy(L), class: 'band-line' }, area);
      }

      for (const hl of o.hlines || []) {
        s('line', { x1: M.l, x2: W - M.r, y1: sy(hl.y), y2: sy(hl.y), class: 'hline' }, area);
        if (hl.label) {
          s('text', { x: W - M.r - 4, y: sy(hl.y) - 5, 'text-anchor': 'end', class: 'hlabel' }, area).textContent = hl.label;
        }
      }

      const r = n <= 30 ? 4.2 : n <= 80 ? 3 : 2.1;
      for (const ser of o.series) {
        if (ser.line) {
          const pts = ser.vals.map((v, i) => `${sx(i + 1)},${sy(v)}`).join(' ');
          s('polyline', { points: pts, class: 'guide-line' }, area);
          continue;
        }
        ser.vals.forEach((v, i) => {
          const out = o.isOut ? o.isOut(i + 1, v) : false;
          const c = s('circle', {
            cx: sx(i + 1), cy: sy(v), r,
            class: 'pt' + (ser.cls ? ' ' + ser.cls : '') + (out ? ' out' : ''),
          }, area);
          s('title', null, c).textContent = `a${sub(i + 1)} = ${fmt(v)}`;
        });
      }
    }
    return { svg, draw };
  }

  function range(vals, extra = []) {
    let lo = Math.min(...vals, ...extra);
    let hi = Math.max(...vals, ...extra);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.08;
    return [lo - pad, hi + pad];
  }

  function seqSelect(keys, onChange) {
    const sel = h('select', { 'aria-label': 'Choose a sequence' },
      ...keys.map((k) => h('option', { value: k, text: SEQ[k].label })));
    sel.addEventListener('change', onChange);
    return sel;
  }

  function slider(label, attrs, onInput) {
    const input = h('input', Object.assign({ type: 'range' }, attrs));
    const out = h('output');
    input.addEventListener('input', onInput);
    return { input, out, wrap: h('label', null, label, input, out) };
  }

  // ------------------------------------------------------- sequence explorer
  function explorer(root) {
    const keys = (root.dataset.seqs || 'inv,alt,frac').split(',');
    const withBounds = root.dataset.bounds === 'true';
    const title = root.dataset.title || 'Sequence explorer';

    const sel = seqSelect(keys, () => { resetBounds(); update(); });
    const nS = slider('terms n', { min: 5, max: 200, value: root.dataset.n || 20 }, update);
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const terms = h('div', { class: 'terms' });
    const readout = h('div', { class: 'readout' });

    let mS, MS;
    const controls = h('div', { class: 'controls' }, sel, nS.wrap);
    if (withBounds) {
      mS = slider('lower m', { min: 0, max: 1, step: 0.001 }, update);
      MS = slider('upper M', { min: 0, max: 1, step: 0.001 }, update);
      controls.append(mS.wrap, MS.wrap);
    }

    root.append(h('div', { class: 'w-title', text: title }), controls, formula, plotBox, terms);
    if (withBounds) root.append(readout);
    const plot = makePlot(plotBox);

    function resetBounds() {
      if (!withBounds) return;
      const seq = SEQ[sel.value];
      const v = values(seq, 200);
      const [lo, hi] = range(v);
      const step = (hi - lo) / 1000;
      for (const sl of [mS, MS]) {
        sl.input.min = lo; sl.input.max = hi; sl.input.step = step;
      }
      const first = values(seq, +nS.input.value);
      // start just outside the plotted terms (slider steps round values)
      mS.input.value = Math.min(...first) - 2 * step;
      MS.input.value = Math.max(...first) + 2 * step;
    }

    function update() {
      const seq = SEQ[sel.value];
      const n = +nS.input.value;
      nS.out.textContent = n;
      tex(formula, seq.tex);
      const v = values(seq, n);
      let extra = [];
      let isOut = null;
      const hlines = [];
      if (withBounds) {
        const m = +mS.input.value;
        const M = +MS.input.value;
        mS.out.textContent = fmt(m);
        MS.out.textContent = fmt(M);
        extra = [m, M];
        hlines.push({ y: M, label: 'M' }, { y: m, label: 'm' });
        isOut = (i, x) => x > M || x < m;
        const bad = v.filter((x) => x > M || x < m).length;
        readout.className = 'readout ' + (bad ? 'bad' : 'good');
        readout.textContent = bad
          ? `${bad} of the first ${n} terms escape [m, M]. These numbers are not bounds for this sequence.`
          : `All of the first ${n} terms lie in [m, M]. Now increase n. Do they stay there forever?`;
      }
      const [yMin, yMax] = range(v, extra);
      plot.draw({ n, yMin, yMax, series: [{ vals: v }], isOut, hlines });

      const shown = v.slice(0, 6).map((x, i) => `a${sub(i + 1)} = ${fmt(x)}`);
      terms.textContent = shown.join(',  ') + (n > 6 ? `,  …,  a${sub(n)} = ${fmt(v[n - 1])}` : '');
    }

    resetBounds();
    update();
  }

  // ------------------------------------------------------------ epsilon game
  function epsgame(root) {
    const keys = (root.dataset.seqs || 'inv,altinv,frac,slow,alt').split(',');
    const W = +root.dataset.n || 60;

    const sel = seqSelect(keys, () => { reset(); update(); });
    const LS = slider('candidate L', { min: 0, max: 1, step: 0.001 }, update);
    const eS = slider('ε', { min: 0, max: 100, value: 70 }, update);
    const reveal = h('button', { type: 'button', text: 'Show the true limit' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(
      h('div', { class: 'w-title', html: 'The <span style="text-transform:none">ε</span>-band game' }),
      h('div', { class: 'controls' }, sel, LS.wrap, eS.wrap, reveal),
      formula, plotBox, readout,
    );
    const plot = makePlot(plotBox);
    let vals = [];
    let yr = [0, 1];
    let note = '';

    const epsOf = (v) => Math.pow(10, -2.5 + (2.5 * v) / 100); // 0.0032 … 1

    function reset() {
      const seq = SEQ[sel.value];
      vals = values(seq, W);
      yr = range(vals);
      LS.input.min = yr[0]; LS.input.max = yr[1]; LS.input.step = (yr[1] - yr[0]) / 1000;
      LS.input.value = (yr[0] + yr[1]) / 2 + (yr[1] - yr[0]) * 0.18;
      note = '';
      tex(formula, seq.tex);
    }

    reveal.addEventListener('click', () => {
      const seq = SEQ[sel.value];
      if (seq.L == null) {
        note = 'This sequence has no limit: whatever L you choose, a small enough ε leaves infinitely many terms outside the band.';
      } else {
        LS.input.value = seq.L;
        note = '';
      }
      update();
    });

    function update() {
      const L = +LS.input.value;
      const eps = epsOf(+eS.input.value);
      LS.out.textContent = fmt(L);
      eS.out.textContent = fmt(eps);
      const isOut = (i, v) => Math.abs(v - L) >= eps;
      plot.draw({ n: W, yMin: yr[0], yMax: yr[1], series: [{ vals }], band: { L, eps }, isOut });

      let last = 0;
      vals.forEach((v, i) => { if (isOut(i + 1, v)) last = i + 1; });
      let msg;
      let cls;
      if (last === 0) {
        msg = `Every term we can see is inside the band. N = 1 works for ε = ${fmt(eps)}. Now make ε smaller.`;
        cls = 'good';
      } else if (last > W * 0.85) {
        msg = `Terms are still escaping at n = ${last}, near the end of what we can see. Suspicious: is L really the limit? Or does this ε just need a very large N?`;
        cls = 'bad';
      } else {
        msg = `The last term outside the band is a${sub(last)}. From N = ${last + 1} on, every term we can see stays inside. Shrink ε: what happens to N?`;
        cls = 'good';
      }
      readout.className = 'readout ' + cls;
      readout.textContent = note ? note : msg;
    }

    reset();
    update();
  }

  // ---------------------------------------------------------------- squeeze
  function squeeze(root) {
    if (root.dataset.mode === 'fun') { squeezeFun(root); return; }
    const nS = slider('terms n', { min: 5, max: 150, value: 30 }, update);
    const plotBox = h('div');
    root.append(
      h('div', { class: 'w-title', text: 'Squeezed between −1/n and 1/n' }),
      h('div', { class: 'controls' }, nS.wrap),
      plotBox,
    );
    const plot = makePlot(plotBox);
    function update() {
      const n = +nS.input.value;
      nS.out.textContent = n;
      const up = values({ f: (k) => 1 / k }, n);
      const lo = up.map((x) => -x);
      const a = values(SEQ.sinn, n);
      plot.draw({
        n, yMin: -1.1, yMax: 1.1,
        series: [{ vals: up, line: true }, { vals: lo, line: true }, { vals: a }],
      });
    }
    update();
  }


  // squeeze for functions: data-fun="xsin1x" (needs FUN[key].bound)
  function squeezeFun(root) {
    const F = FUN[root.dataset.fun || 'xsin1x'];
    const wS = slider('zoom', { min: 0, max: 100, value: 0 }, update);
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(
      h('div', { class: 'w-title', text: root.dataset.title || 'Squeezed near 0' }),
      h('div', { class: 'controls' }, wS.wrap), formula, plotBox, readout,
    );
    const plot = makeFPlot(plotBox);
    tex(formula, `-|x| \\le ${F.tex.replace('f(x)=', '')} \\le |x|`, true);
    function update() {
      const w = Math.pow(10, -(+wS.input.value) / 25) * F.view[1];
      wS.out.textContent = `±${fmt(w)}`;
      plot.draw({
        view: [-w, w, -1.2 * w, 1.2 * w],
        curves: [{ f: F.bound, cls: 'bound' }, { f: (x) => -F.bound(x), cls: 'bound' }, { f: F.f, breaks: F.breaks, n: 3000 }],
        holes: [[0, 0]],
      });
      readout.textContent = 'Zoom in as far as you like: the graph always stays between the dashed lines −|x| and |x|, and both go to 0.';
    }
    update();
  }

  // -------------------------------------------------------------------- quiz
  function quiz(root) {
    const data = readJSON(root);
    if (!data) return;
    const items = data.questions || data;
    const title = data.title || 'Check yourself';
    root.append(h('div', { class: 'w-title', text: title }));
    const score = h('div', { class: 'score' });
    let answered = 0;
    let correct = 0;

    items.forEach((q) => {
      const why = h('div', { class: 'why' });
      const opts = h('div', { class: 'opts' });
      q.options.forEach((txt, i) => {
        const b = h('button', { type: 'button', html: txt });
        b.addEventListener('click', () => {
          if (opts.dataset.done) return;
          opts.dataset.done = '1';
          answered++;
          if (i === q.answer) correct++;
          [...opts.children].forEach((c, j) => {
            if (j === q.answer) c.classList.add('right');
            else if (j === i) c.classList.add('wrong');
          });
          why.innerHTML = (i === q.answer ? '<b>Right.</b> ' : '<b>Not quite.</b> ') + (q.why || '');
          typeset(why);
          if (answered === items.length) score.textContent = `Score: ${correct} / ${items.length}`;
        });
        opts.append(b);
      });
      root.append(h('div', { class: 'qitem' }, h('div', { class: 'prompt', html: q.q }), opts, why));
    });
    root.append(score);
  }

  // ---------------------------------------------------------------- classify
  function classify(root) {
    const data = readJSON(root);
    if (!data) return;
    const cols = (data.cols || null) || [
      { key: 'mono', label: 'Monotone?', opts: [['', '—'], ['inc', 'increasing'], ['dec', 'decreasing'], ['neither', 'neither']] },
      { key: 'bdd', label: 'Bounded?', opts: [['', '—'], ['yes', 'yes'], ['no', 'no']] },
      { key: 'conv', label: 'Convergent?', opts: [['', '—'], ['yes', 'yes'], ['no', 'no']] },
    ];
    const tbody = h('tbody');
    const cells = [];
    data.rows.forEach((row) => {
      const f = h('td');
      tex(f, row.tex);
      const tr = h('tr', null, f);
      cols.forEach((c) => {
        const sel = h('select', { 'aria-label': c.label }, ...c.opts.map(([v, t]) => h('option', { value: v, text: t })));
        const td = h('td', null, sel);
        cells.push({ td, sel, want: row[c.key] });
        tr.append(td);
      });
      tbody.append(tr);
    });
    const result = h('span');
    const check = h('button', { type: 'button', class: 'primary', text: 'Check' });
    const show = h('button', { type: 'button', text: 'Show answers' });
    check.addEventListener('click', () => {
      let ok = 0;
      cells.forEach((c) => {
        const good = c.sel.value === c.want;
        if (good) ok++;
        c.td.className = c.sel.value ? (good ? 'ok' : 'no') : '';
      });
      result.textContent = `${ok} / ${cells.length} correct`;
    });
    show.addEventListener('click', () => {
      cells.forEach((c) => { c.sel.value = c.want; c.td.className = 'ok'; });
      result.textContent = 'Answers shown. For each "no", can you name the reason?';
    });
    root.append(
      h('div', { class: 'w-title', text: data.title || 'Classify' }),
      h('div', { class: 'tablewrap' }, h('table', null,
        h('thead', null, h('tr', null, h('th', { text: data.head || 'Sequence' }), ...cols.map((c) => h('th', { text: c.label })))),
        tbody)),
      h('div', { class: 'actions' }, check, show, result),
    );
  }

  // ----------------------------------------------------------------- stepper
  function stepper(root) {
    const panels = [...root.querySelectorAll(':scope > .panel')];
    if (!panels.length) return;
    let k = 1;
    const back = h('button', { type: 'button', text: '‹ Back' });
    const next = h('button', { type: 'button', class: 'primary', text: 'Next ›' });
    const count = h('span', { class: 'count' });
    function show() {
      panels.forEach((p, i) => p.classList.toggle('shown', i < k));
      back.disabled = k === 1;
      next.disabled = k === panels.length;
      count.textContent = `${k} / ${panels.length}`;
    }
    back.addEventListener('click', () => { k = Math.max(1, k - 1); show(); });
    next.addEventListener('click', () => { k = Math.min(panels.length, k + 1); show(); });
    root.append(h('div', { class: 'nav' }, back, next, count));
    show();
  }

  // ----------------------------------------------------------------- predict
  function predict(root) {
    const target = document.getElementById(root.dataset.target);
    const options = (root.dataset.options || '').split('|');
    const answer = root.dataset.answer != null ? +root.dataset.answer : null;
    if (target) target.classList.add('gated', 'locked');
    const fb = h('div', { class: 'fb' });
    const opts = h('div', { class: 'opts' });
    const unlock = () => target && target.classList.remove('locked');
    options.forEach((txt, i) => {
      const b = h('button', { type: 'button', html: txt });
      b.addEventListener('click', () => {
        if (opts.dataset.done) return;
        opts.dataset.done = '1';
        b.classList.add('chosen');
        if (answer != null) {
          opts.children[answer].classList.add('right');
          if (i !== answer) b.classList.add('wrong');
        }
        fb.innerHTML = (answer == null ? '' : i === answer ? '<b>Good prediction.</b> ' : '<b>Interesting, let’s check.</b> ')
          + (root.dataset.explain || 'Now test it below.');
        typeset(fb);
        unlock();
      });
      opts.append(b);
    });
    const skip = h('button', { type: 'button', class: 'skip', text: 'skip' });
    skip.addEventListener('click', () => { unlock(); skip.remove(); });
    const q = h('div', { class: 'q' });
    while (root.firstChild) q.append(root.firstChild);
    root.classList.add('widget');
    root.append(h('div', { class: 'w-title', text: 'Predict first' }), q, opts, skip, fb);
  }

  // -------------------------------------------------------------------- vote
  function vote(root) {
    const key = root.dataset.key;
    const options = (root.dataset.options || 'Yes|No|Not sure').split('|');
    const revisit = root.dataset.revisit === 'true';
    const storeKey = key + (revisit ? ':after' : ':before');
    const result = h('div', { class: 'result' });
    const opts = h('div', { class: 'opts' });
    const q = h('div', { class: 'q' });
    while (root.firstChild) q.append(root.firstChild);
    root.classList.add('widget', 'vote');

    function mark(choice) {
      [...opts.children].forEach((b) => b.classList.toggle('chosen', b.dataset.v === choice));
      const before = store.get(key + ':before');
      if (revisit) {
        result.textContent = before
          ? `At the start you answered “${before}”. Now: “${choice}”.`
          : `Your answer: “${choice}”.`;
      } else {
        result.textContent = `Your answer: “${choice}”. We’ll come back to this at the end.`;
      }
    }
    options.forEach((txt) => {
      const b = h('button', { type: 'button', text: txt, 'data-v': txt });
      b.addEventListener('click', () => { store.set(storeKey, txt); mark(txt); });
      opts.append(b);
    });
    root.append(h('div', { class: 'w-title', text: revisit ? 'Vote again' : 'Quick vote' }), q, opts, result);
    const prev = store.get(storeKey);
    if (prev) mark(prev);
    else if (revisit && store.get(key + ':before')) {
      result.textContent = `At the start you answered “${store.get(key + ':before')}”. What do you say now?`;
    }
  }

  // -------------------------------------------------------- newton (exact)
  function newtonTable(root) {
    const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };
    const DIG = 24;
    const sqrt2 = '1.414213562373095048801688';
    function decimal(p, q) {
      const ip = p / q;
      const frac = ((p % q) * 10n ** BigInt(DIG)) / q;
      return `${ip}.${frac.toString().padStart(DIG, '0')}`;
    }
    const rows = [[2n, 1n]];
    const tbody = h('tbody');
    const next = h('button', { type: 'button', class: 'primary', text: 'Next term' });
    const reset = h('button', { type: 'button', text: 'Reset' });

    function render() {
      tbody.replaceChildren();
      rows.forEach(([p, q], i) => {
        const ps = p.toString();
        const qs = q.toString();
        const fracTxt = ps.length + qs.length > 28
          ? `p/q with ${ps.length} and ${qs.length} digits`
          : `${ps}/${qs}`;
        const d = decimal(p, q);
        let k = 0;
        while (k < d.length && d[k] === sqrt2[k]) k++;
        const dec = h('td', { class: 'dec' }, h('span', { class: 'same', text: d.slice(0, k) }), d.slice(k));
        const errDigits = (q * q).toString().length - 1;
        const err = i === 0 ? '2' : `1/q² ≈ 10^−${errDigits}`;
        tbody.append(h('tr', null,
          h('td', { text: String(i + 1) }), h('td', { text: fracTxt }), dec, h('td', { text: err })));
      });
      next.disabled = rows.length >= 8;
    }
    next.addEventListener('click', () => {
      const [p, q] = rows[rows.length - 1];
      let np = p * p + 2n * q * q;
      let nq = 2n * p * q;
      const g = gcd(np, nq);
      np /= g; nq /= g;
      rows.push([np, nq]);
      render();
    });
    reset.addEventListener('click', () => { rows.length = 1; render(); });

    root.append(
      h('div', { class: 'w-title', text: 'Newton’s method for √2, in exact fractions' }),
      h('div', { class: 'tablewrap' }, h('table', null,
        h('thead', null, h('tr', null,
          h('th', { text: 'n' }), h('th', { text: 'aₙ = p/q' }),
          h('th', { text: 'decimal (green = digits of √2)' }), h('th', { text: 'aₙ² − 2' }))),
        tbody)),
      h('div', { class: 'controls', style: 'margin-top:12px' }, next, reset),
    );
    render();
  }

  // -------------------------------------------------------- zeno (stepper)
  function zeno(root) {
    const fig = root.querySelector('.zeno-fig');
    const steps = [...root.querySelectorAll('.zeno-steps [data-k]')];
    const W = 600;
    const H = 190;
    const x0 = 40;
    const x1 = 560;
    const X = (t) => x0 + t * (x1 - x0);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'zeno-svg', role: 'img',
      'aria-label': 'Partial sums of one half plus one quarter plus one eighth, filling the interval from 0 to 1' }, fig);

    function draw(k, final) {
      svg.replaceChildren();
      s('rect', { x: X(0), y: 90, width: X(1) - X(0), height: 30, rx: 4, class: 'track' }, svg);
      for (let i = 1; i <= k; i++) {
        const a = 1 - Math.pow(2, -(i - 1));
        const b = 1 - Math.pow(2, -i);
        s('rect', { x: X(a), y: 91, width: Math.max(0.5, X(b) - X(a) - 1), height: 28,
          class: i % 2 ? 'seg-a' : 'seg-b' }, svg);
      }
      [[0, '0'], [0.5, '½'], [0.75, '¾'], [0.875, '⅞'], [1, '1']].forEach(([t, lab], j) => {
        if (j > 0 && j < 4 && j > k) return;
        s('line', { x1: X(t), x2: X(t), y1: 122, y2: 132, class: 'small' }, svg);
        s('text', { x: X(t), y: 152, 'text-anchor': 'middle', class: 'small' }, svg).textContent = lab;
      });
      const big = s('text', { x: W / 2, y: 50, 'text-anchor': 'middle', class: 'big' }, svg);
      if (final) {
        big.textContent = 'sₙ = 1 − 1/2ⁿ  →  1';
      } else if (k === 0) {
        big.textContent = 'Distance to cover: 1';
      } else {
        const den = Math.pow(2, k);
        big.textContent = `s${sub(k)} = ${den - 1}/${den} = ${fmt(1 - 1 / den)}`;
        s('text', { x: W / 2, y: 182, 'text-anchor': 'middle', class: 'small' }, svg).textContent =
          `still missing: 1/${den}`;
      }
    }

    let i = 0;
    const back = h('button', { type: 'button', text: '‹ Back' });
    const next = h('button', { type: 'button', class: 'primary', text: 'Next step ›' });
    const count = h('span', { class: 'count' });
    function show() {
      steps.forEach((st, j) => st.classList.toggle('shown', j === i));
      draw(+steps[i].dataset.k, steps[i].dataset.final === 'true');
      back.disabled = i === 0;
      next.disabled = i === steps.length - 1;
      count.textContent = `${i + 1} / ${steps.length}`;
    }
    back.addEventListener('click', () => { i = Math.max(0, i - 1); show(); });
    next.addEventListener('click', () => { i = Math.min(steps.length - 1, i + 1); show(); });
    root.append(h('div', { class: 'nav' }, back, next, count));
    show();
  }

  // -------------------------------------------------------------- functions
  // label, tex, f (NaN where undefined; isolated values go in `dot`),
  // a (the point x → a), L / left / right (limits; ±Infinity, null = none),
  // view [xMin, xMax, yMin, yMax], holes / dots [[x, y]], breaks (x where the
  // graph is cut), vas / has (asymptotes), inf {pos, neg} (limits at ±∞).
  const FUN = {
    hole:   { label: '(x² − 4)/(x − 2)', tex: 'f(x)=\\dfrac{x^2-4}{x-2}', f: (x) => (x * x - 4) / (x - 2),
      a: 2, L: 4, left: 4, right: 4, view: [-1, 5, -1, 7], holes: [[2, 4]],
      note: 'For $x\\ne2$, $f(x)=x+2$. The point $x=2$ is not in the domain, yet the limit is $4$.' },
    sinx:   { label: 'sin(x)/x', tex: 'f(x)=\\dfrac{\\sin x}{x}', f: (x) => Math.sin(x) / x,
      a: 0, L: 1, left: 1, right: 1, view: [-13, 13, -0.4, 1.25], holes: [[0, 1]], has: [0], inf: { pos: 0, neg: 0 } },
    cosq:   { label: '(1 − cos x)/x²', tex: 'f(x)=\\dfrac{1-\\cos x}{x^2}', f: (x) => (1 - Math.cos(x)) / (x * x),
      a: 0, L: 0.5, left: 0.5, right: 0.5, view: [-8, 8, -0.1, 0.6], holes: [[0, 0.5]] },
    sign:   { label: '|x|/x', tex: 'f(x)=\\dfrac{|x|}{x}', f: (x) => Math.abs(x) / x,
      a: 0, L: null, left: -1, right: 1, edL: 1, view: [-3, 3, -2, 2], breaks: [0], holes: [[0, -1], [0, 1]],
      note: 'The one-sided limits exist but differ, so the limit does not exist.' },
    piece:  { label: 'piecewise (Sheet 2, Q5)', tex: 'f(x)=\\begin{cases}x^2 & x<1\\\\ 3 & x=1\\\\ 2-x & 1<x\\le2\\\\ \\frac{1}{x-2} & x>2\\end{cases}',
      f: (x) => (x < 1 ? x * x : x === 1 ? NaN : x <= 2 ? 2 - x : 1 / (x - 2)),
      a: 1, fa: 3, L: 1, left: 1, right: 1, view: [-2, 5, -1, 4.5], breaks: [1, 2], holes: [[1, 1]], dots: [[1, 3], [2, 0]], vas: [2], has: [0],
      note: 'The value $f(1)=3$ plays no role. At $x=2$: left limit $0$, right limit $+\\infty$.' },
    recip:  { label: '1/x', tex: 'f(x)=\\dfrac{1}{x}', f: (x) => 1 / x,
      a: 0, L: null, left: -Infinity, right: Infinity, view: [-4, 4, -6, 6], breaks: [0], vas: [0], has: [0], inf: { pos: 0, neg: 0 } },
    recip2: { label: '1/x²', tex: 'f(x)=\\dfrac{1}{x^2}', f: (x) => 1 / (x * x),
      a: 0, L: Infinity, left: Infinity, right: Infinity, view: [-4, 4, -1, 9], breaks: [0], vas: [0], has: [0], inf: { pos: 0, neg: 0 } },
    sin1x:  { label: 'sin(1/x)', tex: 'f(x)=\\sin\\dfrac{1}{x}', f: (x) => Math.sin(1 / x),
      a: 0, L: null, left: null, right: null, view: [-1, 1, -1.5, 1.5], breaks: [0],
      note: 'Infinitely many oscillations near $0$: no one-sided limit either.' },
    xsin1x: { label: 'x·sin(1/x)', tex: 'f(x)=x\\sin\\dfrac{1}{x}', f: (x) => x * Math.sin(1 / x),
      a: 0, L: 0, left: 0, right: 0, view: [-0.5, 0.5, -0.5, 0.5], breaks: [0], holes: [[0, 0]], bound: (x) => Math.abs(x) },
    lin:    { label: '3x + 1', tex: 'f(x)=3x+1', f: (x) => 3 * x + 1, a: 1, L: 4, left: 4, right: 4, view: [-1, 3, -2, 10] },
    sq:     { label: 'x²', tex: 'f(x)=x^2', f: (x) => x * x, a: 3, L: 9, left: 9, right: 9, view: [0, 5, -2, 22] },
    rat:    { label: '(2x² + 1)/(x² + 3)', tex: 'f(x)=\\dfrac{2x^2+1}{x^2+3}', f: (x) => (2 * x * x + 1) / (x * x + 3),
      a: null, view: [-20, 20, -0.5, 2.6], has: [2], inf: { pos: 2, neg: 2 },
      note: 'Divide by $x^2$: $\\dfrac{2+1/x^2}{1+3/x^2}\\to2$ at both ends.' },
    sqrtq:  { label: '√(x² + 1)/(2x + 1)', tex: 'f(x)=\\dfrac{\\sqrt{x^2+1}}{2x+1}', f: (x) => Math.sqrt(x * x + 1) / (2 * x + 1),
      a: null, view: [-15, 15, -2, 2], breaks: [-0.5], vas: [-0.5], has: [0.5, -0.5], inf: { pos: 0.5, neg: -0.5 },
      note: '$\\sqrt{x^2}=|x|$: for $x&lt;0$ the numerator behaves like $-x$, so the two ends differ.' },
    expo:   { label: 'eˣ', tex: 'f(x)=e^{x}', f: (x) => Math.exp(x), a: null, view: [-6, 3, -1, 12], has: [0], inf: { pos: Infinity, neg: 0 } },
    // Session 3: continuity and asymptotes. fa = f(a) when f(a) is not just
    // f.f(a) (contcheck); slants [[m, q]] draw the lines y = mx + q.
    remov:  { label: '(x² − 1)/(x − 1), with f(1) = 3', tex: 'f(x)=\\begin{cases}\\dfrac{x^2-1}{x-1} & x\\ne1\\\\ 3 & x=1\\end{cases}',
      f: (x) => (x === 1 ? NaN : (x * x - 1) / (x - 1)), a: 1, fa: 3, L: 2, left: 2, right: 2, view: [-2, 4, -1, 5],
      holes: [[1, 2]], dots: [[1, 3]],
      note: 'The limit is $2$, the value is $3$. Redefine $f(1)=2$ and the gap closes: a <b>removable</b> discontinuity.' },
    floor:  { label: '⌊x⌋ (floor)', tex: 'f(x)=\\lfloor x\\rfloor', f: (x) => Math.floor(x), a: 1, L: null, left: 0, right: 1,
      view: [-2.5, 3.5, -3, 4], breaks: [-2, -1, 0, 1, 2, 3],
      holes: [[-1, -2], [0, -1], [1, 0], [2, 1], [3, 2]], dots: [[-2, -2], [-1, -1], [0, 0], [1, 1], [2, 2], [3, 3]],
      note: 'At every integer the graph <b>jumps</b> by $1$. It is continuous from the right, not from the left.' },
    asy1:   { label: '(x² + 1)/(x − 1)', tex: 'f(x)=\\dfrac{x^2+1}{x-1}', f: (x) => (x * x + 1) / (x - 1),
      a: 1, L: null, left: -Infinity, right: Infinity, view: [-8, 10, -14, 18], breaks: [1], vas: [1], slants: [[1, 1]],
      inf: { pos: Infinity, neg: -Infinity },
      note: 'Long division: $f(x)=x+1+\\frac{2}{x-1}$, and $\\frac{2}{x-1}\\to0$ at both ends, so $y=x+1$ is a <b>slant asymptote</b>.' },
    asy2:   { label: '(x² − 1)/(x² − 2x − 3)', tex: 'f(x)=\\dfrac{x^2-1}{x^2-2x-3}',
      f: (x) => (x === -1 ? NaN : (x * x - 1) / (x * x - 2 * x - 3)),
      a: 3, L: null, left: -Infinity, right: Infinity, view: [-7, 11, -5, 7], breaks: [3], holes: [[-1, 0.5]], vas: [3], has: [1],
      inf: { pos: 1, neg: 1 },
      note: 'Factor: $\\frac{(x-1)(x+1)}{(x-3)(x+1)}$. The factor $x+1$ cancels: a <b>hole</b> at $x=-1$ (height $\\frac12$), not an asymptote. The zero $x=3$ survives: a vertical asymptote.' },
    rootsl: { label: '√(x² + 1)', tex: 'f(x)=\\sqrt{x^2+1}', f: (x) => Math.sqrt(x * x + 1),
      a: null, view: [-6, 6, -1, 7], slants: [[1, 0], [-1, 0]], inf: { pos: Infinity, neg: Infinity },
      note: '$\\sqrt{x^2+1}-|x|=\\frac{1}{\\sqrt{x^2+1}+|x|}\\to0$: slant asymptote $y=x$ on the right, $y=-x$ on the left.' },
    logist: { label: 'eˣ/(eˣ + 1)', tex: 'f(x)=\\dfrac{e^x}{e^x+1}', f: (x) => 1 / (1 + Math.exp(-x)),
      a: null, view: [-8, 8, -0.3, 1.3], has: [0, 1], inf: { pos: 1, neg: 0 },
      note: 'Two different horizontal asymptotes: $y=1$ on the right, $y=0$ on the left. (This is the “sigmoid” of machine learning.)' },
  };

  const limTxt = (v) => (v == null ? 'does not exist' : v === Infinity ? '+∞' : v === -Infinity ? '−∞' : fmt(v));

  /** Graph of functions y = f(x) on a fixed window. */
  function makeFPlot(parent, W = 640, H = 320) {
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img' }, parent);
    const M = { l: 54, r: 14, t: 12, b: 30 };
    const id = 'm105clip' + ++clipCounter;
    const api = { svg, draw, X: null, Y: null };

    function draw(o) {
      svg.replaceChildren();
      const [x0, x1, y0, y1] = o.view;
      const pw = W - M.l - M.r;
      const ph = H - M.t - M.b;
      const X = (x) => M.l + ((x - x0) / (x1 - x0)) * pw;
      const Y = (y) => M.t + ((y1 - y) / (y1 - y0)) * ph;
      api.X = X; api.Y = Y;
      const defs = s('defs', null, svg);
      s('rect', { x: M.l, y: M.t, width: pw, height: ph }, s('clipPath', { id }, defs));

      const grid = s('g', { class: 'grid' }, svg);
      for (const t of ticks(y0, y1, 5)) {
        s('line', { x1: M.l, x2: W - M.r, y1: Y(t), y2: Y(t) }, grid);
        s('text', { x: M.l - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = fmt(t);
      }
      for (const t of ticks(x0, x1, 7)) {
        s('line', { x1: X(t), x2: X(t), y1: M.t, y2: H - M.b }, grid);
        s('text', { x: X(t), y: H - M.b + 18, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = fmt(t);
      }
      if (y0 < 0 && y1 > 0) s('line', { x1: M.l, x2: W - M.r, y1: Y(0), y2: Y(0), class: 'axis' }, svg);
      if (x0 < 0 && x1 > 0) s('line', { x1: X(0), x2: X(0), y1: M.t, y2: H - M.b, class: 'axis' }, svg);

      const area = s('g', { 'clip-path': `url(#${id})` }, svg);
      if (o.window) {
        const { a, d } = o.window;
        s('rect', { x: X(a - d), y: M.t, width: Math.max(1, X(a + d) - X(a - d)), height: ph, class: 'window' }, area);
        for (const x of [a - d, a + d]) s('line', { x1: X(x), x2: X(x), y1: M.t, y2: H - M.b, class: 'window-line' }, area);
      }
      if (o.band) {
        const { L, eps } = o.band;
        const top = Y(Math.min(y1, L + eps));
        const bot = Y(Math.max(y0, L - eps));
        if (bot > top) s('rect', { x: M.l, y: top, width: pw, height: bot - top, class: 'band' }, area);
        s('line', { x1: M.l, x2: W - M.r, y1: Y(L), y2: Y(L), class: 'band-line' }, area);
      }
      for (const v of o.vas || []) s('line', { x1: X(v), x2: X(v), y1: M.t, y2: H - M.b, class: 'asym' }, area);
      for (const v of o.has || []) s('line', { x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v), class: 'asym' }, area);
      for (const [m, q] of o.slants || []) s('line', { x1: X(x0), x2: X(x1), y1: Y(m * x0 + q), y2: Y(m * x1 + q), class: 'asym' }, area);
      for (const hl of o.hlines || []) {
        s('line', { x1: M.l, x2: W - M.r, y1: Y(hl.y), y2: Y(hl.y), class: 'hline' }, area);
        if (hl.label) s('text', { x: W - M.r - 4, y: Y(hl.y) - 5, 'text-anchor': 'end', class: 'hlabel' }, area).textContent = hl.label;
      }
      const span = y1 - y0;
      for (const c of o.curves || []) {
        const a = c.from ?? x0;
        const b = c.to ?? x1;
        const n = c.n || 1500;
        const br = c.breaks || [];
        let d = '';
        let pen = false;
        let px = null;
        for (let i = 0; i <= n; i++) {
          const x = a + ((b - a) * i) / n;
          const y = c.f(x);
          if (px != null && br.some((k) => (px - k) * (x - k) <= 0)) pen = false;
          px = x;
          if (!isFinite(y)) { pen = false; continue; }
          const yy = Math.max(y0 - 2 * span, Math.min(y1 + 2 * span, y));
          d += (pen ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(yy).toFixed(1);
          pen = true;
        }
        s('path', { d, class: 'curve' + (c.cls ? ' ' + c.cls : '') }, area);
      }
      // parametric paths: pts = [[x, y], ...]; a null entry lifts the pen
      for (const P of o.paths || []) {
        let d = '';
        let pen = false;
        for (const pt of P.pts) {
          if (!pt || !isFinite(pt[0]) || !isFinite(pt[1])) { pen = false; continue; }
          d += (pen ? 'L' : 'M') + X(pt[0]).toFixed(1) + ' ' + Y(pt[1]).toFixed(1);
          pen = true;
        }
        s('path', { d, class: 'curve' + (P.cls ? ' ' + P.cls : '') }, area);
      }
      for (const [x, y] of o.holes || []) s('circle', { cx: X(x), cy: Y(y), r: 5.5, class: 'hole' }, area);
      for (const [x, y] of o.dots || []) s('circle', { cx: X(x), cy: Y(y), r: 5.5, class: 'dot' }, area);
      for (const m of o.marks || []) {
        if (!isFinite(m.y)) continue;
        s('line', { x1: X(m.x), x2: X(m.x), y1: Y(m.y), y2: Y(Math.max(y0, Math.min(y1, 0))), class: 'drop' }, area);
        s('circle', { cx: X(m.x), cy: Y(m.y), r: 5, class: 'mark' }, area);
      }
    }
    return api;
  }

  const funSelect = (keys, onChange) => {
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: FUN[k].label })));
    sel.addEventListener('change', onChange);
    return sel;
  };

  const baseLayer = (F) => ({
    view: F.view, curves: [{ f: F.f, breaks: F.breaks }],
    holes: F.holes, dots: F.dots, vas: F.vas, has: F.has, slants: F.slants,
  });

  function limitsHTML(F) {
    const parts = [];
    if (F.a != null) {
      parts.push(`As $x\\to${F.a}^-$: ${limTxt(F.left)}. As $x\\to${F.a}^+$: ${limTxt(F.right)}. `
        + `Limit as $x\\to${F.a}$: <b>${limTxt(F.L)}</b>.`);
    }
    if (F.inf) parts.push(`As $x\\to+\\infty$: <b>${limTxt(F.inf.pos)}</b>. As $x\\to-\\infty$: <b>${limTxt(F.inf.neg)}</b>.`);
    if (F.note) parts.push(F.note);
    return parts.join(' ');
  }

  // ------------------------------------------------------------ fplot
  // data-funs="hole,sign,recip"; data-ask="left|inf" sets the question.
  function fplot(root) {
    const keys = (root.dataset.funs || 'hole,sign,recip').split(',');
    const sel = funSelect(keys, () => { shown = false; update(); });
    const reveal = h('button', { type: 'button', text: 'Show the limits' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    const controls = h('div', { class: 'controls' }, keys.length > 1 ? sel : null, reveal);
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Read the graph' }), controls, formula, plotBox, readout);
    const plot = makeFPlot(plotBox);
    let shown = false;
    reveal.addEventListener('click', () => { shown = true; update(); });

    function update() {
      const F = FUN[sel.value];
      tex(formula, F.tex, true);
      plot.draw(baseLayer(F));
      if (shown) {
        readout.innerHTML = limitsHTML(F);
      } else {
        const q = [];
        if (F.a != null) q.push(`What happens as $x\\to${F.a}$ from the left? From the right?`);
        if (F.inf) q.push('And as $x\\to\\pm\\infty$?');
        readout.innerHTML = q.join(' ') + ' Decide, then reveal.';
      }
      typeset(readout);
    }
    update();
  }

  // ------------------------------------------------------------ approach
  // x → a from both sides: points on the graph and a table of values.
  function approach(root) {
    const keys = (root.dataset.funs || 'hole,sinx,sign,sin1x').split(',');
    const sel = funSelect(keys, update);
    const kS = slider('closeness k', { min: 1, max: 8, value: 1, step: 1 }, update);
    const zoom = h('input', { type: 'checkbox' });
    zoom.addEventListener('change', update);
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const tbody = h('tbody');
    const readout = h('div', { class: 'readout' });
    root.append(
      h('div', { class: 'w-title', text: root.dataset.title || 'Approach from both sides' }),
      h('div', { class: 'controls' }, sel, kS.wrap, h('label', null, zoom, 'zoom to the window')),
      formula, plotBox,
      h('div', { class: 'tablewrap' }, h('table', { class: 'vals' },
        h('thead', null, h('tr', null,
          h('th', { text: 'x = a − 10⁻ᵏ' }), h('th', { text: 'f(x)' }),
          h('th', { text: 'x = a + 10⁻ᵏ' }), h('th', { text: 'f(x)' }))),
        tbody)),
      readout,
    );
    const plot = makeFPlot(plotBox);
    const sup = (k) => '⁻' + String(k).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);

    function update() {
      const F = FUN[sel.value];
      const a = F.a;
      const k = +kS.input.value;
      kS.out.textContent = `±10${sup(k)}`;
      tex(formula, F.tex, true);
      const hh = Math.pow(10, -k);
      const layer = baseLayer(F);
      layer.marks = [{ x: a - hh, y: F.f(a - hh) }, { x: a + hh, y: F.f(a + hh) }];
      layer.window = { a, d: hh };
      if (zoom.checked) {
        const w = 3 * hh;
        const ys = [];
        for (let i = -200; i <= 200; i++) { const y = F.f(a + (w * i) / 200); if (isFinite(y)) ys.push(y); }
        let [lo, hi] = ys.length ? range(ys) : [F.view[2], F.view[3]];
        lo = Math.max(lo, F.view[2]); hi = Math.min(hi, F.view[3]);
        if (hi - lo < 1e-12) { lo -= 1e-6; hi += 1e-6; }
        layer.view = [a - w, a + w, lo, hi];
      }
      plot.draw(layer);
      tbody.replaceChildren();
      for (let j = 1; j <= k; j++) {
        const d = Math.pow(10, -j);
        const xl = a - d;
        const xr = a + d;
        tbody.append(h('tr', null,
          h('td', { text: fmt(xl) }), h('td', { text: fmt(F.f(xl)) }),
          h('td', { text: fmt(xr) }), h('td', { text: fmt(F.f(xr)) })));
      }
      readout.className = 'readout';
      readout.textContent = k < 8
        ? 'Move k up: x gets 10 times closer to a each step. Do the values settle? To the same number on both sides?'
        : 'Ten-millionths and beyond: the computer’s rounding starts to show. The limit is a statement about all x near a, not about a table.';
    }
    update();
  }

  // ------------------------------------------------------------ epsdelta
  function epsdelta(root) {
    const keys = (root.dataset.funs || 'lin,sq,sign').split(',');
    const sel = funSelect(keys, update);
    const eS = slider('ε', { min: 0, max: 100, value: 75 }, update);
    const dS = slider('δ', { min: 0, max: 100, value: 90 }, update);
    const zoom = h('input', { type: 'checkbox' });
    zoom.addEventListener('change', update);
    const find = h('button', { type: 'button', text: 'Find a δ' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(
      h('div', { class: 'w-title', html: 'The <span style="text-transform:none">ε–δ</span> game' }),
      h('div', { class: 'controls' }, sel, eS.wrap, dS.wrap, h('label', null, zoom, 'zoom'), find),
      formula, plotBox, readout,
    );
    const plot = makeFPlot(plotBox);
    const epsOf = (v) => Math.pow(10, -2 + (2.3 * v) / 100); // 0.01 … 2
    const delOf = (v) => Math.pow(10, -3 + (3 * v) / 100); // 0.001 … 1
    const vOfDel = (d) => (100 * (Math.log10(d) + 3)) / 3;
    const Lof = (F) => (F.edL != null ? F.edL : F.L);

    function check(F, L, eps, d) {
      const a = F.a;
      let worst = null;
      const test = (x) => {
        const y = F.f(x);
        if (!isFinite(y) || Math.abs(y - L) >= eps) {
          if (!worst || Math.abs(x - a) < Math.abs(worst.x - a)) worst = { x, y };
        }
      };
      for (let i = 1; i < 400; i++) {
        const t = i / 400;
        test(a - d * t); test(a + d * t);
      }
      test(a - d * 1e-6); test(a + d * 1e-6); test(a - d * 0.9999); test(a + d * 0.9999);
      return worst;
    }

    find.addEventListener('click', () => {
      const F = FUN[sel.value];
      const L = Lof(F);
      const eps = epsOf(+eS.input.value);
      let lo = 0.001;
      if (check(F, L, eps, lo)) {
        dS.input.value = 0;
        update('Even δ = 0.001 fails. Shrinking δ does not help: L is not the limit here.');
        return;
      }
      let hi = 1;
      if (!check(F, L, eps, hi)) lo = hi;
      else for (let i = 0; i < 40; i++) { const m = Math.sqrt(lo * hi); if (check(F, L, eps, m)) hi = m; else lo = m; }
      dS.input.value = Math.floor(vOfDel(lo));
      update();
    });

    function update(extra) {
      const F = FUN[sel.value];
      const L = Lof(F);
      const a = F.a;
      const eps = epsOf(+eS.input.value);
      const d = delOf(+dS.input.value);
      eS.out.textContent = fmt(eps);
      dS.out.textContent = fmt(d);
      tex(formula, `${F.tex.replace('f(x)=', 'f(x)=')}\\qquad \\lim_{x\\to ${a}} f(x) \\overset{?}{=} ${fmt(L)}`, true);
      const bad = check(F, L, eps, d);
      const layer = baseLayer(F);
      layer.curves = [{ f: F.f, breaks: F.breaks, cls: 'faint' },
        { f: F.f, breaks: (F.breaks || []), from: a - d, to: a + d, cls: bad ? 'bad' : 'good' }];
      layer.band = { L, eps };
      layer.window = { a, d };
      if (zoom.checked) {
        const w = Math.max(4 * d, 1e-6);
        const hgt = Math.max(4 * eps, 1e-6);
        layer.view = [a - w, a + w, L - hgt, L + hgt];
      }
      plot.draw(layer);
      if (typeof extra === 'string') {
        readout.className = 'readout bad';
        readout.textContent = extra;
      } else if (bad) {
        readout.className = 'readout bad';
        readout.textContent = `Not yet: x = ${fmt(bad.x)} is within δ of ${a}, but f(x) = ${fmt(bad.y)} is outside the ε-band. Shrink δ.`;
      } else {
        readout.className = 'readout good';
        readout.textContent = `This δ works for this ε: every x with 0 < |x − ${a}| < ${fmt(d)} lands in the band. Now the opponent shrinks ε…`;
      }
    }
    update();
  }

  // ---------------------------------------------------------- unit circle
  function unitcircle(root) {
    const xS = slider('angle x (rad)', { min: 0.02, max: 1.15, step: 0.01, value: 0.8 }, update);
    const fig = h('div', { class: 'uc-fig' });
    const vals = h('div', { class: 'uc-vals' });
    root.append(
      h('div', { class: 'w-title', text: root.dataset.title || 'Three areas on the unit circle' }),
      h('div', { class: 'controls' }, xS.wrap), h('div', { class: 'uc-wrap' }, fig, vals),
    );
    const W = 380;
    const H = 500;
    const R = 230;
    const ox = 50;
    const oy = 470;
    const P = (x, y) => `${(ox + R * x).toFixed(1)},${(oy - R * y).toFixed(1)}`;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'uc-svg', role: 'img',
      'aria-label': 'Unit circle with the triangle, sector and tangent triangle for angle x' }, fig);

    function update() {
      const x = +xS.input.value;
      xS.out.textContent = x.toFixed(2);
      const c = Math.cos(x);
      const sn = Math.sin(x);
      const t = Math.tan(x);
      svg.replaceChildren();
      s('line', { x1: ox - 20, y1: oy, x2: W - 10, y2: oy, class: 'ax' }, svg);
      s('line', { x1: ox, y1: oy + 20, x2: ox, y2: 10, class: 'ax' }, svg);
      s('path', { d: `M${P(1, 0)} A${R} ${R} 0 0 0 ${P(0, 1)}`, class: 'circ' }, svg);
      s('polygon', { points: `${P(0, 0)} ${P(1, 0)} ${P(1, t)}`, class: 'big' }, svg);
      s('path', { d: `M${P(0, 0)} L${P(1, 0)} A${R} ${R} 0 0 0 ${P(c, sn)} Z`, class: 'sector' }, svg);
      s('polygon', { points: `${P(0, 0)} ${P(1, 0)} ${P(c, sn)}`, class: 'small' }, svg);
      s('line', { x1: ox + R * c, y1: oy, x2: ox + R * c, y2: oy - R * sn, class: 'sinseg' }, svg);
      s('line', { x1: ox + R, y1: oy, x2: ox + R, y2: oy - R * t, class: 'tanseg' }, svg);
      s('circle', { cx: ox + R * c, cy: oy - R * sn, r: 5, class: 'pt' }, svg);
      const lab = (txt, X, Y, cls) => { s('text', { x: X, y: Y, class: cls || 'lab' }, svg).textContent = txt; };
      lab('1', ox + R - 4, oy + 22);
      lab('O', ox - 18, oy + 22);
      lab('sin x', ox + R * c - 48, oy - R * sn / 2, 'lab s');
      lab('tan x', ox + R + 8, oy - R * t / 2, 'lab t');
      lab('x', ox + 40, oy - 10, 'lab');
      vals.innerHTML = '';
      const rows = [
        ['small triangle', '\\tfrac12\\sin x', 0.5 * sn, 'small'],
        ['sector', '\\tfrac12 x', 0.5 * x, 'sector'],
        ['big triangle', '\\tfrac12\\tan x', 0.5 * t, 'big'],
      ];
      rows.forEach(([name, f, v, cls]) => {
        const k = h('span');
        tex(k, f);
        vals.append(h('div', { class: 'uc-row ' + cls }, h('span', { class: 'sw' }), h('span', { text: name + ': ' }), k,
          h('span', { class: 'num', text: ' = ' + v.toFixed(4) })));
      });
      const r1 = h('div', { class: 'uc-ratio' });
      tex(r1, `\\cos x = ${c.toFixed(4)} \;\\le\; \\dfrac{\\sin x}{x} = ${(sn / x).toFixed(4)} \;\\le\; 1`, true);
      vals.append(r1);
    }
    update();
  }

  // ---------------------------------------------------------------- growth
  const GROWTH = [
    { key: 'log', label: 'log₂ n', f: (n) => Math.log2(n), l10: (n) => Math.log10(Math.log2(n)) },
    { key: 'sqrt', label: '√n', f: (n) => Math.sqrt(n), l10: (n) => 0.5 * Math.log10(n) },
    { key: 'lin', label: 'n', f: (n) => n, l10: (n) => Math.log10(n) },
    { key: 'nlog', label: 'n log₂ n', f: (n) => n * Math.log2(n), l10: (n) => Math.log10(n) + Math.log10(Math.log2(n)) },
    { key: 'sq', label: 'n²', f: (n) => n * n, l10: (n) => 2 * Math.log10(n) },
    { key: 'cube', label: 'n³', f: (n) => n * n * n, l10: (n) => 3 * Math.log10(n) },
    { key: 'exp', label: '2ⁿ', f: (n) => Math.pow(2, n), l10: (n) => n * Math.log10(2) },
    { key: 'fact', label: 'n!', f: (n) => { let p = 1; for (let k = 2; k <= n; k++) p *= k; return p; },
      l10: (n) => { if (n > 1e5) return (n * Math.log(n) - n + 0.5 * Math.log(2 * Math.PI * n)) / Math.LN10;
        let sm = 0; for (let k = 2; k <= n; k++) sm += Math.log10(k); return sm; } },
  ];

  function humanTime(l10ns) {
    // l10ns = log10 of a time in nanoseconds
    if (l10ns < 3) return `${fmt(Math.pow(10, l10ns))} ns`;
    const sec = l10ns - 9;
    const units = [[-6, 'µs'], [-3, 'ms'], [0, 's'], [Math.log10(60), 'min'], [Math.log10(3600), 'h'],
      [Math.log10(86400), 'days'], [Math.log10(3.156e7), 'years']];
    let u = units[0];
    for (const v of units) if (sec >= v[0]) u = v;
    const val = sec - u[0];
    if (u[1] === 'years' && val > 9) {
      const age = val - Math.log10(1.38e10);
      return age > 0 ? `≈ 10^${Math.floor(age)} × the age of the universe` : `≈ ${Math.pow(10, val).toExponential(1)} years`;
    }
    return `${+Math.pow(10, val).toPrecision(3)} ${u[1]}`;
  }

  function growth(root) {
    const on = new Set((root.dataset.on || 'log,lin,nlog,sq,exp,fact').split(','));
    const NS = slider('n up to', { min: 8, max: 60, value: 20 }, update);
    const logY = h('input', { type: 'checkbox' });
    logY.addEventListener('change', update);
    const chips = h('div', { class: 'chips' });
    GROWTH.forEach((g, i) => {
      const cb = h('input', { type: 'checkbox' });
      cb.checked = on.has(g.key);
      cb.addEventListener('change', () => { if (cb.checked) on.add(g.key); else on.delete(g.key); update(); });
      chips.append(h('label', { class: 'chip g' + i }, cb, h('span', { class: 'sw' }), g.label));
    });
    const plotBox = h('div');
    const legend = h('div', { class: 'terms' });
    const nSel = h('select', { 'aria-label': 'Input size n' },
      ...[10, 20, 50, 100, 1000, 1e6].map((v) => h('option', { value: v, text: 'n = ' + v.toLocaleString('en') })));
    nSel.value = '50';
    nSel.addEventListener('change', update);
    const tbody = h('tbody');
    root.append(
      h('div', { class: 'w-title', text: root.dataset.title || 'Who wins as n → ∞?' }),
      h('div', { class: 'controls' }, NS.wrap, h('label', null, logY, 'log scale')),
      chips, plotBox, legend,
      h('div', { class: 'controls', style: 'margin-top:12px' }, h('span', { text: 'Running time at 1 ns per step,' }), nSel),
      h('div', { class: 'tablewrap' }, h('table', { class: 'vals' }, tbody)),
    );
    const W = 640;
    const H = 300;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img' }, plotBox);
    const M = { l: 60, r: 14, t: 12, b: 30 };

    function update() {
      const N = +NS.input.value;
      NS.out.textContent = N;
      const log = logY.checked;
      const act = GROWTH.map((g, i) => ({ g, i })).filter(({ g }) => on.has(g.key));
      const val = (g, n) => (log ? g.l10(n) : g.f(n));
      let yMax = 1;
      act.forEach(({ g }) => { yMax = Math.max(yMax, val(g, N)); });
      const yMin = log ? Math.min(0, ...act.map(({ g }) => val(g, 1.5))) : 0;
      const pw = W - M.l - M.r;
      const ph = H - M.t - M.b;
      const X = (n) => M.l + ((n - 1) / (N - 1)) * pw;
      const Y = (y) => M.t + ((yMax - y) / (yMax - yMin)) * ph;
      svg.replaceChildren();
      const grid = s('g', { class: 'grid' }, svg);
      for (const t of ticks(yMin, yMax, 5)) {
        s('line', { x1: M.l, x2: W - M.r, y1: Y(t), y2: Y(t) }, grid);
        s('text', { x: M.l - 8, y: Y(t) + 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent =
          log ? (Number.isInteger(t) ? `10^${t}` : '') : fmt(t);
      }
      for (const t of ticks(1, N, 6)) {
        if (t < 1) continue;
        s('text', { x: X(t), y: H - M.b + 18, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = t;
      }
      s('text', { x: W - M.r, y: H - 4, 'text-anchor': 'end', class: 'tick' }, svg).textContent = 'n →';
      act.forEach(({ g, i }) => {
        const pts = [];
        const step = g.key === 'fact' ? 1 : (N - 1) / 300;
        for (let n = g.key === 'fact' ? 1 : 1.0001; n <= N + 1e-9; n += step) {
          const y = Math.min(val(g, n), yMax * 4 + 10);
          pts.push(`${X(n).toFixed(1)},${Y(y).toFixed(1)}`);
        }
        s('polyline', { points: pts.join(' '), class: 'curve g' + i }, svg);
      });
      legend.textContent = log
        ? 'Log scale: a straight line means exponential growth; polynomials bend down and flatten.'
        : 'Linear scale: once 2ⁿ or n! is on, everything else looks flat. Try the log scale.';
      const n = +nSel.value;
      tbody.replaceChildren();
      act.forEach(({ g, i }) => {
        tbody.append(h('tr', null, h('td', null, h('span', { class: 'chip-dot g' + i }), g.label),
          h('td', { text: humanTime(g.l10(n)) })));
      });
    }
    update();
  }

  // ------------------------------------------------------------ contcheck
  // Three conditions for continuity at a, checked one at a time.
  // data-funs="lin,remov,floor,hole,recip,sin1x"
  function contcheck(root) {
    const keys = (root.dataset.funs || 'lin,remov,floor,hole,recip2,sin1x').split(',');
    const sel = funSelect(keys, () => { step = 0; update(); });
    const next = h('button', { type: 'button', class: 'primary', text: 'Next check' });
    const reset = h('button', { type: 'button', text: 'Start again' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const list = h('ol', { class: 'cc-list' });
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Is f continuous at a? Three checks' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, next, reset), formula, plotBox, list, readout);
    const plot = makeFPlot(plotBox);
    let step = 0;
    next.addEventListener('click', () => { step++; update(); });
    reset.addEventListener('click', () => { step = 0; update(); });

    function analyse(F) {
      const v = F.fa !== undefined ? F.fa : F.f(F.a);
      const defined = v != null && isFinite(v);
      const lim = F.L != null && isFinite(F.L);
      const eq = defined && lim && Math.abs(v - F.L) < 1e-12;
      let type;
      if (eq) type = '<b>continuous</b> at $a$.';
      else if (lim) type = 'a <b>removable</b> discontinuity: the limit exists; (re)define $f(a)=L$ to fix it.';
      else if (isFinite(F.left) && isFinite(F.right) && F.left != null && F.right != null) type = 'a <b>jump</b> discontinuity: both one-sided limits are finite but different.';
      else if ([F.left, F.right].some((t) => t === Infinity || t === -Infinity)) type = 'an <b>infinite</b> discontinuity: a vertical asymptote at $x=a$.';
      else type = 'an <b>essential (oscillating)</b> discontinuity: no one-sided limit exists.';
      return { v, defined, lim, eq, type };
    }

    function update() {
      const F = FUN[sel.value];
      const A = analyse(F);
      tex(formula, F.tex + `\\qquad a=${F.a}`, true);
      plot.draw(Object.assign(baseLayer(F), { window: { a: F.a, d: (F.view[1] - F.view[0]) / 60 } }));
      const items = [
        `Is $f(a)$ defined? ${A.defined ? `Yes: $f(${F.a})=${fmt(A.v)}$.` : 'No: $a$ is not in the domain.'}`,
        `Does $\\lim_{x\\to a}f(x)$ exist (finite)? ${A.lim ? `Yes: it is $${fmt(F.L)}$.`
          : `No: from the left ${limTxt(F.left)}, from the right ${limTxt(F.right)}.`}`,
        `Is $\\lim_{x\\to a}f(x)=f(a)$? ${A.eq ? 'Yes.' : A.defined && A.lim ? `No: $${fmt(F.L)}\\ne${fmt(A.v)}$.` : 'Cannot hold: a previous check failed.'}`,
      ];
      list.replaceChildren(...items.map((t, i) => h('li', { class: i < step ? (t.includes('Yes') ? 'ok' : 'no') : 'hidden',
        html: i < step ? t : ['Is $f(a)$ defined?', 'Does the limit exist?', 'Do they agree?'][i] })));
      next.disabled = step >= 3;
      if (step >= 3) {
        readout.className = 'readout ' + (A.eq ? 'good' : 'bad');
        readout.innerHTML = `Verdict: ${A.type}` + (F.note ? ' ' + F.note : '');
      } else {
        readout.className = 'readout';
        readout.innerHTML = 'Predict each answer from the picture, then press <b>Next check</b>.';
      }
      typeset(list); typeset(readout);
    }
    update();
  }

  // ------------------------------------------------------------ bisect
  // Bisection = binary search for a sign change (IVT made into an algorithm).
  const BIS = {
    cubic: { label: 'x³ − x − 1 on [1, 2]', tex: 'f(x)=x^3-x-1', f: (x) => x * x * x - x - 1, a: 1, b: 2 },
    cosx:  { label: 'cos x − x on [0, 1]', tex: 'f(x)=\\cos x-x', f: (x) => Math.cos(x) - x, a: 0, b: 1 },
    sqrt2: { label: 'x² − 2 on [1, 2]', tex: 'f(x)=x^2-2', f: (x) => x * x - 2, a: 1, b: 2 },
  };
  function bisect(root) {
    const keys = (root.dataset.funs || 'cubic,cosx,sqrt2').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: BIS[k].label })));
    const one = h('button', { type: 'button', class: 'primary', text: 'One step' });
    const ten = h('button', { type: 'button', text: '+10 steps' });
    const reset = h('button', { type: 'button', text: 'Reset' });
    const zoomBox = h('input', { type: 'checkbox' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const tbody = h('tbody');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Bisection: halve the interval, keep the sign change' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, one, ten, reset, h('label', null, zoomBox, ' zoom to [a, b]')),
      formula, plotBox,
      h('div', { class: 'tablewrap' }, h('table', { class: 'vals' },
        h('thead', null, h('tr', null, ...['n', 'a', 'b', 'm = (a+b)/2', 'sign f(m)', 'width b − a'].map((t) => h('th', { text: t })))),
        tbody)),
      readout);
    const plot = makeFPlot(plotBox, 640, 280);
    let B, rows;
    const digits = () => Math.min(16, 4 + Math.ceil(rows.length * 0.31));
    const num = (x) => x.toFixed(digits());

    function start() {
      B = BIS[sel.value];
      rows = [{ a: B.a, b: B.b, m: null, fm: null }];
      render();
    }
    function step() {
      const r = rows[rows.length - 1];
      const m = (r.a + r.b) / 2;
      const fm = B.f(m);
      r.m = m; r.fm = fm;
      if (fm === 0) { rows.push({ a: m, b: m, m: null, fm: null }); return false; }
      const left = B.f(r.a) * fm < 0;
      const nxt = left ? { a: r.a, b: m } : { a: m, b: r.b };
      const stalled = nxt.a === r.a && nxt.b === r.b;
      rows.push(Object.assign(nxt, { m: null, fm: null }));
      return !stalled;
    }
    function render() {
      const r = rows[rows.length - 1];
      const n = rows.length - 1;
      tex(formula, `${B.tex},\\quad f(${B.a})=${fmt(B.f(B.a))},\\ f(${B.b})=${fmt(B.f(B.b))}\\ \\text{(opposite signs)}`, true);
      let x0 = B.a - 0.25, x1 = B.b + 0.25;
      if (zoomBox.checked && n > 0) { const w = Math.max(r.b - r.a, 1e-15); x0 = r.a - w; x1 = r.b + w; }
      const ys = [];
      for (let i = 0; i <= 60; i++) ys.push(B.f(x0 + ((x1 - x0) * i) / 60));
      let y0 = Math.min(0, ...ys), y1 = Math.max(0, ...ys);
      const pad = (y1 - y0) * 0.12 || 1; y0 -= pad; y1 += pad;
      plot.draw({ view: [x0, x1, y0, y1], window: { a: (r.a + r.b) / 2, d: (r.b - r.a) / 2 },
        curves: [{ f: B.f }], marks: rows.slice(-6, -1).map((q) => ({ x: q.m, y: q.fm })) });
      tbody.replaceChildren(...rows.slice(-12).map((q, k) => {
        const i = rows.length - Math.min(rows.length, 12) + k;
        return h('tr', null, h('td', { text: String(i) }), h('td', { text: num(q.a) }), h('td', { text: num(q.b) }),
          h('td', { text: q.m == null ? '' : num(q.m) }),
          h('td', { text: q.fm == null ? '' : q.fm > 0 ? '+' : q.fm < 0 ? '−' : '0' }),
          h('td', { text: (q.b - q.a).toExponential(2) }));
      }));
      const need = Math.ceil(Math.log2((B.b - B.a) / 1e-6));
      readout.innerHTML = `After $${n}$ steps the root lies in an interval of width $\\frac{${B.b - B.a}}{2^{${n}}}\\approx${fmt(r.b - r.a)}$. `
        + `Width below $10^{-6}$ needs $n\\ge\\log_2(10^{6})$, i.e. <b>${need} steps</b>. Each step = one evaluation of $f$ and one bit of the answer.`
        + (r.b - r.a < 1e-15 * Math.max(1, Math.abs(r.a)) ? ' <b>Now the interval cannot shrink any more:</b> $a$ and $b$ are neighbouring floating-point numbers.' : '');
      typeset(readout);
    }
    one.addEventListener('click', () => { step(); render(); });
    ten.addEventListener('click', () => { for (let i = 0; i < 10; i++) if (!step()) break; render(); });
    reset.addEventListener('click', start);
    sel.addEventListener('change', start);
    zoomBox.addEventListener('change', render);
    start();
  }

  // ------------------------------------------------------------ evt
  // Is the maximum / minimum attained? Closed vs open, continuous vs not.
  const EVTC = {
    closed: { label: 'x² on [−1, 2]', tex: 'f(x)=x^2\\ \\text{on}\\ [-1,2]', f: (x) => x * x, a: -1, b: 2,
      view: [-1.8, 2.8, -1, 5], dots: [[-1, 1], [2, 4]], max: [2, 4], min: [0, 0],
      note: 'Continuous on a closed, bounded interval: the maximum $4$ (at $x=2$) and the minimum $0$ (at $x=0$) are attained, as the EVT promises.' },
    open: { label: 'x on (0, 1)', tex: 'f(x)=x\\ \\text{on}\\ (0,1)', f: (x) => x, a: 0, b: 1,
      view: [-0.5, 1.5, -0.4, 1.4], holes: [[0, 0], [1, 1]], sup: 1, inf: 0,
      note: 'Values come arbitrarily close to $1$ and to $0$ but never reach them: $\\sup=1$, $\\inf=0$, <b>no max, no min</b>. The interval is not closed.' },
    recip: { label: '1/x on (0, 1]', tex: 'f(x)=\\dfrac1x\\ \\text{on}\\ (0,1]', f: (x) => 1 / x, a: 0, b: 1,
      view: [-0.3, 1.5, -1, 12], dots: [[1, 1]], vas: [0], min: [1, 1],
      note: 'The minimum $1$ is attained at $x=1$, but $f$ is <b>unbounded</b> near $0$: no maximum. The interval is not closed at $0$.' },
    jump: { label: 'a jump on [0, 2]', tex: 'f(x)=\\begin{cases}x & 0\\le x<1\\\\ x-\\tfrac32 & 1\\le x\\le2\\end{cases}',
      f: (x) => (x < 1 ? x : x - 1.5), a: 0, b: 2, breaks: [1],
      view: [-0.5, 2.5, -0.9, 1.4], dots: [[0, 0], [1, -0.5], [2, 0.5]], holes: [[1, 1]], sup: 1, min: [1, -0.5],
      note: 'Closed interval, not continuous: $\\sup f=1$ is approached as $x\\to1^-$ but never attained, so there is <b>no maximum</b>. (The minimum $-\\tfrac12$ is attained at $x=1$.)' },
  };
  function evt(root) {
    const keys = (root.dataset.cases || 'closed,open,recip,jump').split(',');
    const sel = h('select', { 'aria-label': 'Choose a case' },
      ...keys.map((k) => h('option', { value: k, text: EVTC[k].label })));
    const reveal = h('button', { type: 'button', text: 'Show max and min' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Does f attain a maximum and a minimum?' }),
      h('div', { class: 'controls' }, sel, reveal), formula, plotBox, readout);
    const plot = makeFPlot(plotBox, 640, 290);
    let shown = false;
    reveal.addEventListener('click', () => { shown = true; update(); });
    sel.addEventListener('change', () => { shown = false; update(); });

    function update() {
      const C = EVTC[sel.value];
      tex(formula, C.tex, true);
      const o = { view: C.view, curves: [{ f: C.f, from: C.a, to: C.b, breaks: C.breaks }], holes: C.holes, dots: C.dots, vas: C.vas };
      if (shown) {
        o.marks = [C.max, C.min].filter(Boolean).map(([x, y]) => ({ x, y }));
        o.hlines = [];
        if (C.sup != null && !C.max) o.hlines.push({ y: C.sup, label: `sup = ${fmt(C.sup)}, not attained` });
        if (C.inf != null && !C.min) o.hlines.push({ y: C.inf, label: `inf = ${fmt(C.inf)}, not attained` });
        readout.innerHTML = C.note;
      } else {
        readout.innerHTML = 'Is there a highest point on the graph? A lowest? Decide, then reveal.';
      }
      plot.draw(o);
      typeset(readout);
    }
    update();
  }

  // ============================================================ Session 4
  // Derivatives. DER: f, fp (exact f′; null where it does not exist), a,
  // view, hMax (largest |h| on the slider), breaks, rate (name of the quotient).
  const DER = {
    phone:  { label: 's(t) = 4.9t² at t = 1', tex: 's(t)=4.9\\,t^2,\\qquad a=1', f: (t) => 4.9 * t * t, fp: (t) => 9.8 * t,
      a: 1, view: [-0.3, 2.4, -3, 24], rate: 'average velocity (m/s)' },
    sq3:    { label: 'x² at a = 3', tex: 'f(x)=x^2,\\qquad a=3', f: (x) => x * x, fp: (x) => 2 * x, a: 3, view: [-0.5, 5, -3, 26] },
    recip2: { label: '1/x at a = 2', tex: 'f(x)=\\dfrac1x,\\qquad a=2', f: (x) => 1 / x, fp: (x) => -1 / (x * x), a: 2,
      view: [0, 4.5, -0.4, 2], breaks: [0] },
    sqrt4:  { label: '√x at a = 4', tex: 'f(x)=\\sqrt x,\\qquad a=4', f: (x) => Math.sqrt(x), fp: (x) => 0.5 / Math.sqrt(x), a: 4,
      view: [-0.5, 9, -0.5, 3.6], hMax: 4 },
    abs0:   { label: '|x| at a = 0', tex: 'f(x)=|x|,\\qquad a=0', f: Math.abs, fp: null, a: 0, view: [-2, 2, -0.6, 2.2] },
  };

  // y-range of f on [x0, x1], padded (for zoomed views)
  function yRange(f, x0, x1, n = 200) {
    const ys = [];
    for (let i = 0; i <= n; i++) { const y = f(x0 + ((x1 - x0) * i) / n); if (isFinite(y)) ys.push(y); }
    return ys.length ? range(ys) : [-1, 1];
  }

  // ------------------------------------------------------------ secant
  // Secant through P = (a, f(a)) and Q = (a + h, f(a + h)); shrink h.
  function secant(root) {
    const keys = (root.dataset.funs || 'phone,sq3,recip2,sqrt4,abs0').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: DER[k].label })));
    const kS = slider('shrink h', { min: 0, max: 100, value: 0 }, update);
    const left = h('input', { type: 'checkbox' });
    const zoom = h('input', { type: 'checkbox' });
    const tanB = h('button', { type: 'button', text: 'Show tangent' });
    const tabB = h('button', { type: 'button', text: 'Show table' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const tableBox = h('div', { class: 'tablewrap' });
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'From secant to tangent' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, kS.wrap,
        h('label', null, left, 'h < 0'), h('label', null, zoom, 'zoom on P'), tanB, tabB),
      formula, plotBox, tableBox, readout);
    const plot = makeFPlot(plotBox);
    let showTan = false;
    let showTab = false;
    sel.addEventListener('change', () => { showTan = false; showTab = false; kS.input.value = 0; update(); });
    left.addEventListener('change', update);
    zoom.addEventListener('change', update);
    tanB.addEventListener('click', () => { showTan = true; update(); });
    tabB.addEventListener('click', () => { showTab = !showTab; update(); });

    function update() {
      const D = DER[sel.value];
      const a = D.a;
      const fa = D.f(a);
      const mag = (D.hMax || 1) * Math.pow(10, -(+kS.input.value) / 25);
      const hh = left.checked ? -mag : mag;
      const fq = D.f(a + hh);
      const q = (fq - fa) / hh;
      kS.out.textContent = 'h = ' + fmt(hh);
      tex(formula, D.tex, true);
      let view = D.view;
      if (zoom.checked) {
        const w = 2.5 * mag;
        const [lo, hi] = yRange(D.f, a - w, a + w);
        view = [a - w, a + w, lo, hi];
      }
      const curves = [{ f: D.f, breaks: D.breaks }, { f: (x) => fa + q * (x - a), cls: 'secant' }];
      const fpa = D.fp ? D.fp(a) : null;
      if (showTan && fpa != null) curves.push({ f: (x) => fa + fpa * (x - a), cls: 'tangent' });
      plot.draw({ view, curves, marks: [{ x: a, y: fa }, { x: a + hh, y: fq }] });

      // run and rise of the secant
      const X = plot.X;
      const Y = plot.Y;
      const g = s('g', null, plot.svg);
      s('path', { d: `M${X(a).toFixed(1)} ${Y(fa).toFixed(1)} H${X(a + hh).toFixed(1)} V${Y(fq).toFixed(1)}`, class: 'rise' }, g);
      if (Math.abs(X(a + hh) - X(a)) > 26) {
        s('text', { x: (X(a) + X(a + hh)) / 2, y: Y(fa) + (fq >= fa ? 18 : -8), 'text-anchor': 'middle', class: 'rlabel' }, g).textContent = 'h';
      }
      if (Math.abs(Y(fq) - Y(fa)) > 26) {
        s('text', { x: X(a + hh) + (hh > 0 ? 6 : -6), y: (Y(fa) + Y(fq)) / 2 + 4, 'text-anchor': hh > 0 ? 'start' : 'end', class: 'rlabel' }, g)
          .textContent = 'f(a+h) − f(a)';
      }
      s('text', { x: X(a) + (hh > 0 ? -8 : 8), y: Y(fa) - 8, 'text-anchor': hh > 0 ? 'end' : 'start', class: 'rlabel p' }, g).textContent = 'P';
      s('text', { x: X(a + hh) + (hh > 0 ? 8 : -8), y: Y(fq) - 8, 'text-anchor': hh > 0 ? 'start' : 'end', class: 'rlabel p' }, g).textContent = 'Q';

      tableBox.replaceChildren();
      if (showTab) {
        const hs = [1, 0.1, 0.01, 0.001, -0.001, -0.01, -0.1, -1];
        tableBox.append(h('table', { class: 'vals' },
          h('thead', null, h('tr', null, h('th', { text: 'h' }), h('th', { text: 'f(a + h)' }),
            h('th', { text: D.rate || 'secant slope (f(a+h) − f(a))/h' }))),
          h('tbody', null, ...hs.map((t) => h('tr', null, h('td', { text: fmt(t) }), h('td', { text: fmt(D.f(a + t)) }),
            h('td', { text: fmt((D.f(a + t) - fa) / t) }))))));
      }
      let msg = `${D.rate ? 'Average velocity on the interval' : 'Slope of the secant PQ'}: (f(a+h) − f(a)) / h = ${fmt(q)}.`;
      if (showTan) {
        msg += fpa != null
          ? ` Tangent slope f′(${a}) = ${fmt(fpa)}; the secant is off by ${fmt(q - fpa)}.`
          : ' There is no tangent line: for every h > 0 the secant slope is 1, for every h < 0 it is −1. The one-sided limits differ.';
      } else {
        msg += ' Shrink h, from both sides. Which number do the slopes approach?';
      }
      readout.className = 'readout';
      readout.textContent = msg;
    }
    update();
  }

  // ------------------------------------------------------------ slopetrace
  // Move x along f; the slope of the tangent is plotted below as f′(x).
  const TRACE = {
    cubic: { label: 'x³ − 3x', tex: 'f(x)=x^3-3x', f: (x) => x * x * x - 3 * x, fp: (x) => 3 * x * x - 3,
      view: [-2.3, 2.3, -6, 6], fview: [-2.3, 2.3, -4.5, 13] },
    parab: { label: 'x²', tex: 'f(x)=x^2', f: (x) => x * x, fp: (x) => 2 * x, view: [-3, 3, -1, 9], fview: [-3, 3, -7, 7] },
    bump:  { label: '1/(1 + x²)', tex: 'f(x)=\\dfrac{1}{1+x^2}', f: (x) => 1 / (1 + x * x), fp: (x) => (-2 * x) / ((1 + x * x) ** 2),
      view: [-4, 4, -0.2, 1.2], fview: [-4, 4, -0.8, 0.8] },
    absx:  { label: '|x|', tex: 'f(x)=|x|', f: Math.abs, fp: (x) => (x > 0 ? 1 : x < 0 ? -1 : NaN),
      view: [-3, 3, -0.8, 3.2], fview: [-3, 3, -1.6, 1.6], fbreaks: [0], fholes: [[0, -1], [0, 1]] },
    sine:  { label: 'sin x (which function is f′?)', tex: 'f(x)=\\sin x', f: Math.sin, fp: Math.cos,
      view: [-6.5, 6.5, -1.5, 1.5], fview: [-6.5, 6.5, -1.5, 1.5] },
  };
  function slopetrace(root) {
    const keys = (root.dataset.funs || 'cubic,parab,bump,absx,sine').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: TRACE[k].label })));
    const xS = slider('x', { min: 0, max: 1, step: 0.01 }, update);
    const showB = h('button', { type: 'button', text: 'Show f′' });
    const formula = h('div', { class: 'formula' });
    const topBox = h('div');
    const botBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Slope of the tangent, plotted as a function' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, xS.wrap, showB),
      formula, topBox, h('div', { class: 'sublabel', text: 'below: the slope of the tangent at each x, i.e. f′(x)' }), botBox, readout);
    const top = makeFPlot(topBox, 640, 230);
    const bot = makeFPlot(botBox, 640, 200);
    let shown = false;
    showB.addEventListener('click', () => { shown = true; update(); });
    sel.addEventListener('change', reset);

    function reset() {
      const T = TRACE[sel.value];
      const [x0, x1] = T.view;
      xS.input.min = x0; xS.input.max = x1; xS.input.step = (x1 - x0) / 400;
      xS.input.value = x0 + (x1 - x0) * 0.04;
      shown = false;
      update();
    }

    function update() {
      const T = TRACE[sel.value];
      let x = +xS.input.value;
      if (Math.abs(x) < 1e-9) x = 0;
      const y = T.f(x);
      const m = T.fp(x);
      xS.out.textContent = fmt(x);
      tex(formula, T.tex, true);
      const curves = [{ f: T.f }];
      if (isFinite(m)) curves.push({ f: (t) => y + m * (t - x), cls: 'tangent' });
      top.draw({ view: T.view, curves, marks: [{ x, y }] });
      const bc = [];
      if (shown) bc.push({ f: T.fp, breaks: T.fbreaks, cls: 'faint' });
      bc.push({ f: T.fp, breaks: T.fbreaks, from: T.view[0], to: x, cls: 'trace' });
      bot.draw({ view: T.fview, curves: bc, marks: isFinite(m) ? [{ x, y: m }] : [],
        holes: shown || x > 0 ? T.fholes : [] });
      readout.className = 'readout';
      readout.textContent = isFinite(m)
        ? `At x = ${fmt(x)} the tangent has slope ${fmt(m)}${Math.abs(m) < 1e-9 ? ' (horizontal tangent)' : m > 0 ? ' (graph going up)' : ' (graph going down)'}. Move x and predict the next part of the lower graph.`
        : `At x = ${fmt(x)} the graph has a corner: no tangent, no value of f′.`;
    }
    reset();
  }

  // ------------------------------------------------------------ zoomlin
  // Zoom in on (a, f(a)): differentiable means "looks like a line up close".
  const ZOOM = {
    sq1:   { label: 'x² at a = 1', tex: 'f(x)=x^2,\\qquad a=1', f: (x) => x * x, a: 1, kind: 'smooth', fp: 2, w0: 2 },
    sin0:  { label: 'sin x at a = 0', tex: 'f(x)=\\sin x,\\qquad a=0', f: Math.sin, a: 0, kind: 'smooth', fp: 1, w0: 3,
      note: 'Its slope at $0$ is $\\lim_{h\\to0}\\frac{\\sin h}{h}=1$: the limit from Session 2.' },
    abs0:  { label: '|x| at a = 0', tex: 'f(x)=|x|,\\qquad a=0', f: Math.abs, a: 0, kind: 'corner', w0: 2 },
    cbrt0: { label: '∛x at a = 0', tex: 'f(x)=\\sqrt[3]{x},\\qquad a=0', f: Math.cbrt, a: 0, kind: 'vertical', w0: 2 },
    xsin:  { label: 'x·sin(1/x) at a = 0', tex: 'f(x)=x\\sin\\tfrac1x,\\ f(0)=0,\\qquad a=0', f: (x) => (x === 0 ? 0 : x * Math.sin(1 / x)),
      a: 0, kind: 'osc', w0: 0.5, bound: Math.abs },
    x2sin: { label: 'x²·sin(1/x) at a = 0', tex: 'f(x)=x^2\\sin\\tfrac1x,\\ f(0)=0,\\qquad a=0', f: (x) => (x === 0 ? 0 : x * x * Math.sin(1 / x)),
      a: 0, kind: 'smooth', fp: 0, w0: 0.5, bound: (x) => x * x,
      note: 'The wiggles shrink faster than the window: $\\left|\\frac{f(h)-f(0)}{h}\\right| = \\left|h\\sin\\frac1h\\right| \\le |h| \\to 0$, so $f\'(0)=0$.' },
  };
  function zoomlin(root) {
    const keys = (root.dataset.funs || 'sq1,sin0,abs0,cbrt0,xsin,x2sin').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: ZOOM[k].label })));
    const zS = slider('zoom', { min: 0, max: 100, value: 0 }, update);
    const tan = h('input', { type: 'checkbox' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const winNote = h('div', { class: 'sublabel' });
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Zoom in on the point' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, zS.wrap, h('label', null, tan, 'tangent line')),
      formula, plotBox, winNote, readout);
    const plot = makeFPlot(plotBox);
    sel.addEventListener('change', () => { zS.input.value = 0; update(); });
    tan.addEventListener('change', update);

    function update() {
      const Z = ZOOM[sel.value];
      const k = +zS.input.value;
      const mag = Math.pow(10, k / 20);
      const w = Z.w0 / mag;
      const a = Z.a;
      const fa = Z.f(a);
      zS.out.textContent = '×' + (mag < 10 ? mag.toFixed(1) : fmt(Math.round(mag)));
      tex(formula, Z.tex, true);
      // plot in window units: u = (x − a)/w, v = (f(x) − f(a))/w, so the
      // tick labels stay readable at any zoom and slopes are unchanged
      const r = 0.55;
      const rel = (g) => (u) => (g(a + u * w) - fa) / w;
      const curves = [];
      if (Z.bound) curves.push({ f: rel((x) => Z.bound(x) + fa), cls: 'bound' }, { f: rel((x) => fa - Z.bound(x)), cls: 'bound' });
      curves.push({ f: rel(Z.f), n: Z.kind === 'osc' || Z.bound ? 4000 : 1500 });
      if (tan.checked && Z.kind === 'smooth') curves.push({ f: (u) => Z.fp * u, cls: 'tangent' });
      plot.draw({ view: [-1, 1, -r, r], curves, dots: [[0, 0]], vas: tan.checked && Z.kind === 'vertical' ? [0] : [] });
      winNote.textContent = `Window centred at (${fmt(a)}, ${fmt(fa)}), half-width w = ${fmt(w)}. Axes are in units of w, so slopes are true slopes.`;
      const msgs = {
        smooth: `Zoomed ×${fmt(Math.round(mag))}: ${k < 40 ? 'keep zooming.' : `the graph is almost a straight line of slope ${Z.fp}. Differentiable, f′(${a}) = ${Z.fp}.`}`,
        corner: 'However far you zoom, the picture is the same V: slope −1 on the left, +1 on the right. No single tangent line: not differentiable at 0.',
        vertical: `${k < 30 ? 'Keep zooming.' : 'The graph straightens out, but into a vertical line: the slopes h^(−2/3) blow up. Vertical tangent, no derivative.'}`,
        osc: 'At every scale the graph keeps oscillating between the lines y = x and y = −x. The secant slopes sin(1/h) never settle: continuous at 0, not differentiable.',
      };
      readout.className = 'readout ' + (Z.kind === 'smooth' ? (k < 40 ? '' : 'good') : 'bad');
      readout.innerHTML = msgs[Z.kind] + (Z.note && (k >= 40 || Z.kind !== 'smooth') ? ' ' + Z.note : '');
      typeset(readout);
    }
    update();
  }

  // ------------------------------------------------------------ numdiff
  // Forward and central differences on a computer: error versus h.
  const ND = {
    cube: { label: 'x³ at a = 1 (exact f′ = 3)', tex: 'f(x)=x^3,\\ a=1,\\ f\'(1)=3', f: (x) => x * x * x, a: 1, exact: 3 },
    root: { label: '√x at a = 4 (exact f′ = 1/4)', tex: 'f(x)=\\sqrt x,\\ a=4,\\ f\'(4)=\\tfrac14', f: Math.sqrt, a: 4, exact: 0.25 },
  };
  function numdiff(root) {
    const keys = (root.dataset.funs || 'cube,root').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: ND[k].label })));
    const kS = slider('h = 10^−k, k', { min: 0, max: 16, step: 0.25, value: 2 }, update);
    const fw = h('input', { type: 'checkbox' });
    const ce = h('input', { type: 'checkbox' });
    fw.checked = true;
    [fw, ce].forEach((c) => c.addEventListener('change', update));
    sel.addEventListener('change', update);
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const tbody = h('tbody');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'How small should h be on a computer?' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, kS.wrap,
        h('label', { class: 'chip g0' }, fw, h('span', { class: 'sw' }), 'forward'),
        h('label', { class: 'chip g4' }, ce, h('span', { class: 'sw' }), 'central')),
      formula, plotBox,
      h('div', { class: 'sublabel', text: 'horizontal: k, where h = 10^−k · vertical: log₁₀ of the error |estimate − exact|' }),
      h('div', { class: 'tablewrap' }, h('table', { class: 'vals' },
        h('thead', null, h('tr', null, ...['h', 'forward (f(a+h) − f(a))/h', 'error', 'central (f(a+h) − f(a−h))/2h', 'error'].map((t) => h('th', { text: t })))),
        tbody)),
      readout);
    const plot = makeFPlot(plotBox, 640, 280);
    const fwd = (F, hh) => (F.f(F.a + hh) - F.f(F.a)) / hh;
    const cen = (F, hh) => (F.f(F.a + hh) - F.f(F.a - hh)) / (2 * hh);
    const lg = (e) => Math.max(-16.9, Math.log10(e || 1e-17));

    function best(F, method) {
      let bk = 0;
      let be = Infinity;
      for (let k = 0; k <= 16; k += 0.25) {
        const e = Math.abs(method(F, Math.pow(10, -k)) - F.exact);
        if (e < be) { be = e; bk = k; }
      }
      return [bk, be];
    }

    function update() {
      const F = ND[sel.value];
      const k = +kS.input.value;
      const hh = Math.pow(10, -k);
      kS.out.textContent = fmt(k);
      tex(formula, F.tex, true);
      const curves = [];
      const marks = [];
      if (fw.checked) {
        curves.push({ f: (t) => lg(Math.abs(fwd(F, Math.pow(10, -t)) - F.exact)), n: 640, cls: 'm-fw' });
        marks.push({ x: k, y: lg(Math.abs(fwd(F, hh) - F.exact)) });
      }
      if (ce.checked) {
        curves.push({ f: (t) => lg(Math.abs(cen(F, Math.pow(10, -t)) - F.exact)), n: 640, cls: 'm-ce' });
        marks.push({ x: k, y: lg(Math.abs(cen(F, hh) - F.exact)) });
      }
      plot.draw({ view: [0, 16, -17, 1], curves, marks });
      tbody.replaceChildren();
      for (const kk of [1, 2, 4, 6, 8, 10, 12, 14, 16]) {
        const t = Math.pow(10, -kk);
        const a1 = fwd(F, t);
        const a2 = cen(F, t);
        tbody.append(h('tr', { class: Math.abs(kk - k) < 0.5 ? 'cur' : null },
          h('td', { text: `1e-${kk}` }), h('td', { text: fmt(a1) }), h('td', { text: fmt(Math.abs(a1 - F.exact)) }),
          h('td', { text: fmt(a2) }), h('td', { text: fmt(Math.abs(a2 - F.exact)) })));
      }
      const [kf, ef] = best(F, fwd);
      const [kc, ec] = best(F, cen);
      readout.className = 'readout';
      readout.textContent = `Smaller h helps only up to a point. Best forward difference near h = 10^−${fmt(kf)} (error ≈ ${fmt(ef)}); `
        + `best central difference near h = 10^−${fmt(kc)} (error ≈ ${fmt(ec)}). Beyond that, f(a+h) − f(a) subtracts two almost equal `
        + 'floating-point numbers and rounding errors (about 10^−16 / h) take over. At h = 10^−16, 1 + h is exactly 1 in double precision.';
    }
    update();
  }

  // ------------------------------------------------------------ timer
  // Countdown for in-class activities: data-min="7".
  function timer(root) {
    const total = Math.round((+root.dataset.min || 5) * 60);
    let left = total;
    let id = 0;
    const disp = h('span', { class: 't-disp' });
    const go = h('button', { type: 'button', class: 'primary', text: 'Start' });
    const reset = h('button', { type: 'button', text: 'Reset' });
    const show = () => {
      disp.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      root.classList.toggle('done', left === 0);
    };
    const stop = () => { clearInterval(id); id = 0; };
    go.addEventListener('click', () => {
      if (id) { stop(); go.textContent = 'Resume'; return; }
      if (!left) return;
      go.textContent = 'Pause';
      id = setInterval(() => {
        left = Math.max(0, left - 1);
        show();
        if (!left) { stop(); go.textContent = 'Time!'; }
      }, 1000);
    });
    reset.addEventListener('click', () => { stop(); left = total; go.textContent = 'Start'; show(); });
    root.classList.add('timer');
    root.append(h('span', { class: 't-label', text: root.dataset.label || 'Timer' }), disp, go, reset);
    show();
  }

  // ============================================================ Session 5
  // Differentiation rules. Expressions (typed by students or listed in data
  // attributes) are parsed into a tree; forward-mode automatic
  // differentiation then carries a pair (value, derivative) through the tree,
  // combining pairs with the sum, product, quotient and chain rules.
  const FN = {
    sin:  { f: Math.sin, d: Math.cos, tex: '\\sin', ut: '\\sin u', dt: '\\cos u' },
    cos:  { f: Math.cos, d: (u) => -Math.sin(u), tex: '\\cos', ut: '\\cos u', dt: '-\\sin u' },
    tan:  { f: Math.tan, d: (u) => 1 / Math.cos(u) ** 2, tex: '\\tan', ut: '\\tan u', dt: '\\sec^2 u' },
    sec:  { f: (u) => 1 / Math.cos(u), d: (u) => Math.sin(u) / Math.cos(u) ** 2, tex: '\\sec', ut: '\\sec u', dt: '\\sec u\\tan u' },
    csc:  { f: (u) => 1 / Math.sin(u), d: (u) => -Math.cos(u) / Math.sin(u) ** 2, tex: '\\csc', ut: '\\csc u', dt: '-\\csc u\\cot u' },
    cot:  { f: (u) => Math.cos(u) / Math.sin(u), d: (u) => -1 / Math.sin(u) ** 2, tex: '\\cot', ut: '\\cot u', dt: '-\\csc^2 u' },
    exp:  { f: Math.exp, d: Math.exp, tex: '\\exp', ut: 'e^u', dt: 'e^u' },
    ln:   { f: Math.log, d: (u) => 1 / u, tex: '\\ln', ut: '\\ln u', dt: '\\tfrac{1}{u}' },
    sqrt: { f: Math.sqrt, d: (u) => 0.5 / Math.sqrt(u), tex: '\\sqrt', ut: '\\sqrt u', dt: '\\tfrac{1}{2\\sqrt u}' },
    abs:  { f: Math.abs, d: (u) => (u === 0 ? NaN : Math.sign(u)), tex: '', ut: '|u|', dt: '\\operatorname{sgn} u' },
    // Session 6: inverse trigonometric functions (also typed asin, acos, atan)
    arcsin: { f: Math.asin, d: (u) => 1 / Math.sqrt(1 - u * u), tex: '\\arcsin', ut: '\\arcsin u', dt: '\\tfrac{1}{\\sqrt{1-u^2}}' },
    arccos: { f: Math.acos, d: (u) => -1 / Math.sqrt(1 - u * u), tex: '\\arccos', ut: '\\arccos u', dt: '-\\tfrac{1}{\\sqrt{1-u^2}}' },
    arctan: { f: Math.atan, d: (u) => 1 / (1 + u * u), tex: '\\arctan', ut: '\\arctan u', dt: '\\tfrac{1}{1+u^2}' },
  };
  const FN_ALIAS = { log: 'ln', asin: 'arcsin', acos: 'arccos', atan: 'arctan' };
  const NAMES = [...Object.keys(FN), ...Object.keys(FN_ALIAS), 'pi', 'x', 'e'].sort((a, b) => b.length - a.length);

  function tokenize(src) {
    const str = src.replace(/[−–]/g, '-').replace(/[·×]/g, '*').replace(/π/g, 'pi').replace(/\*\*/g, '^');
    const out = [];
    let i = 0;
    while (i < str.length) {
      const c = str[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.]/.test(c)) {
        const m = /^(\d+\.?\d*|\.\d+)/.exec(str.slice(i));
        if (!m) throw new Error(`Cannot read the number at “${str.slice(i, i + 6)}”.`);
        out.push({ t: 'num', v: parseFloat(m[1]) });
        i += m[1].length;
        continue;
      }
      if (/[A-Za-z]/.test(c)) {
        const word = /^[A-Za-z]+/.exec(str.slice(i))[0];
        let j = 0;
        while (j < word.length) {
          const name = NAMES.find((n) => word.startsWith(n, j));
          if (!name) throw new Error(`Unknown name “${word.slice(j)}”. Use x, e, pi and ${Object.keys(FN).join(', ')}.`);
          out.push({ t: 'name', v: name });
          j += name.length;
        }
        i += word.length;
        continue;
      }
      if ('+-*/^()'.includes(c)) { out.push({ t: c }); i++; continue; }
      throw new Error(`Unexpected character “${c}”.`);
    }
    if (!out.length) throw new Error('Type an expression in x.');
    return out;
  }

  // Grammar: expr = term {(+|−) term}; term = unary {(*|/|implicit) unary};
  // unary = −unary | power; power = atom [^ unary]; atom = number | x | e | pi
  // | (expr) | fn(expr) | fn power. So 2x sin x = 2·x·sin(x), sin x^2 =
  // sin(x²), sin(x)^2 = (sin x)², −x^2 = −(x²), e^-x = e^(−x).
  function parseExpr(src) {
    const T = tokenize(src);
    let p = 0;
    const eat = (t) => (T[p] && T[p].t === t ? (p++, true) : false);
    const startsAtom = () => T[p] && (T[p].t === 'num' || T[p].t === 'name' || T[p].t === '(');
    const show = (tk) => (tk.t === 'num' || tk.t === 'name' ? tk.v : tk.t);
    function expr() {
      let a = term();
      for (;;) {
        if (eat('+')) a = { k: 'bin', op: '+', a, b: term() };
        else if (eat('-')) a = { k: 'bin', op: '-', a, b: term() };
        else return a;
      }
    }
    function term() {
      let a = unary();
      for (;;) {
        if (eat('*')) a = { k: 'bin', op: '*', a, b: unary() };
        else if (eat('/')) a = { k: 'bin', op: '/', a, b: unary() };
        else if (startsAtom()) a = { k: 'bin', op: '*', a, b: power() };
        else return a;
      }
    }
    function unary() {
      if (eat('-')) return { k: 'neg', a: unary() };
      if (eat('+')) return unary();
      return power();
    }
    function power() {
      const base = atom();
      return eat('^') ? { k: 'bin', op: '^', a: base, b: unary() } : base;
    }
    function closing(e) {
      if (!eat(')')) throw new Error('Missing “)”.');
      return e;
    }
    function atom() {
      const tk = T[p++];
      if (!tk) throw new Error('The expression ends too early.');
      if (tk.t === 'num') return { k: 'num', v: tk.v };
      if (tk.t === '(') return closing(expr());
      if (tk.t !== 'name') throw new Error(`Unexpected “${show(tk)}”.`);
      if (tk.v === 'x') return { k: 'x' };
      if (tk.v === 'pi') return { k: 'const', name: 'pi', v: Math.PI };
      if (tk.v === 'e') return { k: 'const', name: 'e', v: Math.E };
      const name = FN_ALIAS[tk.v] || tk.v;
      if (eat('(')) return { k: 'fn', name, a: closing(expr()) };
      return { k: 'fn', name, a: power() };
    }
    const tree = expr();
    if (p < T.length) throw new Error(`Unexpected “${show(T[p])}”.`);
    return tree;
  }

  const hasX = (n) => n.k === 'x' || (!!n.a && hasX(n.a)) || (!!n.b && hasX(n.b));

  // [value, derivative] at x: forward-mode automatic differentiation
  function dual(n, x) {
    switch (n.k) {
      case 'num': case 'const': return [n.v, 0];
      case 'x': return [x, 1];
      case 'neg': { const [u, du] = dual(n.a, x); return [-u, -du]; }
      case 'fn': { const [u, du] = dual(n.a, x); const F = FN[n.name]; return [F.f(u), du === 0 ? 0 : F.d(u) * du]; }
      default: {
        const [u, du] = dual(n.a, x);
        const [w, dw] = dual(n.b, x);
        switch (n.op) {
          case '+': return [u + w, du + dw];
          case '-': return [u - w, du - dw];
          case '*': return [u * w, du * w + u * dw];
          case '/': return [u / w, (du * w - u * dw) / (w * w)];
          default: {
            const v = Math.pow(u, w);
            if (!hasX(n.b)) return [v, du === 0 ? 0 : w * Math.pow(u, w - 1) * du];
            if (!hasX(n.a)) return [v, v * Math.log(u) * dw];
            return [v, v * (dw * Math.log(u) + (w * du) / u)];
          }
        }
      }
    }
  }

  const isSum = (c) => c.k === 'bin' && (c.op === '+' || c.op === '-');
  const numTex = (v) => (Number.isInteger(v) ? String(v) : String(+v.toPrecision(6)));
  function toTex(n) {
    const par = (c) => `\\left(${toTex(c)}\\right)`;
    switch (n.k) {
      case 'num': return numTex(n.v);
      case 'const': return n.name === 'pi' ? '\\pi' : 'e';
      case 'x': return 'x';
      case 'neg': return '-' + (isSum(n.a) ? par(n.a) : toTex(n.a));
      case 'fn': {
        if (n.name === 'sqrt') return `\\sqrt{${toTex(n.a)}}`;
        if (n.name === 'abs') return `\\left|${toTex(n.a)}\\right|`;
        if (n.name === 'exp') return `e^{${toTex(n.a)}}`;
        const simple = n.a.k === 'x' || n.a.k === 'const' || (n.a.k === 'num' && n.a.v >= 0);
        return FN[n.name].tex + (simple ? ' ' + toTex(n.a) : par(n.a));
      }
      default: break;
    }
    const { op, a, b } = n;
    if (op === '+') return `${toTex(a)} + ${toTex(b)}`;
    if (op === '-') return `${toTex(a)} - ${isSum(b) || b.k === 'neg' ? par(b) : toTex(b)}`;
    if (op === '/') return `\\frac{${toTex(a)}}{${toTex(b)}}`;
    if (op === '^') {
      const atomic = a.k === 'x' || a.k === 'const' || (a.k === 'num' && a.v >= 0);
      return `${atomic ? toTex(a) : par(a)}^{${toTex(b)}}`;
    }
    const L = isSum(a) ? par(a) : toTex(a);
    const R = isSum(b) || b.k === 'neg' ? par(b) : toTex(b);
    // juxtapose (2x, x^2 sin x) unless the right factor starts with a digit
    const startsNum = (c) => c.k === 'num' || (c.k === 'bin' && c.op !== '/' && !isSum(c) && startsNum(c.a));
    return startsNum(b) && !(b.k === 'bin' && isSum(b)) ? `${L} \\cdot ${R}` : `${L} ${R}`;
  }

  const nf = (v) => (isFinite(v) ? String(+v.toPrecision(4)) : String(v));
  const nfp = (v) => (v < 0 ? `(${nf(v)})` : nf(v));

  // ------------------------------------------------------------ prodrect
  // Product rule as an area: a rectangle f(x) by g(x) grows by two strips
  // and a corner when x grows by Δx.
  const PROD = {
    sq:   { label: 'x · x (a square: x²)', f: (x) => x, g: (x) => x, fp: () => 1, gp: () => 1,
      ft: 'f(x) = x', gt: 'g(x) = x', xr: [0.5, 2], x0: 1.2 },
    cube: { label: 'x · x² (that is x³)', f: (x) => x, g: (x) => x * x, fp: () => 1, gp: (x) => 2 * x,
      ft: 'f(x) = x', gt: 'g(x) = x^2', xr: [0.5, 1.5], x0: 1.1 },
    gen:  { label: '(1 + x) · (1.5 + sin x)', f: (x) => 1 + x, g: (x) => 1.5 + Math.sin(x), fp: () => 1, gp: Math.cos,
      ft: 'f(x) = 1 + x', gt: 'g(x) = 1.5 + \\sin x', xr: [0.2, 1.1], x0: 0.6 },
  };
  function prodrect(root) {
    const keys = (root.dataset.funs || 'sq,cube,gen').split(',');
    const sel = h('select', { 'aria-label': 'Choose f and g' }, ...keys.map((k) => h('option', { value: k, text: PROD[k].label })));
    const xS = slider('x', { min: 0, max: 1, step: 0.01 }, update);
    const dS = slider('shrink Δx', { min: 0, max: 100, value: 0 }, update);
    const formula = h('div', { class: 'formula' });
    const fig = h('div');
    const tbody = h('tbody');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'The product rule as an area' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, xS.wrap, dS.wrap), formula, fig,
      h('div', { class: 'tablewrap' }, h('table', { class: 'vals' },
        h('thead', null, h('tr', null, ...['piece', 'area', 'area / Δx', 'as Δx → 0'].map((t) => h('th', { text: t })))), tbody)),
      readout);
    const W = 640;
    const H = 330;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img',
      'aria-label': 'Rectangle with sides f(x) and g(x), and the strips added when x grows' }, fig);
    sel.addEventListener('change', reset);

    function reset() {
      const P = PROD[sel.value];
      xS.input.min = P.xr[0];
      xS.input.max = P.xr[1];
      xS.input.step = (P.xr[1] - P.xr[0]) / 200;
      xS.input.value = P.x0;
      dS.input.value = 0;
      update();
    }

    function update() {
      const P = PROD[sel.value];
      const x = +xS.input.value;
      const dx = 0.5 * Math.pow(10, -(+dS.input.value) / 40);
      xS.out.textContent = fmt(x);
      dS.out.textContent = 'Δx = ' + fmt(+dx.toPrecision(3));
      const f = P.f(x);
      const g = P.g(x);
      const df = P.f(x + dx) - f;
      const dg = P.g(x + dx) - g;
      tex(formula, `${P.ft},\\qquad ${P.gt}`, true);

      const fMax = P.f(P.xr[1] + 0.5);
      const gMax = P.g(P.xr[1] + 0.5);
      const S = Math.min((W - 170) / fMax, (H - 70) / gMax);
      const ox = 70;
      const oy = H - 34;
      svg.replaceChildren();
      const R = (x0, y0, w, hh, cls) => s('rect', { x: ox + S * x0, y: oy - S * (y0 + hh), width: Math.max(0, S * w), height: Math.max(0, S * hh), class: cls }, svg);
      const T = (txt, X, Y, cls, anchor = 'middle') => {
        s('text', { x: X, y: Y, class: 'lab ' + (cls || ''), 'text-anchor': anchor }, svg).textContent = txt;
      };
      R(0, 0, f, g, 'pr-base');
      R(f, 0, df, g, 'pr-a');
      R(0, g, f, dg, 'pr-b');
      R(f, g, df, dg, 'pr-c');
      T('f(x)', ox + (S * f) / 2, oy + 22);
      T('g(x)', ox - 10, oy - (S * g) / 2 + 5, '', 'end');
      T('f · g', ox + (S * f) / 2, oy - (S * g) / 2 + 5, 'm');
      if (S * df > 24) T('Δf', ox + S * (f + df / 2), oy + 22, 'a');
      if (S * dg > 16) T('Δg', ox - 10, oy - S * (g + dg / 2) + 5, 'b', 'end');
      if (S * df > 64) T('g · Δf', ox + S * (f + df / 2), oy - (S * g) / 2 + 5, 'a');
      if (S * dg > 22) T('f · Δg', ox + (S * f) / 2, oy - S * (g + dg / 2) + 5, 'b');
      if (S * df > 64 && S * dg > 22) T('Δf·Δg', ox + S * (f + df / 2), oy - S * (g + dg / 2) + 5, 'c');

      const fp = P.fp(x);
      const gp = P.gp(x);
      const sw = (c) => h('span', { class: 'swatch ' + c });
      const rows = [
        [sw('a'), 'g · Δf', g * df, `g·f′ = ${fmt(+(g * fp).toPrecision(5))}`],
        [sw('b'), 'f · Δg', f * dg, `f·g′ = ${fmt(+(f * gp).toPrecision(5))}`],
        [sw('c'), 'Δf · Δg', df * dg, '0'],
        [null, 'total Δ(fg)', g * df + f * dg + df * dg, `(fg)′ = ${fmt(+(g * fp + f * gp).toPrecision(5))}`],
      ];
      tbody.replaceChildren(...rows.map(([c, name, v, lim]) => h('tr', null,
        h('td', null, c, name), h('td', { text: fmt(+v.toPrecision(5)) }), h('td', { text: fmt(+(v / dx).toPrecision(5)) }),
        h('td', { text: lim }))));
      const share = (100 * df * dg) / (g * df + f * dg + df * dg);
      readout.className = 'readout' + (+dS.input.value > 70 ? ' good' : '');
      readout.textContent = `The corner is ${share.toFixed(share < 1 ? 2 : 1)}% of the new area. `
        + (+dS.input.value > 70
          ? 'Divided by Δx it still goes to 0: only the two strips survive, so (fg)′ = f′g + fg′.'
          : 'Shrink Δx: which pieces survive after dividing by Δx?');
    }
    reset();
  }

  // ------------------------------------------------------------ chainlines
  // Chain rule on three number lines: x → u = g(x) → y = f(u). A small
  // interval is stretched by g′, then by f′: the stretch factors multiply.
  const CHAIN = {
    lin:    { label: 'u = 2x + 1, y = 3u (two straight lines)', g: (x) => 2 * x + 1, gp: () => 2, f: (u) => 3 * u, fp: () => 3,
      gt: 'u = g(x) = 2x + 1', ft: 'y = f(u) = 3u', xr: [0, 2], ur: [0, 6], yr: [0, 18], x0: 0.8 },
    sinsq:  { label: 'y = sin(x²)', g: (x) => x * x, gp: (x) => 2 * x, f: Math.sin, fp: Math.cos,
      gt: 'u = g(x) = x^2', ft: 'y = f(u) = \\sin u', xr: [0, 2], ur: [0, 4], yr: [-1, 1], x0: 1.2 },
    cube:   { label: 'y = (x² + 1)³', g: (x) => x * x + 1, gp: (x) => 2 * x, f: (u) => u * u * u, fp: (u) => 3 * u * u,
      gt: 'u = g(x) = x^2 + 1', ft: 'y = f(u) = u^3', xr: [0, 1.5], ur: [0, 3.5], yr: [0, 40], x0: 0.6 },
    expsin: { label: 'y = e^(sin x)', g: Math.sin, gp: Math.cos, f: Math.exp, fp: Math.exp,
      gt: 'u = g(x) = \\sin x', ft: 'y = f(u) = e^u', xr: [0, 3.2], ur: [-1, 1], yr: [0, 3], x0: 1 },
  };
  function chainlines(root) {
    const keys = (root.dataset.funs || 'lin,sinsq,cube,expsin').split(',');
    const sel = h('select', { 'aria-label': 'Choose a composition' }, ...keys.map((k) => h('option', { value: k, text: CHAIN[k].label })));
    const xS = slider('x', { min: 0, max: 1, step: 0.01 }, update);
    const dS = slider('shrink Δx', { min: 0, max: 100, value: 0 }, update);
    const formula = h('div', { class: 'formula' });
    const fig = h('div');
    const tbody = h('tbody');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'The chain rule: stretch factors multiply' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, xS.wrap, dS.wrap), formula, fig,
      h('div', { class: 'tablewrap' }, h('table', { class: 'vals' },
        h('thead', null, h('tr', null, ...['stretch', 'measured', 'derivative'].map((t) => h('th', { text: t })))), tbody)),
      readout);
    const W = 640;
    const H = 290;
    const LY = [52, 147, 242];
    const L = 120;
    const Rr = 620;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img',
      'aria-label': 'Three number lines for x, u and y, with a small interval and its images' }, fig);
    sel.addEventListener('change', reset);

    function reset() {
      const C = CHAIN[sel.value];
      xS.input.min = C.xr[0];
      xS.input.max = C.xr[1] - 0.5;
      xS.input.step = (C.xr[1] - 0.5 - C.xr[0]) / 200;
      xS.input.value = C.x0;
      dS.input.value = 0;
      update();
    }

    function update() {
      const C = CHAIN[sel.value];
      const x = +xS.input.value;
      const dx = 0.5 * Math.pow(10, -(+dS.input.value) * 1.4 / 100);
      xS.out.textContent = fmt(x);
      dS.out.textContent = 'Δx = ' + fmt(+dx.toPrecision(3));
      tex(formula, `${C.gt},\\qquad ${C.ft}`, true);
      const u0 = C.g(x);
      const u1 = C.g(x + dx);
      const y0 = C.f(u0);
      const y1 = C.f(u1);
      const rngs = [C.xr, C.ur, C.yr];
      const ends = [[x, x + dx], [u0, u1], [y0, y1]];
      const M = (v, r) => L + ((v - r[0]) / (r[1] - r[0])) * (Rr - L);
      svg.replaceChildren();
      ['x', 'u', 'y'].forEach((nm, i) => {
        s('line', { x1: L, x2: Rr, y1: LY[i], y2: LY[i], class: 'ch-axis' }, svg);
        for (const t of ticks(rngs[i][0], rngs[i][1], 6)) {
          s('line', { x1: M(t, rngs[i]), x2: M(t, rngs[i]), y1: LY[i] - 4, y2: LY[i] + 4, class: 'ch-axis' }, svg);
          s('text', { x: M(t, rngs[i]), y: LY[i] + 21, 'text-anchor': 'middle', class: 'tick' }, svg).textContent = fmt(t);
        }
        s('text', { x: 20, y: LY[i] + 6, class: 'lab big' }, svg).textContent = nm;
      });
      for (let i = 0; i < 2; i++) {
        const [a0, a1] = ends[i].map((v) => M(v, rngs[i]));
        const [b0, b1] = ends[i + 1].map((v) => M(v, rngs[i + 1]));
        s('polygon', { points: `${a0},${LY[i]} ${a1},${LY[i]} ${b1},${LY[i + 1]} ${b0},${LY[i + 1]}`, class: 'ch-fun' }, svg);
        s('line', { x1: a0, y1: LY[i], x2: b0, y2: LY[i + 1], class: 'ch-ray' }, svg);
      }
      ['Δx', 'Δu', 'Δy'].forEach((nm, i) => {
        const [a0, a1] = ends[i].map((v) => M(v, rngs[i]));
        s('line', { x1: a0, x2: a1, y1: LY[i], y2: LY[i], class: 'ch-seg' }, svg);
        s('circle', { cx: a0, cy: LY[i], r: 4.5, class: 'ch-start' }, svg);
        s('circle', { cx: a1, cy: LY[i], r: 4.5, class: 'ch-end' }, svg);
        s('text', { x: (a0 + a1) / 2, y: LY[i] - 12, 'text-anchor': 'middle', class: 'lab v' }, svg).textContent = nm;
      });
      const du = u1 - u0;
      const dy = y1 - y0;
      const gp = C.gp(x);
      const fp = C.fp(u0);
      const r = (v) => fmt(+v.toPrecision(4));
      tbody.replaceChildren(
        h('tr', null, h('td', { text: 'x-line → u-line' }), h('td', { text: `Δu/Δx = ${r(du / dx)}` }), h('td', { text: `g′(x) = ${r(gp)}` })),
        h('tr', null, h('td', { text: 'u-line → y-line' }), h('td', { text: `Δy/Δu = ${du === 0 ? '—' : r(dy / du)}` }), h('td', { text: `f′(u) = f′(g(x)) = ${r(fp)}` })),
        h('tr', { class: 'cur' }, h('td', { text: 'x-line → y-line' }), h('td', { text: `Δy/Δx = ${r(dy / dx)}` }), h('td', { text: `f′(g(x))·g′(x) = ${r(fp * gp)}` })),
      );
      const flips = [gp < 0, fp < 0].filter(Boolean).length;
      readout.className = 'readout' + (+dS.input.value > 70 ? ' good' : '');
      readout.textContent = 'Δy/Δx = (Δy/Δu)·(Δu/Δx) exactly, for every Δx (when Δu ≠ 0). Shrink Δx: each factor tends to a derivative.'
        + (flips ? ` A negative factor flips the interval (the hollow end dot jumps to the left side): ${flips === 1 ? 'one flip' : 'two flips cancel'}.` : '');
    }
    reset();
  }

  // ------------------------------------------------------------ expbase
  // (b^x)′ = L(b)·b^x with L(b) the slope at 0; e is the base with L = 1.
  function expbase(root) {
    const bS = slider('base b', { min: 1.2, max: 4, step: 'any', value: 2 }, update);
    const xS = slider('point x₀', { min: -1.5, max: 1.8, step: 0.01, value: 1 }, update);
    const der = h('input', { type: 'checkbox' });
    der.addEventListener('change', update);
    const curveB = h('button', { type: 'button', text: 'Plot L(b) against b' });
    const eB = h('button', { type: 'button', text: 'Try b = e' });
    const formula = h('div', { class: 'formula' });
    const topBox = h('div');
    const botBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Exponentials: the derivative is proportional to the function' }),
      h('div', { class: 'controls' }, bS.wrap, xS.wrap, h('label', null, der, 'graph of f′'), curveB, eB), formula, topBox,
      h('div', { class: 'sublabel', text: 'below: the slope at 0, L(b) = lim (bʰ − 1)/h, against the base b' }), botBox, readout);
    const top = makeFPlot(topBox, 640, 250);
    const bot = makeFPlot(botBox, 640, 180);
    const Lb = (b) => (Math.pow(b, 1e-6) - Math.pow(b, -1e-6)) / 2e-6;
    let curve = false;
    curveB.addEventListener('click', () => { curve = true; update(); });
    eB.addEventListener('click', () => { bS.input.value = Math.E; update(); });

    function update() {
      const b = +bS.input.value;
      const x0 = +xS.input.value;
      const L = Lb(b);
      const f0 = Math.pow(b, x0);
      bS.out.textContent = b.toFixed(3);
      xS.out.textContent = fmt(x0);
      tex(formula, `f(x) = ${b.toFixed(3)}^{\\,x}`, true);
      const curves = [{ f: (t) => Math.pow(b, t) }];
      if (der.checked) curves.push({ f: (t) => L * Math.pow(b, t), cls: 'm-ce' });
      curves.push({ f: (t) => 1 + L * t, cls: 'tangent' }, { f: (t) => f0 + L * f0 * (t - x0), cls: 'secant' });
      top.draw({ view: [-2, 2.2, -0.5, 7], curves, marks: [{ x: 0, y: 1 }, { x: x0, y: f0 }] });
      bot.draw({ view: [1, 4.2, -0.2, 1.6], curves: curve ? [{ f: Lb, from: 1.001 }] : [],
        hlines: [{ y: 1, label: 'slope 1' }], marks: [{ x: b, y: L }] });
      const isE = Math.abs(L - 1) < 0.003;
      readout.className = 'readout' + (isE ? ' good' : '');
      readout.innerHTML = `Slope at $0$: $L(b) \\approx ${L.toFixed(4)}$. At $x_0 = ${fmt(x0)}$: $f(x_0) = ${f0.toFixed(3)}$, `
        + `$f'(x_0) = ${(L * f0).toFixed(3)}$, ratio $f'(x_0)/f(x_0) = ${L.toFixed(4)}$, the same number. `
        + (isE ? '<b>This base is $e \\approx 2.718$: the slope at $0$ is $1$, so $(e^x)\' = e^x$.</b>'
          : 'Which base gives slope exactly $1$ at $0$?')
        + (curve ? ' The curve $L(b)$ is $\\ln b$ (proof with the chain rule, §05).' : '');
      typeset(readout);
    }
    update();
  }

  // ------------------------------------------------------------ sinnudge
  // Nudge the angle on the unit circle: the small triangle is similar to
  // the big one, so Δ(sin θ) ≈ cos θ·Δθ and Δ(cos θ) ≈ −sin θ·Δθ.
  function sinnudge(root) {
    const tS = slider('angle θ', { min: 0, max: 6.28, step: 0.01, value: 0.7 }, update);
    const dS = slider('shrink Δθ', { min: 0, max: 100, value: 0 }, update);
    const fig = h('div');
    const tbody = h('tbody');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Nudge the angle: how much do sin and cos change?' }),
      h('div', { class: 'controls' }, tS.wrap, dS.wrap), fig,
      h('div', { class: 'tablewrap' }, h('table', { class: 'vals' },
        h('thead', null, h('tr', null, ...['ratio', 'measured', 'compare with'].map((t) => h('th', { text: t })))), tbody)),
      readout);
    const W = 640;
    const H = 320;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot', role: 'img',
      'aria-label': 'Unit circle with a small step of the angle and the magnified small triangle' }, fig);

    function update() {
      const th = +tS.input.value;
      const dth = 0.5 * Math.pow(10, -(+dS.input.value) / 50);
      tS.out.textContent = th.toFixed(2);
      dS.out.textContent = 'Δθ = ' + fmt(+dth.toPrecision(3));
      const P = [Math.cos(th), Math.sin(th)];
      const Q = [Math.cos(th + dth), Math.sin(th + dth)];
      const Cn = [Q[0], P[1]];
      svg.replaceChildren();
      // big circle
      const cx = 165;
      const cy = 160;
      const R = 130;
      const B = ([u, v]) => [cx + R * u, cy - R * v];
      const pt = (p) => p.map((c) => c.toFixed(1)).join(',');
      s('line', { x1: cx - R - 18, x2: cx + R + 18, y1: cy, y2: cy, class: 'ch-axis' }, svg);
      s('line', { x1: cx, x2: cx, y1: cy - R - 18, y2: cy + R + 18, class: 'ch-axis' }, svg);
      s('circle', { cx, cy, r: R, class: 'circ' }, svg);
      s('line', { x1: cx, y1: cy, x2: B(P)[0], y2: B(P)[1], class: 'rad' }, svg);
      s('line', { x1: cx, y1: cy, x2: B([P[0], 0])[0], y2: cy, class: 'seg-cos' }, svg);
      s('line', { x1: B([P[0], 0])[0], y1: cy, x2: B(P)[0], y2: B(P)[1], class: 'seg-sin' }, svg);
      s('polygon', { points: [P, Cn, Q].map((p) => pt(B(p))).join(' '), class: 'tri' }, svg);
      s('path', { d: `M${pt(B(P))} A${R} ${R} 0 0 0 ${pt(B(Q))}`, class: 'arc' }, svg);
      s('circle', { cx: B(P)[0], cy: B(P)[1], r: 4.5, class: 'ch-start' }, svg);
      s('circle', { cx: B(Q)[0], cy: B(Q)[1], r: 4.5, class: 'ch-end' }, svg);
      s('text', { x: cx + R * 0.55 * Math.cos(th / 2), y: cy - R * 0.55 * Math.sin(th / 2) + 5, class: 'lab m', 'text-anchor': 'middle' }, svg).textContent = 'θ';
      s('text', { x: B([P[0], 0])[0] + (P[0] >= 0 ? 6 : -6), y: cy - (R * P[1]) / 2 + 5, class: 'lab a', 'text-anchor': P[0] >= 0 ? 'start' : 'end' }, svg).textContent = 'sin θ';
      s('text', { x: cx + (R * P[0]) / 2, y: cy + (P[1] >= 0 ? 20 : -10), class: 'lab acc', 'text-anchor': 'middle' }, svg).textContent = 'cos θ';
      // lens around the small triangle
      const mid = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2];
      const chord = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      const lensR = Math.max(10, R * chord * 0.75);
      s('circle', { cx: B(mid)[0], cy: B(mid)[1], r: lensR, class: 'lens' }, svg);
      // magnified inset
      const ix = 345;
      const iy = 14;
      const iw = 285;
      const ih = 292;
      s('rect', { x: ix, y: iy, width: iw, height: ih, rx: 10, class: 'inset' }, svg);
      s('text', { x: ix + 10, y: iy + 22, class: 'lab m' }, svg).textContent = `magnified ×${fmt(Math.round(170 / (R * chord)))}`;
      const k = 170 / chord;
      const icx = ix + iw / 2;
      const icy = iy + ih / 2 + 8;
      const I = ([u, v]) => [icx + k * (u - mid[0]), icy - k * (v - mid[1])];
      s('polygon', { points: [P, Cn, Q].map((p) => pt(I(p))).join(' '), class: 'tri' }, svg);
      s('path', { d: `M${pt(I(P))} A${k} ${k} 0 0 0 ${pt(I(Q))}`, class: 'arc' }, svg);
      s('circle', { cx: I(P)[0], cy: I(P)[1], r: 4.5, class: 'ch-start' }, svg);
      s('circle', { cx: I(Q)[0], cy: I(Q)[1], r: 4.5, class: 'ch-end' }, svg);
      const lab = (txt, [X, Y], cls, anchor) => {
        s('text', { x: X, y: Y, class: 'lab ' + cls, 'text-anchor': anchor || 'middle' }, svg).textContent = txt;
      };
      const iP = I(P);
      const iQ = I(Q);
      const iC = I(Cn);
      const right = iQ[0] >= iP[0] ? -1 : 1; // which side the vertical leg lies on, seen from P
      lab('Δ(sin θ)', [iC[0] + (right < 0 ? 8 : -8), (iC[1] + iQ[1]) / 2 + 5], 'a', right < 0 ? 'start' : 'end');
      lab('Δ(cos θ)', [(iP[0] + iC[0]) / 2, iC[1] + (iQ[1] < iC[1] ? 22 : -10)], 'acc');
      const nx = -(iQ[1] - iP[1]);
      const ny = iQ[0] - iP[0];
      const nl = Math.hypot(nx, ny) || 1;
      const sgn = (nx * (iC[0] - iP[0]) + ny * (iC[1] - iP[1])) > 0 ? -1 : 1;
      lab('Δθ', [(iP[0] + iQ[0]) / 2 + (sgn * 26 * nx) / nl, (iP[1] + iQ[1]) / 2 + (sgn * 26 * ny) / nl + 5], 'v');
      if (th > 0.15 && th < 1.45) lab('θ', [iQ[0] + 0.28 * (iC[0] - iQ[0]) + 0.28 * (iP[0] - iQ[0]) * 0.5, iQ[1] + 0.3 * (iC[1] - iQ[1]) + 6], 'm');

      const dsin = Q[1] - P[1];
      const dcos = Q[0] - P[0];
      const r = (v) => fmt(+v.toPrecision(4));
      tbody.replaceChildren(
        h('tr', null, h('td', { text: 'Δ(sin θ) / Δθ' }), h('td', { text: r(dsin / dth) }), h('td', { text: `cos θ = ${r(Math.cos(th))}` })),
        h('tr', null, h('td', { text: 'Δ(cos θ) / Δθ' }), h('td', { text: r(dcos / dth) }), h('td', { text: `−sin θ = ${r(-Math.sin(th))}` })),
      );
      readout.className = 'readout' + (+dS.input.value > 70 ? ' good' : '');
      readout.textContent = 'The arc Δθ and the chord become indistinguishable. The small triangle has its hypotenuse perpendicular to the radius, '
        + 'so it is similar to the big triangle (angle θ at the moving point): vertical leg ≈ cos θ·Δθ, horizontal leg ≈ −sin θ·Δθ.';
    }
    update();
  }

  // ------------------------------------------------------------ derivcheck
  // Type f and your f′; the true f′ is computed by automatic differentiation
  // (never shown as a formula) and compared at many points.
  function derivcheck(root) {
    const fIn = h('input', { type: 'text', class: 'expr', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'f(x)',
      value: root.dataset.f || 'x^2 sin(x)' });
    const dIn = h('input', { type: 'text', class: 'expr', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'your derivative',
      value: root.dataset.df || '', placeholder: 'your f′(x), e.g. 2x sin(x) + x^2 cos(x)' });
    const lo = h('input', { type: 'number', class: 'numin', step: 'any', value: root.dataset.lo || -3, 'aria-label': 'x from' });
    const hi = h('input', { type: 'number', class: 'numin', step: 'any', value: root.dataset.hi || 3, 'aria-label': 'x to' });
    const checkB = h('button', { type: 'button', class: 'primary', text: 'Check' });
    const showB = h('button', { type: 'button', text: 'Show the true f′ graph' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Check your derivative' }),
      h('div', { class: 'dc-row' }, h('span', { class: 'dc-lab', text: 'f(x) =' }), fIn),
      h('div', { class: 'dc-row' }, h('span', { class: 'dc-lab', text: 'your f′(x) =' }), dIn),
      h('div', { class: 'controls' }, h('label', null, 'x from', lo), h('label', null, 'to', hi), checkB, showB),
      formula, plotBox,
      h('div', { class: 'sublabel', text: 'grey: f · blue: your f′ · green dashed: the true f′ (after “Show”)' }), readout);
    const plot = makeFPlot(plotBox, 640, 280);
    let showTrue = false;
    let checked = false;
    checkB.addEventListener('click', () => { checked = true; run(); });
    showB.addEventListener('click', () => { showTrue = !showTrue; showB.textContent = showTrue ? 'Hide the true f′ graph' : 'Show the true f′ graph'; run(); });
    [fIn, dIn, lo, hi].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { checked = true; run(); } }));
    fIn.addEventListener('input', () => { checked = false; });

    function fail(msg) {
      readout.className = 'readout bad';
      readout.textContent = msg;
    }

    function run() {
      let F;
      let D = null;
      try { F = parseExpr(fIn.value); } catch (e) { fail('f(x): ' + e.message); return; }
      if (dIn.value.trim()) {
        try { D = parseExpr(dIn.value); } catch (e) { fail('Your f′(x): ' + e.message); return; }
      }
      const a = +lo.value;
      const b = +hi.value;
      if (!(b > a)) { fail('Choose an interval with “from” smaller than “to”.'); return; }
      tex(formula, `f(x) = ${toTex(F)}` + (D ? `\\qquad\\text{your } f'(x) = ${toTex(D)}` : ''), true);
      const N = 401;
      const xs = Array.from({ length: N }, (_, i) => a + ((b - a) * i) / (N - 1));
      const tv = xs.map((x) => dual(F, x)[1]);
      const yv = D ? xs.map((x) => dual(D, x)[0]) : [];
      const fv = xs.map((x) => dual(F, x)[0]);
      const pool = [...tv, ...yv].filter(isFinite).sort((p, q) => p - q);
      let view;
      if (pool.length) {
        const lo2 = pool[Math.floor(pool.length * 0.03)];
        const hi2 = pool[Math.ceil(pool.length * 0.97) - 1];
        const [y0, y1] = range([lo2, hi2], [0]);
        view = [a, b, y0, y1];
      } else view = [a, b, -1, 1];
      const curves = [{ f: (x) => dual(F, x)[0], cls: 'faint' }];
      if (showTrue) curves.push({ f: (x) => dual(F, x)[1], cls: 'tangent' });
      if (D) curves.push({ f: (x) => dual(D, x)[0], cls: 'mine' });
      plot.draw({ view, curves });
      if (!checked) {
        readout.className = 'readout';
        readout.textContent = D ? 'Press Check (or Enter).' : 'Compute f′ by hand, type it in the second box, then press Check.';
        return;
      }
      if (!D) { fail('Type your derivative in the second box first.'); return; }
      let bad = -1;
      let used = 0;
      const ratios = [];
      for (let i = 0; i < N; i++) {
        if (!isFinite(tv[i]) || !isFinite(fv[i])) continue;
        used++;
        const ok = isFinite(yv[i]) && Math.abs(yv[i] - tv[i]) <= 1e-6 * (1 + Math.abs(tv[i]));
        if (Math.abs(tv[i]) > 1e-9 && isFinite(yv[i])) ratios.push(yv[i] / tv[i]);
        if (!ok && bad < 0) bad = i;
      }
      if (!used) { fail('f is not defined on this interval: choose another one.'); return; }
      if (bad < 0) {
        readout.className = 'readout good';
        readout.textContent = `✓ Your formula equals f′(x) at all ${used} test points in [${fmt(a)}, ${fmt(b)}].`;
        return;
      }
      const r0 = ratios[0];
      const constRatio = ratios.length > 10 && ratios.every((q) => Math.abs(q - r0) < 1e-6 * (1 + Math.abs(r0)));
      fail(`✗ Not the derivative: at x = ${fmt(+xs[bad].toPrecision(4))} your formula gives ${fmt(+yv[bad].toPrecision(6))}, but f′(x) = ${fmt(+tv[bad].toPrecision(6))}.`
        + (constRatio ? ` Your answer is ${fmt(+r0.toPrecision(4))} times the true one everywhere: a missing or extra constant factor (chain rule?).` : '')
        + ' Show the true f′ graph to compare the shapes.');
    }
    run();
  }

  // ------------------------------------------------------------ autodiff
  // Computation tree of an expression; step through the forward pass. Each
  // node gets (value, derivative) from its children by one rule.
  function layoutTree(rootN) {
    let leaves = 0;
    let depth = 0;
    const order = [];
    (function place(n, d) {
      n.depth = d;
      depth = Math.max(depth, d);
      const kids = [n.a, n.b].filter(Boolean);
      kids.forEach((c) => place(c, d + 1));
      n.slot = kids.length ? kids.reduce((t, c) => t + c.slot, 0) / kids.length : leaves++;
      order.push(n);
    })(rootN, 0);
    return { leaves, depth, order };
  }
  const OPLAB = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^' };
  const nodeLabel = (n) => (n.k === 'num' ? numTex(n.v) : n.k === 'const' ? (n.name === 'pi' ? 'π' : 'e')
    : n.k === 'x' ? 'x' : n.k === 'neg' ? '−( )' : n.k === 'fn' ? n.name : OPLAB[n.op]);

  function ruleTex(n, x) {
    const [v, d] = n.vd;
    const A = n.a && n.a.vd;
    const B = n.b && n.b.vd;
    switch (n.k) {
      case 'x': return `\\text{input: } x = ${nf(x)},\\quad x' = 1`;
      case 'num': case 'const': return `\\text{constant } ${toTex(n)} ${n.k === 'const' ? `\\approx ${nf(v)}` : ''}:\\quad \\text{derivative } 0`;
      case 'neg': return `(-u)' = -u' = ${nf(d)}`;
      case 'fn': {
        const F = FN[n.name];
        return `\\text{chain rule: } (${F.ut})' = ${F.dt}\\cdot u' = ${nfp(F.d(A[0]))}\\cdot ${nfp(A[1])} = ${nf(d)}`;
      }
      default: break;
    }
    switch (n.op) {
      case '+': return `\\text{sum rule: } (u + w)' = u' + w' = ${nf(A[1])} + ${nfp(B[1])} = ${nf(d)}`;
      case '-': return `\\text{difference: } (u - w)' = u' - w' = ${nf(A[1])} - ${nfp(B[1])} = ${nf(d)}`;
      case '*': return `\\text{product rule: } (uw)' = u'w + uw' = ${nfp(A[1])}\\cdot ${nfp(B[0])} + ${nfp(A[0])}\\cdot ${nfp(B[1])} = ${nf(d)}`;
      case '/': return `\\text{quotient rule: } \\Big(\\frac uw\\Big)' = \\frac{u'w - uw'}{w^2} = \\frac{${nfp(A[1])}\\cdot ${nfp(B[0])} - ${nfp(A[0])}\\cdot ${nfp(B[1])}}{${nfp(B[0])}^2} = ${nf(d)}`;
      default:
        if (!hasX(n.b)) return `\\text{power + chain: } (u^{c})' = c\\,u^{c-1}\\,u' = ${nfp(B[0])}\\cdot ${nfp(A[0])}^{${nf(B[0] - 1)}}\\cdot ${nfp(A[1])} = ${nf(d)}`;
        if (!hasX(n.a)) return `\\text{exponential + chain: } (b^{w})' = b^{w}\\ln b\\cdot w' = ${nf(v)}\\cdot \\ln ${nfp(A[0])}\\cdot ${nfp(B[1])} = ${nf(d)}`;
        return `\\text{logarithmic differentiation: } (u^{w})' = u^{w}\\Big(w'\\ln u + \\frac{w\\,u'}{u}\\Big) = ${nf(d)}`;
    }
  }

  function autodiff(root) {
    const exprs = (root.dataset.exprs || 'x^2 sin(x)|sin(x^2)|(x^2+1)^3|e^x/x|ln(x^2+1)').split('|');
    const sel = h('select', { 'aria-label': 'Choose an expression' },
      ...exprs.map((e) => h('option', { value: e, text: e })), h('option', { value: '', text: 'your own…' }));
    const own = h('input', { type: 'text', class: 'expr short', spellcheck: 'false', autocomplete: 'off', placeholder: 'e.g. x e^(-x^2)', 'aria-label': 'your expression' });
    const xIn = h('input', { type: 'number', class: 'numin', step: '0.1', value: root.dataset.x || 1, 'aria-label': 'x' });
    const back = h('button', { type: 'button', text: '‹ Back' });
    const next = h('button', { type: 'button', class: 'primary', text: 'Next ›' });
    const all = h('button', { type: 'button', text: 'All' });
    const count = h('span', { class: 'count' });
    const formula = h('div', { class: 'formula' });
    const fig = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'The rules as an algorithm: forward pass with (value, derivative)' }),
      h('div', { class: 'controls' }, sel, own, h('label', null, 'x =', xIn), back, next, all, count), formula, fig, readout);
    own.style.display = 'none';
    let tree = null;
    let order = [];
    let k = 0;
    let x = 1;
    let geom = null;
    sel.addEventListener('change', () => { own.style.display = sel.value ? 'none' : ''; build(); });
    own.addEventListener('keydown', (e) => { if (e.key === 'Enter') build(); });
    own.addEventListener('change', build);
    xIn.addEventListener('change', build);
    back.addEventListener('click', () => { k = Math.max(0, k - 1); draw(); });
    next.addEventListener('click', () => { k = Math.min(order.length, k + 1); draw(); });
    all.addEventListener('click', () => { k = order.length; draw(); });

    function build() {
      const src = sel.value || own.value;
      x = +xIn.value;
      try {
        tree = parseExpr(src);
      } catch (e) {
        tree = null;
        fig.replaceChildren();
        readout.className = 'readout bad';
        readout.textContent = (sel.value ? '' : 'Your expression: ') + e.message;
        return;
      }
      const L = layoutTree(tree);
      order = L.order;
      order.forEach((n) => { n.vd = dual(n, x); });
      geom = L;
      k = 0;
      tex(formula, `f(x) = ${toTex(tree)}`, true);
      draw();
    }

    function draw() {
      if (!tree) return;
      const W = 640;
      const rowH = 84;
      const H = (geom.depth + 1) * rowH + 14;
      const spacing = Math.min(150, (W - 20) / geom.leaves);
      const bw = Math.min(124, spacing - 10);
      const bh = 60;
      const x0 = (W - spacing * geom.leaves) / 2;
      const P = (n) => [x0 + (n.slot + 0.5) * spacing, 12 + n.depth * rowH];
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'plot ad', role: 'img', 'aria-label': 'Computation tree of the expression' });
      const done = new Set(order.slice(0, k));
      const cur = k ? order[k - 1] : null;
      for (const n of order) {
        for (const c of [n.a, n.b].filter(Boolean)) {
          const [px, py] = P(n);
          const [qx, qy] = P(c);
          s('line', { x1: qx, y1: qy, x2: px, y2: py + bh, class: 'ad-edge' + (n === cur ? ' hot' : done.has(c) ? ' on' : '') }, svg);
        }
      }
      const small = bw < 100;
      for (const n of order) {
        const [px, py] = P(n);
        const g = s('g', { class: 'ad-node' + (done.has(n) ? ' done' : '') + (n === cur ? ' cur' : '') }, svg);
        s('rect', { x: px - bw / 2, y: py, width: bw, height: bh, rx: 9 }, g);
        s('text', { x: px, y: py + 19, 'text-anchor': 'middle', class: 'ad-op' }, g).textContent = nodeLabel(n);
        if (done.has(n)) {
          s('text', { x: px, y: py + 37, 'text-anchor': 'middle', class: 'ad-v' + (small ? ' sm' : '') }, g).textContent = `v = ${nf(n.vd[0])}`;
          s('text', { x: px, y: py + 53, 'text-anchor': 'middle', class: 'ad-d' + (small ? ' sm' : '') }, g).textContent = `v′ = ${nf(n.vd[1])}`;
        }
      }
      fig.replaceChildren(svg);
      back.disabled = k === 0;
      next.disabled = k === order.length;
      count.textContent = `${k} / ${order.length}`;
      readout.className = 'readout' + (k === order.length ? ' good' : '');
      if (!k) {
        readout.innerHTML = `Evaluate at $x = ${nf(x)}$, from the leaves up. Each box will hold a pair: its value $v$ and its derivative $v'$ with respect to $x$. Press Next.`;
      } else {
        let msg = `$${ruleTex(cur, x)}$`;
        if (k === order.length) {
          const hh = 1e-5;
          const cd = (dual(tree, x + hh)[0] - dual(tree, x - hh)[0]) / (2 * hh);
          msg += `<br><b>Result:</b> $f(${nf(x)}) = ${nf(cur.vd[0])}$ and $f'(${nf(x)}) = ${nf(cur.vd[1])}$. `
            + `Check with a central difference ($h = 10^{-5}$): $${nf(cd)}$.`;
        }
        readout.innerHTML = msg;
      }
      typeset(readout);
    }
    build();
  }

  // ------------------------------------------------------------ progress bar
  function progressBar() {
    const bar = document.querySelector('.progress');
    if (!bar) return;
    const onScroll = () => {
      const d = document.documentElement;
      const p = d.scrollTop / Math.max(1, d.scrollHeight - d.clientHeight);
      bar.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`;
    };
    document.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // ------------------------------------------------------------------ boot
  // ============================================================ Session 6
  // Implicit curves, inverse functions, higher derivatives.

  // A view [x0, x1, y0, y1] with equal scales on both axes for a makeFPlot
  // of size W × H (margins as in makeFPlot), centred at (cx, cy).
  function eqView(cx, cy, yHalf, W, H) {
    const pw = W - 68;
    const ph = H - 42;
    const xHalf = (yHalf * pw) / ph;
    return [cx - xHalf, cx + xHalf, cy - yHalf, cy + yHalf];
  }

  // data coordinates of a pointer event on a makeFPlot
  function plotCoords(plot, view, ev) {
    const r = plot.svg.getBoundingClientRect();
    const vb = plot.svg.viewBox.baseVal;
    const px = ((ev.clientX - r.left) / r.width) * vb.width;
    const py = ((ev.clientY - r.top) / r.height) * vb.height;
    const [x0, x1, y0, y1] = view;
    return [x0 + ((px - plot.X(x0)) / (plot.X(x1) - plot.X(x0))) * (x1 - x0),
      y0 + ((py - plot.Y(y0)) / (plot.Y(y1) - plot.Y(y0))) * (y1 - y0)];
  }

  // ------------------------------------------------------------ implicit
  // A curve F(x, y) = 0 traced by a parameter t; move P along it, see the
  // tangent, record (x, y, slope) and look for the rule before it is shown.
  // gx, gy: the partial derivatives (used only to draw the tangent; the
  // formula is never shown until “Show the rule”).
  const IMPL = {
    circle: { label: 'circle x² + y² = 25', tex: 'x^2 + y^2 = 25', periodic: true, t: [0, 2 * Math.PI], t0: 0.93,
      P: (t) => [5 * Math.cos(t), 5 * Math.sin(t)], gx: (x) => 2 * x, gy: (x, y) => 2 * y, yHalf: 6.5,
      rule: '\\frac{dy}{dx} = -\\frac{x}{y}', rf: (x, y) => -x / y },
    ellipse: { label: 'tilted ellipse x² + xy + y² = 7', tex: 'x^2 + xy + y^2 = 7', periodic: true, t: [0, 2 * Math.PI], t0: 1.1,
      P: (t) => { const c = Math.cos(t); const s = Math.sin(t); const r = Math.sqrt(7 / (1 + c * s)); return [r * c, r * s]; },
      gx: (x, y) => 2 * x + y, gy: (x, y) => x + 2 * y, yHalf: 4.5,
      rule: '\\frac{dy}{dx} = -\\frac{2x + y}{x + 2y}', rf: (x, y) => -(2 * x + y) / (x + 2 * y) },
    folium: { label: 'folium of Descartes x³ + y³ = 6xy', tex: 'x^3 + y^3 = 6xy', t: [-Math.PI / 4 + 0.25, 3 * Math.PI / 4 - 0.25], t0: 0.785,
      P: (t) => { const c = Math.cos(t); const s = Math.sin(t); const r = (6 * c * s) / (c ** 3 + s ** 3); return [r * c, r * s]; },
      gx: (x, y) => 3 * x * x - 6 * y, gy: (x, y) => 3 * y * y - 6 * x, yHalf: 5.5,
      rule: '\\frac{dy}{dx} = \\frac{2y - x^2}{y^2 - 2x}', rf: (x, y) => (2 * y - x * x) / (y * y - 2 * x) },
  };
  function implicit(root) {
    const keys = (root.dataset.curves || 'circle,ellipse,folium').split(',');
    const sel = h('select', { 'aria-label': 'Choose a curve' }, ...keys.map((k) => h('option', { value: k, text: IMPL[k].label })));
    const tS = slider('move P', { min: 0, max: 1000, value: 0 }, () => { t = tAt(+tS.input.value); update(); });
    const local = h('input', { type: 'checkbox' });
    const recB = h('button', { type: 'button', class: 'primary', text: 'Record P' });
    const ruleB = h('button', { type: 'button', text: 'Show the rule' });
    const clearB = h('button', { type: 'button', text: 'Clear table' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const tableBox = h('div', { class: 'tablewrap' });
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'A curve that is not a graph: slopes of tangents' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, tS.wrap, h('label', null, local, 'show the piece that is a graph y(x)')),
      h('div', { class: 'controls' }, recB, ruleB, clearB),
      formula, plotBox, h('div', { class: 'sublabel', text: 'Drag the slider or click near the curve to move P.' }), readout, tableBox);
    const W = 640;
    const H = 400;
    const plot = makeFPlot(plotBox, W, H);
    let C;
    let t;
    let view;
    let rows = [];
    let showRule = false;
    const tAt = (v) => C.t[0] + ((C.t[1] - C.t[0]) * v) / 1000;
    const vAt = (tt) => Math.round((1000 * (tt - C.t[0])) / (C.t[1] - C.t[0]));
    function reset() {
      C = IMPL[sel.value];
      t = C.t0;
      tS.input.value = vAt(t);
      view = eqView(0, 0, C.yHalf, W, H);
      rows = [];
      showRule = false;
      ruleB.textContent = 'Show the rule';
      update();
    }
    sel.addEventListener('change', reset);
    local.addEventListener('change', update);
    recB.addEventListener('click', () => { const [x, y] = C.P(t); rows.push([x, y]); update(); });
    clearB.addEventListener('click', () => { rows = []; update(); });
    ruleB.addEventListener('click', () => { showRule = !showRule; ruleB.textContent = showRule ? 'Hide the rule' : 'Show the rule'; update(); });
    plot.svg.addEventListener('click', (ev) => {
      const [qx, qy] = plotCoords(plot, view, ev);
      let best = t;
      let bd = Infinity;
      for (let i = 0; i <= 2000; i++) {
        const tt = C.t[0] + ((C.t[1] - C.t[0]) * i) / 2000;
        const [x, y] = C.P(tt);
        const d = (x - qx) ** 2 + (y - qy) ** 2;
        if (d < bd) { bd = d; best = tt; }
      }
      t = best;
      tS.input.value = vAt(t);
      update();
    });
    const slopeAt = (x, y) => -C.gx(x, y) / C.gy(x, y);

    function curvePts(a, b, n = 1200) {
      const pts = [];
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const p = C.P(a + ((b - a) * i) / n);
        // lift the pen across jumps (the folium's branches through infinity)
        if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) > C.yHalf) pts.push(null);
        pts.push(p);
        prev = p;
      }
      return pts;
    }

    // the arc through P on which F_y keeps its sign: there the curve is
    // the graph of a differentiable function y(x)
    function localArc() {
      const [x0, y0] = C.P(t);
      const sg = Math.sign(C.gy(x0, y0));
      if (!sg) return [];
      const dt = (C.t[1] - C.t[0]) / 1500;
      const span = C.t[1] - C.t[0];
      const ok = (tt) => {
        if (!C.periodic && (tt < C.t[0] || tt > C.t[1])) return false;
        const [x, y] = C.P(tt);
        return Math.sign(C.gy(x, y)) === sg;
      };
      let a = t;
      let b = t;
      while (ok(a - dt) && t - a < span) a -= dt;
      while (ok(b + dt) && b - t < span) b += dt;
      return curvePts(a, b, 600);
    }

    function update() {
      tex(formula, C.tex + (showRule ? `\\qquad\\Longrightarrow\\qquad ${C.rule}` : ''), true);
      const [x, y] = C.P(t);
      const m = slopeAt(x, y);
      const vertical = !isFinite(m) || Math.abs(m) > 60;
      const paths = [{ pts: curvePts(C.t[0], C.t[1]), cls: '' }];
      if (local.checked) paths.push({ pts: localArc(), cls: 'trace' });
      const L = 2 * C.yHalf;
      if (vertical) paths.push({ pts: [[x, y - L], [x, y + L]], cls: 'tangent' });
      else {
        const u = 1 / Math.sqrt(1 + m * m);
        paths.push({ pts: [[x - L * u, y - L * u * m], [x + L * u, y + L * u * m]], cls: 'tangent' });
      }
      plot.draw({ view, paths, dots: rows.map(([a, b]) => [a, b]) });
      s('circle', { cx: plot.X(x), cy: plot.Y(y), r: 6.5, class: 'mark' }, plot.svg);
      s('text', { x: plot.X(x) + 10, y: plot.Y(y) - 10, class: 'rlabel p' }, plot.svg).textContent = 'P';
      let msg = `P = (${fmt(+x.toFixed(3))}, ${fmt(+y.toFixed(3))}). `;
      msg += vertical ? 'The tangent is vertical: no slope (dy/dx does not exist here).'
        : `Slope of the tangent at P: ${fmt(+m.toFixed(4))}.`;
      if (local.checked) {
        msg += vertical ? ' At a vertical tangent the curve is not the graph of a differentiable y(x) near P.'
          : ' Near P the curve is the graph of a function y(x) (thick arc); the arc ends where the tangent becomes vertical.';
      }
      if (!rows.length) msg += ' Record a few points and look for a rule: how does the slope depend on x and y?';
      readout.textContent = msg;
      tableBox.replaceChildren();
      if (rows.length) {
        const head = ['x', 'y', 'slope of the tangent'];
        if (showRule) head.push('rule at (x, y)');
        tableBox.append(h('table', { class: 'vals' },
          h('thead', null, h('tr', null, ...head.map((c) => h('th', { text: c })))),
          h('tbody', null, ...rows.map(([a, b]) => {
            const sl = slopeAt(a, b);
            const vert = !isFinite(sl) || Math.abs(sl) > 60;
            const cells = [fmt(+a.toFixed(3)), fmt(+b.toFixed(3)), vert ? 'vertical' : fmt(+sl.toFixed(4))];
            if (showRule) { const r = C.rf(a, b); cells.push(isFinite(r) && Math.abs(r) < 1e6 ? fmt(+r.toFixed(4)) : 'undefined'); }
            return h('tr', null, ...cells.map((c) => h('td', { text: c })));
          }))));
      }
    }
    reset();
  }

  // ------------------------------------------------------------ invslope
  // f and its inverse, mirrored in y = x; the tangent at P = (a, f(a)) and
  // at the mirror point Q = (f(a), a) have reciprocal slopes.
  const INV = {
    exp:  { label: 'eˣ and ln x', ft: 'f(x) = e^x', gt: 'f^{-1}(x) = \\ln x', f: Math.exp, g: Math.log, fp: Math.exp,
      fd: [-6, 3], gd: [1e-4, 20], a: [-2, 1.6], a0: 0.7, c: [1, 1], half: 3.6,
      rule: '(\\ln)\'(b) = \\frac{1}{e^{a}} = \\frac{1}{b}' },
    sin:  { label: 'sin x and arcsin x', ft: 'f(x) = \\sin x,\\ -\\tfrac\\pi2 \\le x \\le \\tfrac\\pi2', gt: 'f^{-1}(x) = \\arcsin x',
      f: Math.sin, g: Math.asin, fp: Math.cos, fd: [-Math.PI / 2, Math.PI / 2], gd: [-1, 1], a: [-1.55, 1.55], a0: 1.2, c: [0, 0], half: 2,
      rule: '(\\arcsin)\'(b) = \\frac{1}{\\cos a} = \\frac{1}{\\sqrt{1 - b^2}}' },
    tan:  { label: 'tan x and arctan x', ft: 'f(x) = \\tan x,\\ -\\tfrac\\pi2 < x < \\tfrac\\pi2', gt: 'f^{-1}(x) = \\arctan x',
      f: Math.tan, g: Math.atan, fp: (x) => 1 / Math.cos(x) ** 2, fd: [-1.5, 1.5], gd: [-20, 20], a: [-1.3, 1.3], a0: 1.0, c: [0, 0], half: 3,
      rule: '(\\arctan)\'(b) = \\frac{1}{\\sec^2 a} = \\frac{1}{1 + \\tan^2 a} = \\frac{1}{1 + b^2}' },
    cube: { label: 'x³ and ∛x', ft: 'f(x) = x^3', gt: 'f^{-1}(x) = \\sqrt[3]{x}', f: (x) => x ** 3, g: Math.cbrt, fp: (x) => 3 * x * x,
      fd: [-3, 3], gd: [-20, 20], a: [-1.3, 1.3], a0: 0.8, c: [0, 0], half: 2,
      rule: '(\\sqrt[3]{\\ })\'(b) = \\frac{1}{3a^2} = \\frac{1}{3\\,b^{2/3}}\\quad (b \\ne 0)' },
  };
  function invslope(root) {
    const keys = (root.dataset.funs || 'exp,sin,tan,cube').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' }, ...keys.map((k) => h('option', { value: k, text: INV[k].label })));
    const aS = slider('a', { min: 0, max: 1000, value: 500 }, update);
    const ruleB = h('button', { type: 'button', text: 'Show the formula' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'The mirror trick: slopes of inverse functions' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, aS.wrap, ruleB),
      formula, plotBox,
      h('div', { class: 'sublabel', text: 'blue: f · violet: f⁻¹ · dashed grey: y = x · green: tangents at P and at its mirror image Q' }), readout);
    const W = 560;
    const H = 460;
    const plot = makeFPlot(plotBox, W, H);
    let showRule = false;
    const aOf = (F) => F.a[0] + ((F.a[1] - F.a[0]) * +aS.input.value) / 1000;
    sel.addEventListener('change', () => {
      const F = INV[sel.value];
      aS.input.value = Math.round((1000 * (F.a0 - F.a[0])) / (F.a[1] - F.a[0]));
      showRule = false; ruleB.textContent = 'Show the formula';
      update();
    });
    ruleB.addEventListener('click', () => { showRule = !showRule; ruleB.textContent = showRule ? 'Hide the formula' : 'Show the formula'; update(); });

    function line(x, y, m, L) {
      if (!isFinite(m) || Math.abs(m) > 1e4) return [[x, y - L], [x, y + L]];
      const u = 1 / Math.sqrt(1 + m * m);
      return [[x - L * u, y - L * u * m], [x + L * u, y + L * u * m]];
    }

    function update() {
      const F = INV[sel.value];
      const a = aOf(F);
      const b = F.f(a);
      const m = F.fp(a);
      aS.out.textContent = 'a = ' + fmt(+a.toFixed(3));
      tex(formula, `${F.ft}\\qquad ${F.gt}` + (showRule ? `\\qquad ${F.rule}` : ''), true);
      const view = eqView(F.c[0], F.c[1], F.half, W, H);
      const L = 4 * F.half;
      plot.draw({
        view,
        curves: [
          { f: (x) => x, cls: 'diag' },
          { f: F.f, from: F.fd[0], to: F.fd[1] },
          { f: F.g, from: F.gd[0], to: F.gd[1], cls: 'trace' },
        ],
        paths: [
          { pts: line(a, b, m, L), cls: 'tangent' },
          { pts: line(b, a, 1 / m, L), cls: 'tangent' },
          { pts: [[a, b], [b, a]], cls: 'mirror' },
        ],
      });
      for (const [px, py, lab] of [[a, b, 'P'], [b, a, 'Q']]) {
        s('circle', { cx: plot.X(px), cy: plot.Y(py), r: 6, class: 'mark' }, plot.svg);
        s('text', { x: plot.X(px) + 9, y: plot.Y(py) - 9, class: 'rlabel p' }, plot.svg).textContent = lab;
      }
      const fl = (v) => fmt(+v.toFixed(4));
      let msg = `P = (a, f(a)) = (${fl(a)}, ${fl(b)}): slope of f is f′(a) = ${fl(m)}. `
        + `Q = (${fl(b)}, ${fl(a)}) on the mirror image: `;
      msg += Math.abs(m) < 1e-3 ? 'f′(a) = 0, so the tangent at Q is vertical: f⁻¹ is not differentiable at this point.'
        : `slope of f⁻¹ is ${fl(1 / m)} = 1 / ${fl(m)}. Mirroring in y = x swaps rise and run.`;
      readout.textContent = msg;
    }
    sel.dispatchEvent(new Event('change'));
  }

  // ------------------------------------------------------------ dtower
  // f, f′, f″, …, f⁽ⁿ⁾: move n, predict the pattern, then show formulas.
  const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
  const sup = (n) => (n === 0 ? 'f' : n <= 3 ? 'f' + '′'.repeat(n) : `f⁽${n}⁾`);
  const TOWER = {
    sin: { label: 'sin x', tex: 'f(x) = \\sin x', view: [-7, 7, -1.6, 1.6],
      d: (n, x) => Math.sin(x + (n * Math.PI) / 2),
      dt: (n) => ['\\sin x', '\\cos x', '-\\sin x', '-\\cos x'][n % 4], gen: 'f^{(n)}(x) = \\sin\\!\\big(x + n\\tfrac{\\pi}{2}\\big):\\ \\text{period 4 in } n' },
    exp2: { label: 'e^(2x)', tex: 'f(x) = e^{2x}', x: [-2, 1], auto: true,
      d: (n, x) => 2 ** n * Math.exp(2 * x), dt: (n) => (n ? `${2 ** n}\\,e^{2x}` : 'e^{2x}'), gen: 'f^{(n)}(x) = 2^n e^{2x}' },
    poly: { label: 'x⁵', tex: 'f(x) = x^5', x: [-1.6, 1.6], auto: true,
      d: (n, x) => (n > 5 ? 0 : (fact(5) / fact(5 - n)) * x ** (5 - n)),
      dt: (n) => (n > 5 ? '0' : n === 5 ? '120' : `${n ? fact(5) / fact(5 - n) : ''}${5 - n === 1 ? 'x' : `x^{${5 - n}}`}`),
      gen: 'f^{(n)} = 0 \\text{ for } n \\ge 6:\\ \\text{a polynomial of degree } d \\text{ dies after } d \\text{ steps}' },
    recip: { label: '1/x', tex: 'f(x) = \\dfrac1x', view: [-3, 3, -12, 12], breaks: [0],
      d: (n, x) => ((n % 2 ? -1 : 1) * fact(n)) / x ** (n + 1),
      dt: (n) => `${n % 2 ? '-' : ''}\\dfrac{${n ? fact(n) : 1}}{x^{${n + 1}}}`.replace('x^{1}', 'x'),
      gen: 'f^{(n)}(x) = \\dfrac{(-1)^n\\, n!}{x^{n+1}}' },
    xex: { label: 'x eˣ', tex: 'f(x) = x\\,e^{x}', x: [-7, 1.5], auto: true,
      d: (n, x) => (x + n) * Math.exp(x), dt: (n) => (n ? `(x + ${n})\\,e^{x}` : 'x\\,e^x'), gen: 'f^{(n)}(x) = (x + n)\\,e^{x}' },
  };
  function dtower(root) {
    const keys = (root.dataset.funs || 'sin,exp2,poly,recip,xex').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' }, ...keys.map((k) => h('option', { value: k, text: TOWER[k].label })));
    const nS = slider('n', { min: 0, max: 8, value: 0, step: 1 }, update);
    const showF = h('input', { type: 'checkbox' });
    const genB = h('button', { type: 'button', text: 'General formula' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Derivatives of derivatives' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, nS.wrap, h('label', null, showF, 'show the formula'), genB),
      formula, plotBox, h('div', { class: 'sublabel', text: 'grey: f · blue: the n-th derivative' }), readout);
    const plot = makeFPlot(plotBox, 640, 300);
    let gen = false;
    sel.addEventListener('change', () => { nS.input.value = 0; gen = false; update(); });
    showF.addEventListener('change', update);
    genB.addEventListener('click', () => { gen = !gen; update(); });
    function update() {
      const T = TOWER[sel.value];
      const n = +nS.input.value;
      nS.out.textContent = String(n);
      const lhs = n === 0 ? 'f(x)' : n <= 3 ? `f${"'".repeat(n)}(x)` : `f^{(${n})}(x)`;
      let src = `${T.tex}\\qquad ${lhs} = ${showF.checked || n === 0 ? T.dt(n) : '\\ ?'}`;
      if (gen) src += `\\qquad ${T.gen}`;
      tex(formula, src, true);
      let view = T.view;
      if (T.auto) {
        const ys = [];
        for (let i = 0; i <= 200; i++) {
          const x = T.x[0] + ((T.x[1] - T.x[0]) * i) / 200;
          ys.push(T.d(0, x), T.d(n, x));
        }
        view = [T.x[0], T.x[1], ...range(ys.filter(isFinite), [0])];
      }
      plot.draw({ view, curves: [{ f: (x) => T.d(0, x), cls: 'faint', breaks: T.breaks }, { f: (x) => T.d(n, x), breaks: T.breaks }] });
      readout.textContent = n === 0
        ? 'Move n one step at a time. Before each step, predict the next derivative; tick “show the formula” to check.'
        : `${sup(n)} is the derivative of ${sup(n - 1)}. Where ${sup(n - 1)} rises, ${sup(n)} is positive.`;
    }
    update();
  }

  // ------------------------------------------------------------ implot
  // Static plot of an implicit curve F(x, y) = 0 (marching squares).
  // data-eq picks the curve; several on one slide make a gallery.
  const IMPLOT = {
    circle: { tex: 'x^2 + y^2 = 25', F: (x, y) => x * x + y * y - 25, c: [0, 0], half: 6.5 },
    folium: { tex: 'x^3 + y^3 = 6xy', F: (x, y) => x ** 3 + y ** 3 - 6 * x * y, c: [0, 0], half: 5 },
    quintic: { tex: 'y^5 + y = x', F: (x, y) => y ** 5 + y - x, c: [0, 0], half: 1.6 },
    sinxy: { tex: '\\sin(xy) = y', F: (x, y) => Math.sin(x * y) - y, c: [0, 0], half: 1.4, wide: 3 },
    ellipse: { tex: 'x^2 + xy + y^2 = 7', F: (x, y) => x * x + x * y + y * y - 7, c: [0, 0], half: 4 },
  };
  function contour(F, view, nx = 240, ny = 200) {
    const [x0, x1, y0, y1] = view;
    const dx = (x1 - x0) / nx;
    const dy = (y1 - y0) / ny;
    const v = [];
    for (let j = 0; j <= ny; j++) {
      const row = [];
      for (let i = 0; i <= nx; i++) row.push(F(x0 + i * dx, y0 + j * dy));
      v.push(row);
    }
    const pts = [];
    const lerp = (xa, ya, fa, xb, yb, fb) => { const t = fa / (fa - fb); return [xa + t * (xb - xa), ya + t * (yb - ya)]; };
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const xa = x0 + i * dx; const ya = y0 + j * dy;
        const c = [[xa, ya, v[j][i]], [xa + dx, ya, v[j][i + 1]], [xa + dx, ya + dy, v[j + 1][i + 1]], [xa, ya + dy, v[j + 1][i]]];
        const cut = [];
        for (let k = 0; k < 4; k++) {
          const p = c[k]; const q = c[(k + 1) % 4];
          if ((p[2] < 0) !== (q[2] < 0)) cut.push(lerp(p[0], p[1], p[2], q[0], q[1], q[2]));
        }
        if (cut.length >= 2) pts.push(cut[0], cut[1], null);
        if (cut.length === 4) pts.push(cut[2], cut[3], null);
      }
    }
    return pts;
  }
  function implot(root) {
    const C = IMPLOT[root.dataset.eq || 'circle'];
    const W = +(root.dataset.w || 340);
    const H = +(root.dataset.h || 280);
    const formula = h('div', { class: 'formula' });
    const box = h('div');
    root.append(formula, box);
    tex(formula, C.tex, true);
    const plot = makeFPlot(box, W, H);
    const v = eqView(C.c[0], C.c[1], C.half, W, H);
    const view = C.wide ? [C.c[0] - C.wide * C.half * 2, C.c[0] + C.wide * C.half * 2, v[2], v[3]] : v;
    plot.draw({ view, paths: [{ pts: contour(C.F, view) }] });
  }

  // ============================================================ Session 7
  // MVT, extrema, optimisation.

  // ------------------------------------------------------------ graph
  // Static, labelled graph: data-g picks an entry of GRAPHS. Marks carry a
  // short label; several on one slide make a gallery.
  const GRAPHS = {
    ext: { tex: 'f(x)=x^3-3x\\ \\text{on}\\ [-2.5,\\ 2]', f: (x) => x ** 3 - 3 * x, from: -2.5, to: 2, view: [-2.8, 2.4, -9, 4],
      marks: [[-1, 2, 'local max'], [1, -2, 'local min'], [2, 2, 'endpoint'], [-2.5, -8.125, 'endpoint']] },
    x3: { tex: 'f(x)=x^3', f: (x) => x ** 3, from: -1.6, to: 1.6, view: [-1.8, 1.8, -3, 3],
      marks: [[0, 0, "f'(0)=0, no extremum"]] },
    abs: { tex: 'f(x)=|x|', f: Math.abs, from: -2, to: 2, view: [-2.2, 2.2, -0.6, 2.2],
      marks: [[0, 0, "min, f'(0) undefined"]] },
    cim: { tex: 'f(x)=x^3-3x\\ \\text{on}\\ [0,\\ 2]', f: (x) => x ** 3 - 3 * x, from: 0, to: 2, view: [-0.5, 2.5, -3, 3],
      marks: [[0, 0, 'f(0) = 0'], [1, -2, 'f(1) = −2, min'], [2, 2, 'f(2) = 2, max']] },
    sk: { tex: 'f(x)=x^3-3x^2', f: (x) => x ** 3 - 3 * x ** 2, from: -1.2, to: 3.2, view: [-1.4, 3.4, -5.5, 3],
      marks: [[0, 0, 'local max (0, 0)'], [1, -2, 'inflection (1, −2)'], [2, -4, 'local min (2, −4)']] },
    xe: { tex: 'f(x)=x\\,e^{-x}', f: (x) => x * Math.exp(-x), from: -0.6, to: 6, view: [-0.8, 6.2, -1, 0.6],
      marks: [[1, Math.exp(-1), 'max (1, 1/e)'], [2, 2 * Math.exp(-2), 'inflection (2, 2/e²)']] },
    x23: { tex: 'f(x)=x^{2/3}\\ \\text{on}\\ [-1,\\ 8]', f: (x) => Math.cbrt(x * x), from: -1, to: 8, view: [-1.6, 8.6, -0.6, 4.6],
      marks: [[-1, 1, 'f(−1) = 1'], [0, 0, 'f(0) = 0, min'], [8, 4, 'f(8) = 4, max']] },
  };
  function graph(root) {
    const G = GRAPHS[root.dataset.g || 'ext'];
    const W = +(root.dataset.w || 360);
    const H = +(root.dataset.h || 260);
    const formula = h('div', { class: 'formula' });
    const box = h('div');
    root.append(formula, box);
    tex(formula, G.tex, true);
    const plot = makeFPlot(box, W, H);
    plot.draw({ view: G.view, curves: [{ f: G.f, from: G.from, to: G.to }], dots: G.marks.map(([x, y]) => [x, y]) });
    const g = s('g', null, plot.svg);
    for (const [x, y, lab] of G.marks) {
      const right = plot.X(x) < W * 0.62;
      const above = plot.Y(y) > 40;
      s('text', { x: plot.X(x) + (right ? 9 : -9), y: plot.Y(y) + (above ? -9 : 18), 'text-anchor': right ? 'start' : 'end', class: 'rlabel' }, g)
        .textContent = lab;
    }
  }

  // ------------------------------------------------------------ mvt
  // Secant from (a, f(a)) to (b, f(b)); slide c and compare f′(c) with the
  // secant slope. cs = the points the MVT promises (empty when a hypothesis fails).
  const MVTC = {
    sq: { label: 'x² on [1, 3]', tex: 'f(x)=x^2\\ \\text{on}\\ [1,3]', f: (x) => x * x, fp: (x) => 2 * x, a: 1, b: 3, view: [0, 3.6, -1, 10.5], cs: [2],
      note: 'Secant slope $\\frac{9-1}{3-1} = 4$, and $f\'(c) = 2c = 4$ at $c = 2$: the midpoint, for a parabola only.' },
    sqrt: { label: '√x on [0, 4]', tex: 'f(x)=\\sqrt{x}\\ \\text{on}\\ [0,4]', f: Math.sqrt, fp: (x) => 0.5 / Math.sqrt(x), a: 0, b: 4, view: [-0.4, 4.6, -0.5, 2.6], cs: [1],
      note: 'Secant slope $\\frac{2-0}{4} = \\frac12$, and $\\frac{1}{2\\sqrt c} = \\frac12$ at $c = 1$, not at the midpoint. $f$ is not differentiable at $0$, but the MVT only needs differentiability on the open interval $(0, 4)$.' },
    cub: { label: 'x³ − 3x on [−2, 2]', tex: 'f(x)=x^3-3x\\ \\text{on}\\ [-2,2]', f: (x) => x ** 3 - 3 * x, fp: (x) => 3 * x * x - 3, a: -2, b: 2, view: [-2.4, 2.4, -3, 3],
      cs: [-2 / Math.sqrt(3), 2 / Math.sqrt(3)],
      note: 'Secant slope $\\frac{2-(-2)}{4} = 1$; $3c^2 - 3 = 1$ gives $c = \\pm\\frac{2}{\\sqrt3} \\approx \\pm1.155$. Two points: the MVT promises <b>at least</b> one.' },
    abs: { label: '|x| on [−1, 1]', tex: 'f(x)=|x|\\ \\text{on}\\ [-1,1]', f: Math.abs, fp: (x) => (x > 0 ? 1 : x < 0 ? -1 : NaN), a: -1, b: 1, view: [-1.4, 1.4, -0.4, 1.4], cs: [],
      note: 'Secant slope $0$, but $f\'(c) = \\pm1$ everywhere: no $c$ works. The MVT does not apply: $|x|$ is not differentiable at $0$.' },
    jump: { label: 'a jump on [0, 2]', tex: 'f(x)=\\begin{cases}x & x<1\\\\ x-1 & x\\ge1\\end{cases}\\ \\text{on}\\ [0,2]',
      f: (x) => (x < 1 ? x : x - 1), fp: () => 1, a: 0, b: 2, view: [-0.3, 2.3, -0.4, 1.4], breaks: [1], cs: [],
      note: 'Secant slope $\\frac12$, but $f\' = 1$ wherever it exists: no $c$ works. The MVT does not apply: $f$ is not continuous on $[0, 2]$.' },
  };
  function mvt(root) {
    const keys = (root.dataset.funs || 'sq,sqrt,cub,abs,jump').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: MVTC[k].label })));
    const cS = slider('c', { min: 1, max: 999, value: 300 }, update);
    const showB = h('button', { type: 'button', text: 'Show the MVT points' });
    const formula = h('div', { class: 'formula' });
    const plotBox = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'A tangent parallel to the secant' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, cS.wrap, showB), formula, plotBox, readout);
    const plot = makeFPlot(plotBox, 640, 290);
    let shown = false;
    sel.addEventListener('change', () => { shown = false; cS.input.value = 300; update(); });
    showB.addEventListener('click', () => { shown = true; update(); });

    function update() {
      const C = MVTC[sel.value];
      const c = C.a + ((C.b - C.a) * +cS.input.value) / 1000;
      const fa = C.f(C.a);
      const fb = C.f(C.b);
      const m = (fb - fa) / (C.b - C.a);
      const fc = C.f(c);
      const fpc = C.fp(c);
      cS.out.textContent = fmt(+c.toFixed(3));
      tex(formula, C.tex, true);
      const curves = [{ f: C.f, from: C.a, to: C.b, breaks: C.breaks },
        { f: (x) => fa + m * (x - C.a), cls: 'secant' }];
      if (isFinite(fpc)) curves.push({ f: (x) => fc + fpc * (x - c), cls: 'tangent' });
      const o = { view: C.view, curves, dots: [[C.a, fa], [C.b, fb]], marks: [{ x: c, y: fc }] };
      if (shown) o.holes = C.cs.map((x) => [x, C.f(x)]);
      plot.draw(o);
      const close = isFinite(fpc) && Math.abs(fpc - m) < 0.02 * Math.max(1, Math.abs(m));
      readout.className = 'readout' + (close ? ' good' : '');
      if (shown) {
        readout.innerHTML = C.note;
        typeset(readout);
      } else {
        readout.textContent = `Secant slope (f(b) − f(a))/(b − a) = ${fmt(m)}.  Tangent slope f′(c) = ${isFinite(fpc) ? fmt(+fpc.toFixed(4)) : 'undefined'}.`
          + (close ? '  Parallel!' : '  Move c until the tangent is parallel to the secant.');
      }
    }
    update();
  }

  // ------------------------------------------------------------ boxopt
  // Open box from a W × L sheet: cut squares of side x, fold. V(x) and its
  // tangent; record values; reveal the exact maximum.
  const BOXS = {
    s12: { label: '12 × 12 cm sheet', W: 12, L: 12 },
    s1610: { label: '16 × 10 cm sheet', W: 16, L: 10 },
  };
  function boxopt(root) {
    const keys = (root.dataset.sheets || 's12,s1610').split(',');
    const sel = h('select', { 'aria-label': 'Choose a sheet' },
      ...keys.map((k) => h('option', { value: k, text: BOXS[k].label })));
    const xS = slider('cut x (cm)', { min: 0, max: 600, value: 100 }, update);
    const recB = h('button', { type: 'button', text: 'Record' });
    const exB = h('button', { type: 'button', text: 'Show the exact maximum' });
    const row = h('div', { class: 'gallery' });
    const sketchBox = h('div');
    const plotBox = h('div');
    row.append(sketchBox, plotBox);
    const readout = h('div', { class: 'readout' });
    const tableBox = h('div', { class: 'tablewrap' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'The best box' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, xS.wrap, recB, exB), row, readout, tableBox);
    const SW = 340;
    const SH = 250;
    const sk = s('svg', { viewBox: `0 0 ${SW} ${SH}`, class: 'plot', role: 'img' }, sketchBox);
    const plot = makeFPlot(plotBox, 360, 240);
    let rows = [];
    let shown = false;
    sel.addEventListener('change', () => { rows = []; shown = false; xS.input.value = 100; update(); });
    recB.addEventListener('click', () => { rows.push(cur()); update(); });
    exB.addEventListener('click', () => { shown = true; update(); });

    const B = () => BOXS[sel.value];
    const V = (x) => { const b = B(); return x * (b.W - 2 * x) * (b.L - 2 * x); };
    const Vp = (x) => { const b = B(); return 12 * x * x - 4 * (b.W + b.L) * x + b.W * b.L; };
    const xstar = () => { const b = B(); return ((b.W + b.L) - Math.sqrt((b.W + b.L) ** 2 - 3 * b.W * b.L)) / 6; };
    const xmax = () => Math.min(B().W, B().L) / 2;
    const cur = () => { const x = (xmax() * +xS.input.value) / 1000; return { x, v: V(x), vp: Vp(x) }; };

    function sketch(x) {
      const b = B();
      sk.replaceChildren();
      // flat sheet (left) and the folded box (right), same scale
      const sc = 110 / Math.max(b.W, b.L);
      const ox = 10;
      const oy = 30;
      s('rect', { x: ox, y: oy, width: b.W * sc, height: b.L * sc, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }, sk);
      for (const [cx, cy] of [[0, 0], [b.W - x, 0], [0, b.L - x], [b.W - x, b.L - x]]) {
        s('rect', { x: ox + cx * sc, y: oy + cy * sc, width: x * sc, height: x * sc, fill: 'var(--bad-soft, #fde2e2)', stroke: 'var(--bad, #c0392b)' }, sk);
      }
      s('rect', { x: ox + x * sc, y: oy + x * sc, width: Math.max(0, (b.W - 2 * x) * sc), height: Math.max(0, (b.L - 2 * x) * sc),
        fill: 'none', stroke: 'var(--muted, #888)', 'stroke-dasharray': '4 3' }, sk);
      s('text', { x: ox, y: oy - 10, class: 'tick' }, sk).textContent = 'cut, then fold';
      // oblique box
      const a = (b.W - 2 * x) * sc;
      const d = (b.L - 2 * x) * sc * 0.5;
      const hh = x * sc;
      const bx = 150;
      const by = 215;
      const P = (u, v, w) => [bx + u + w * 0.7, by - v - w * 0.7];
      const poly = (pts, cls) => s('polygon', { points: pts.map((p) => p.join(',')).join(' '), class: cls,
        fill: cls === 'side' ? 'var(--accent-soft, #e6eefc)' : 'none', stroke: 'currentColor', 'stroke-width': 1.3 }, sk);
      poly([P(0, 0, 0), P(a, 0, 0), P(a, 0, d), P(0, 0, d)], 'base');
      poly([P(0, 0, d), P(a, 0, d), P(a, hh, d), P(0, hh, d)], 'side');
      poly([P(a, 0, 0), P(a, 0, d), P(a, hh, d), P(a, hh, 0)], 'side');
      poly([P(0, 0, 0), P(0, 0, d), P(0, hh, d), P(0, hh, 0)], 'side');
      poly([P(0, 0, 0), P(a, 0, 0), P(a, hh, 0), P(0, hh, 0)], 'side');
      s('text', { x: bx, y: by + 22, class: 'tick' }, sk).textContent = 'the box';
    }

    function update() {
      const b = B();
      const { x, v, vp } = cur();
      xS.out.textContent = fmt(+x.toFixed(2));
      sketch(x);
      const xs = xstar();
      const vmax = V(xs);
      const o = { view: [-0.2, xmax() + 0.2, -0.08 * vmax, 1.2 * vmax],
        curves: [{ f: V, from: 0, to: xmax() }, { f: (t) => v + vp * (t - x), cls: 'tangent', from: x - xmax() / 4, to: x + xmax() / 4 }],
        marks: [{ x, y: v }] };
      if (shown) o.hlines = [{ y: vmax, label: `max V = ${fmt(+vmax.toFixed(2))} at x = ${fmt(+xs.toFixed(4))}` }];
      plot.draw(o);
      readout.className = 'readout' + (Math.abs(vp) < 0.5 ? ' good' : '');
      readout.textContent = `x = ${x.toFixed(2)} cm:  base ${(b.W - 2 * x).toFixed(2)} × ${(b.L - 2 * x).toFixed(2)},  V = ${v.toFixed(1)} cm³,  slope of the tangent V′(x) = ${vp.toFixed(1)}.`
        + (shown ? `  Exact: V′(x) = 0 at x = ${fmt(+xs.toFixed(4))}; V = 0 at both ends x = 0 and x = ${fmt(xmax())}.` : '');
      tableBox.replaceChildren();
      if (rows.length) {
        tableBox.append(h('table', { class: 'vals' },
          h('thead', null, h('tr', null, h('th', { text: 'x (cm)' }), h('th', { text: 'V (cm³)' }), h('th', { text: 'V′(x)' }))),
          h('tbody', null, ...rows.map((r) => h('tr', null, h('td', { text: r.x.toFixed(2) }), h('td', { text: r.v.toFixed(1) }), h('td', { text: r.vp.toFixed(1) }))))));
      }
    }
    update();
  }

  // ============================================================ Session 8
  // ------------------------------------------------------------ linked
  // f, f′, f″ stacked on a shared x-axis; a movable x; optional sign bands.
  const LINKED = {
    cub: { label: 'x³ − 3x²', tex: 'f(x)=x^3-3x^2', f: (x) => x ** 3 - 3 * x * x, d1: (x) => 3 * x * x - 6 * x, d2: (x) => 6 * x - 6, view: [-1.2, 3.2] },
    x4: { label: 'x⁴', tex: 'f(x)=x^4', f: (x) => x ** 4, d1: (x) => 4 * x ** 3, d2: (x) => 12 * x * x, view: [-1.3, 1.3] },
    sin: { label: 'sin x', tex: 'f(x)=\\sin x', f: Math.sin, d1: Math.cos, d2: (x) => -Math.sin(x), view: [-0.3, 6.6] },
    xe: { label: 'x e^(−x)', tex: 'f(x)=x\\,e^{-x}', f: (x) => x * Math.exp(-x), d1: (x) => (1 - x) * Math.exp(-x), d2: (x) => (x - 2) * Math.exp(-x), view: [-0.5, 6] },
    rat: { label: 'x/(x² + 1)', tex: 'f(x)=\\dfrac{x}{x^2+1}', f: (x) => x / (x * x + 1), d1: (x) => (1 - x * x) / (x * x + 1) ** 2,
      d2: (x) => (2 * x * (x * x - 3)) / (x * x + 1) ** 3, view: [-5, 5] },
  };
  function linked(root) {
    const keys = (root.dataset.funs || 'cub,x4,sin,xe,rat').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: LINKED[k].label })));
    const xS = slider('x', { min: 0, max: 1000, value: 300 }, update);
    const bands = h('input', { type: 'checkbox' });
    const formula = h('div', { class: 'formula' });
    const boxes = [h('div'), h('div'), h('div')];
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'f, f′ and f″ on one x-axis' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, xS.wrap, h('label', null, bands, 'sign bands')),
      formula, ...boxes, readout);
    const H = +(root.dataset.h || 150);
    const plots = boxes.map((b) => makeFPlot(b, 640, H));
    const names = ['f', 'f′', 'f″'];
    sel.addEventListener('change', update);
    bands.addEventListener('change', update);

    function signRuns(g, x0, x1) {
      const runs = [];
      const n = 400;
      let start = x0;
      let sgn = Math.sign(g(x0 + 1e-9));
      for (let i = 1; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const sg = Math.sign(g(x));
        if (sg !== sgn || i === n) { runs.push([start, x, sgn]); start = x; sgn = sg; }
      }
      return runs;
    }

    function update() {
      const L = LINKED[sel.value];
      const [x0, x1] = L.view;
      const x = x0 + ((x1 - x0) * +xS.input.value) / 1000;
      xS.out.textContent = fmt(+x.toFixed(2));
      tex(formula, L.tex, true);
      const fs = [L.f, L.d1, L.d2];
      fs.forEach((g, k) => {
        const [lo, hi] = yRange(g, x0, x1);
        const P = plots[k];
        P.draw({ view: [x0, x1, Math.min(lo, -0.05 * (hi - lo)), Math.max(hi, 0.05 * (hi - lo))], curves: [{ f: g }], marks: [{ x, y: g(x) }] });
        const lay = s('g', null, P.svg);
        if (bands.checked && k > 0) {
          for (const [a, b, sg] of signRuns(g, x0, x1)) {
            if (!sg) continue;
            s('rect', { x: P.X(a), y: 12, width: Math.max(0, P.X(b) - P.X(a)), height: 10,
              fill: sg > 0 ? 'var(--good, #1f8a4c)' : 'var(--bad, #c0392b)', opacity: 0.55 }, lay);
          }
        }
        s('line', { x1: P.X(x), x2: P.X(x), y1: 12, y2: H - 30, stroke: 'var(--muted, #888)', 'stroke-dasharray': '4 4' }, lay);
        s('text', { x: 60, y: 34, class: 'rlabel p' }, lay).textContent = names[k];
      });
      const d1 = L.d1(x);
      const d2 = L.d2(x);
      const eps = 1e-9;
      readout.textContent = `x = ${x.toFixed(2)}:  f′ = ${fmt(+d1.toFixed(4))} (${d1 > eps ? 'f rising' : d1 < -eps ? 'f falling' : 'flat'}),  `
        + `f″ = ${fmt(+d2.toFixed(4))} (${d2 > eps ? 'bending up' : d2 < -eps ? 'bending down' : 'no bending'}).`;
    }
    update();
  }

  // ------------------------------------------------------- Taylor polynomials (S10)
  // f and its Maclaurin polynomial T_n on one plot; slider for n; error readout at x.
  const tfact = (k) => { let r = 1; for (let i = 2; i <= k; i++) r *= i; return r; };
  const TAYLOR = {
    exp: { fac: true, label: 'eˣ', tex: 'e^x', f: Math.exp, c: (k) => 1 / tfact(k), view: [-3, 3, -1, 12] },
    sin: { fac: true, label: 'sin x', tex: '\\sin x', f: Math.sin, c: (k) => (k % 2 ? (((k - 1) / 2) % 2 ? -1 : 1) / tfact(k) : 0), view: [-7, 7, -2.2, 2.2] },
    cos: { fac: true, label: 'cos x', tex: '\\cos x', f: Math.cos, c: (k) => (k % 2 ? 0 : ((k / 2) % 2 ? -1 : 1) / tfact(k)), view: [-7, 7, -2.2, 2.2] },
    ln1p: { label: 'ln(1 + x)', tex: '\\ln(1+x)', f: (x) => (x > -1 ? Math.log1p(x) : NaN), c: (k) => (k === 0 ? 0 : ((k % 2 ? 1 : -1) / k)), view: [-0.99, 2.5, -3, 2] },
  };
  function taylor(root) {
    const keys = (root.dataset.funs || 'exp,sin,cos,ln1p').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: TAYLOR[k].label })));
    const nS = slider('n', { min: 0, max: 12, value: 1 }, update);
    const formula = h('div', { class: 'formula' });
    const box = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'f and its Taylor polynomial Tₙ at 0' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, nS.wrap), formula, box, readout);
    const plot = makeFPlot(box, 640, +(root.dataset.h || 300));
    sel.addEventListener('change', update);
    function poly(T, n) { return (x) => { let s0 = 0, p = 1; for (let k = 0; k <= n; k++) { s0 += T.c(k) * p; p *= x; } return s0; }; }
    function update() {
      const T = TAYLOR[sel.value];
      const n = +nS.input.value;
      nS.out.textContent = n;
      const Tn = poly(T, n);
      const terms = [];
      for (let k = 0; k <= n; k++) {
        const c = T.c(k);
        if (!c) continue;
        const num = Math.round(1 / Math.abs(c));
        const coef = num === 1 ? '' : (T.fac && k > 1 ? '\\tfrac{1}{' + k + '!}' : '\\tfrac{1}{' + num + '}');
        const mon = k === 0 ? '1' : (k === 1 ? 'x' : 'x^{' + k + '}');
        terms.push((c < 0 ? '-' : terms.length ? '+' : '') + (k === 0 ? (num === 1 ? '1' : coef) : coef + mon));
      }
      tex(formula, T.tex + '\\;\\approx\\;T_{' + n + '}(x)=' + (terms.join('') || '0'), true);
      const [x0, x1] = T.view;
      plot.draw({ view: T.view, curves: [{ f: T.f, from: sel.value === 'ln1p' ? -0.999 : x0 }, { f: Tn, cls: 'trace' }] });
      const xs = [0.1, 0.5, 1];
      readout.textContent = 'error |f − Tₙ| at x = ' + xs.map((x) => x + ': ' + Math.abs(T.f(x) - Tn(x)).toExponential(1)).join(',  ');
    }
    update();
  }

  // ------------------------------------------------------- primitives: the family F + C (S11)
  // Faint curves F + C for integer C, one highlighted curve (slider for C), equal slopes at x = 1,
  // and the initial condition y(0) = y0 that picks one member of the family.
  const PRIM = {
    lin: { label: 'f(x) = 2x', tex: 'f(x)=2x', Ftex: 'x^2', f: (x) => 2 * x, F: (x) => x * x, view: [-2.5, 2.5, -4, 7] },
    cos: { label: 'f(x) = cos x', tex: 'f(x)=\\cos x', Ftex: '\\sin x', f: Math.cos, F: Math.sin, view: [-6.5, 6.5, -4.5, 4.5] },
    atan: { label: 'f(x) = 1/(1 + x²)', tex: 'f(x)=\\frac{1}{1+x^2}', Ftex: '\\arctan x', f: (x) => 1 / (1 + x * x), F: Math.atan, view: [-5, 5, -4.5, 4.5] },
    exp: { label: 'f(x) = eˣ', tex: 'f(x)=e^x', Ftex: 'e^x', f: Math.exp, F: Math.exp, view: [-3, 2, -3.5, 8] },
  };
  function primfam(root) {
    const keys = (root.dataset.funs || 'lin,cos,atan,exp').split(',');
    const y0 = +(root.dataset.y0 ?? 1);
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: PRIM[k].label })));
    const cS = slider('C', { min: -3, max: 3, step: 0.1, value: 0 }, update);
    const formula = h('div', { class: 'formula' });
    const box = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'All primitives of f: the family F(x) + C' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, cS.wrap), formula, box, readout);
    const plot = makeFPlot(box, 640, +(root.dataset.h || 300));
    sel.addEventListener('change', update);
    function update() {
      const P = PRIM[sel.value];
      const C = +cS.input.value;
      cS.out.textContent = C.toFixed(1);
      const curves = [];
      const paths = [];
      const xt = 1, m = P.f(xt), dx = 0.35 * (P.view[1] - P.view[0]) / 10;
      for (let k = -3; k <= 3; k++) {
        curves.push({ f: (x) => P.F(x) + k, cls: 'faint' });
        paths.push({ pts: [[xt - dx, P.F(xt) + k - m * dx], [xt + dx, P.F(xt) + k + m * dx]], cls: 'tangent' });
      }
      curves.push({ f: (x) => P.F(x) + C, cls: 'trace' });
      const Cfit = y0 - P.F(0);
      tex(formula, '\\int ' + P.tex.slice(5) + '\\,dx = ' + P.Ftex + ' + C' + ',\\qquad C=' + C.toFixed(1), true);
      plot.draw({ view: P.view, curves, paths, dots: [[0, y0]] });
      readout.textContent = 'At x = 1 every curve has the same slope f(1) = ' + m.toFixed(3)
        + '.  The curve through (0, ' + y0 + ') has C = ' + (+Cfit.toFixed(3))
        + (Math.abs(C - Cfit) < 0.05 ? '  ✓ this one.' : '.');
    }
    update();
  }

  // ------------------------------------------------------- Riemann sums (S13)
  // f on [a, b] with n rectangles (left / right / midpoint); signed colours;
  // readout: the sum, the exact integral, the error.
  const RIEMANN = {
    sq: { label: 'x² on [0, 1]', tex: '\\int_0^1 x^2\\,dx', f: (x) => x * x, a: 0, b: 1, exact: 1 / 3, exactTex: '1/3', view: [-0.1, 1.1, -0.15, 1.15] },
    sin: { label: 'sin x on [0, 2π]', tex: '\\int_0^{2\\pi}\\sin x\\,dx', f: Math.sin, a: 0, b: 2 * Math.PI, exact: 0, exactTex: '0', view: [-0.3, 6.6, -1.3, 1.3] },
    recip: { label: '1/x on [1, 3]', tex: '\\int_1^3 \\frac{dx}{x}', f: (x) => 1 / x, a: 1, b: 3, exact: Math.log(3), exactTex: 'ln 3', view: [0.8, 3.2, -0.1, 1.15] },
    bump: { label: 'e^(−x²) on [0, 2]', tex: '\\int_0^2 e^{-x^2}\\,dx', f: (x) => Math.exp(-x * x), a: 0, b: 2, exact: 0.8820813907624215, exactTex: '0.882081… (no formula)', view: [-0.1, 2.1, -0.1, 1.15] },
  };
  function riemann(root) {
    const keys = (root.dataset.funs || 'sq,sin,recip,bump').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: RIEMANN[k].label })));
    const rule = h('select', { 'aria-label': 'Choose the sample point' },
      ...[['left', 'left endpoints'], ['right', 'right endpoints'], ['mid', 'midpoints']].map(([v, t]) => h('option', { value: v, text: t })));
    if (root.dataset.rule) rule.value = root.dataset.rule;
    const nS = slider('n', { min: 1, max: 100, value: +(root.dataset.n || 4) }, update);
    const formula = h('div', { class: 'formula' });
    const box = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'Riemann sums: n rectangles under f' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, rule, nS.wrap), formula, box, readout);
    const plot = makeFPlot(box, 640, +(root.dataset.h || 300));
    sel.addEventListener('change', update);
    rule.addEventListener('change', update);
    function update() {
      const R = RIEMANN[sel.value];
      const n = +nS.input.value;
      nS.out.textContent = n;
      const dx = (R.b - R.a) / n;
      const off = rule.value === 'left' ? 0 : rule.value === 'right' ? 1 : 0.5;
      const rects = [];
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const xl = R.a + i * dx;
        const y = R.f(xl + off * dx);
        sum += y * dx;
        rects.push([xl, y]);
      }
      const name = { left: 'L', right: 'R', mid: 'M' }[rule.value];
      tex(formula, name + '_{' + n + '}=\\sum_{i=1}^{' + n + '} f(x_i^*)\\,\\Delta x\\;\\approx\\;' + R.tex + ',\\qquad \\Delta x=\\tfrac{b-a}{n}=' + (+dx.toFixed(4)), true);
      plot.draw({ view: R.view, curves: [{ f: R.f, from: R.view[0] > 0 ? R.view[0] : undefined }] });
      const area = plot.svg.querySelector('g[clip-path]');
      const g = s('g', null);
      area.insertBefore(g, area.firstChild);
      const Y0 = plot.Y(0);
      for (const [xl, y] of rects) {
        const top = Math.min(plot.Y(y), Y0);
        s('rect', { x: plot.X(xl), y: top, width: Math.max(0.5, plot.X(xl + dx) - plot.X(xl)), height: Math.abs(plot.Y(y) - Y0),
          class: 'rrect ' + (y >= 0 ? 'pos' : 'neg') }, g);
      }
      readout.textContent = name + n + ' = ' + (Math.abs(sum) < 5e-6 ? 0 : sum).toFixed(5) + ',   exact = ' + R.exactTex
        + ',   error = ' + Math.abs(sum - R.exact).toExponential(2);
    }
    update();
  }

  // ------------------------------------------------------- sums vs integrals (S14)
  // Bars of height f(i), i = 1..n, each of width 1, drawn on [i, i+1] or on
  // [i-1, i], against the curve y = f(x). Readout: the sum, the integral
  // from 1 to n and their difference (H_n - ln n -> 0.5772..., Euler's gamma).
  const SUMINT = {
    recip: { label: '1/i  (harmonic numbers Hₙ)', stex: 'H_n=\\sum_{i=1}^{n}\\frac1i', itex: '\\int_1^n\\frac{dx}{x}=\\ln n', f: (x) => 1 / x, I: (n) => Math.log(n), from: 0.45, ymax: 1.25, nmax: 40 },
    log: { label: 'ln i  (ln n!)', stex: '\\ln n!=\\sum_{i=1}^{n}\\ln i', itex: '\\int_1^n\\ln x\\,dx=n\\ln n-n+1', f: Math.log, I: (n) => n * Math.log(n) - n + 1, from: 0.6, nmax: 40 },
    sqrt: { label: '√i', stex: '\\sum_{i=1}^{n}\\sqrt i', itex: '\\int_1^n\\sqrt x\\,dx=\\tfrac23\\big(n^{3/2}-1\\big)', f: Math.sqrt, I: (n) => (2 / 3) * (n ** 1.5 - 1), from: 0, nmax: 40 },
    sq: { label: 'i²  (nested loops)', stex: '\\sum_{i=1}^{n}i^2', itex: '\\int_1^n x^2\\,dx=\\tfrac{n^3-1}{3}', f: (x) => x * x, I: (n) => (n ** 3 - 1) / 3, from: 0, nmax: 30 },
  };
  function sumint(root) {
    const keys = (root.dataset.funs || 'recip,log,sqrt,sq').split(',');
    const sel = h('select', { 'aria-label': 'Choose a function' },
      ...keys.map((k) => h('option', { value: k, text: SUMINT[k].label })));
    const place = h('select', { 'aria-label': 'Where to draw the bars' },
      h('option', { value: 'right', text: 'bar i on [i, i+1]' }), h('option', { value: 'left', text: 'bar i on [i−1, i]' }));
    if (root.dataset.place) place.value = root.dataset.place;
    const nS = slider('n', { min: 1, max: 40, value: +(root.dataset.n || 8) }, update);
    const formula = h('div', { class: 'formula' });
    const box = h('div');
    const readout = h('div', { class: 'readout' });
    root.append(h('div', { class: 'w-title', text: root.dataset.title || 'A sum is a Riemann sum with Δx = 1' }),
      h('div', { class: 'controls' }, keys.length > 1 ? sel : null, place, nS.wrap), formula, box, readout);
    const plot = makeFPlot(box, 640, +(root.dataset.h || 300));
    sel.addEventListener('change', () => { nS.input.max = SUMINT[sel.value].nmax; update(); });
    place.addEventListener('change', update);
    nS.input.max = SUMINT[sel.value].nmax;
    function update() {
      const F = SUMINT[sel.value];
      const n = Math.min(+nS.input.value, F.nmax);
      nS.out.textContent = n;
      let sum = 0;
      for (let i = 1; i <= n; i++) sum += F.f(i);
      const ymax = F.ymax || F.f(n + 1) * 1.08;
      const x1 = n + 1.6;
      const view = [-0.04 * x1, x1, -0.06 * ymax, ymax];
      tex(formula, F.stex + '\\quad\\text{vs}\\quad ' + F.itex, true);
      plot.draw({ view, curves: [{ f: F.f, from: F.from }] });
      const area = plot.svg.querySelector('g[clip-path]');
      const g = s('g', null);
      area.insertBefore(g, area.firstChild);
      const Y0 = plot.Y(0);
      const shift = place.value === 'right' ? 0 : -1;
      for (let i = 1; i <= n; i++) {
        const y = F.f(i);
        const xl = i + shift;
        s('rect', { x: plot.X(xl), y: Math.min(plot.Y(y), Y0), width: Math.max(0.5, plot.X(xl + 1) - plot.X(xl)),
          height: Math.abs(plot.Y(y) - Y0), class: 'rrect pos' }, g);
      }
      const I = F.I(n);
      const big = (v) => (Math.abs(v) >= 1e4 ? v.toExponential(3) : v.toFixed(4));
      readout.textContent = 'sum = ' + big(sum) + ',   integral 1→n = ' + big(I)
        + ',   sum − integral = ' + big(sum - I) + (I > 0 ? ',   sum / integral = ' + (sum / I).toFixed(4) : '');
    }
    update();
  }

  const WIDGETS = {
    explorer, epsgame, squeeze, quiz, classify, stepper, predict, vote, newton: newtonTable, zeno,
    fplot, approach, epsdelta, unitcircle, growth, contcheck, bisect, evt,
    secant, slopetrace, zoomlin, numdiff, timer, taylor,
    prodrect, chainlines, expbase, sinnudge, derivcheck, autodiff,
    implicit, invslope, dtower, implot,
    graph, mvt, boxopt,
    linked, primfam, riemann, sumint,
  };

  // Scale down slides that are taller than the screen (not on phones).
  // Returns true if any slide's scale changed.
  function fitSlides(all) {
    const on = window.innerWidth > 640;
    let changed = false;
    all.forEach((sl) => {
      const col = sl.querySelector('.col');
      if (!col) return;
      const before = col.style.zoom;
      col.style.zoom = '';
      let z = '';
      if (on) {
        const cs = getComputedStyle(sl);
        const avail = window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        const natural = col.scrollHeight;
        if (natural > avail) z = Math.max(0.6, avail / natural).toFixed(3);
      }
      col.style.zoom = z;
      if (z !== before) changed = true;
    });
    return changed;
  }

  // ---------------------------------------------------- slide navigation
  // n / p, PageDown / PageUp and ← / → (presentation clickers) move one slide.
  // A slide taller than the screen is paged through before moving on.
  // ?present adds projector styling (larger type, wider columns).
  function slides() {
    if (new URLSearchParams(location.search).has('present')) {
      document.documentElement.classList.add('present');
    }
    const all = [...document.querySelectorAll('.slide')];
    if (!all.length) return;
    const present = document.documentElement.classList.contains('present');
    // step-by-step reveal: only when projecting; reading mode shows everything
    const stepsOf = (sl) => (present ? [...sl.querySelectorAll('.step')] : []);
    const isHidden = (el) => el.classList.contains('step-hidden');
    all.forEach((sl) => stepsOf(sl).forEach((el) => el.classList.add('step-hidden')));

    const counter = h('div', { class: 'slide-count', 'aria-hidden': 'true' });
    document.body.append(counter);

    let fitTimer = 0;
    // refit, keeping the same slide (and position within it) on screen
    const refitNow = () => {
      const k = current(window.scrollY);
      const off = window.scrollY - all[k].offsetTop;
      if (!fitSlides(all)) return;
      window.scrollTo({ top: all[k].offsetTop + off, behavior: 'instant' });
      updateCount();
    };
    const refit = () => { clearTimeout(fitTimer); fitTimer = setTimeout(refitNow, 60); };
    window.addEventListener('resize', refit);
    document.addEventListener('click', refit);
    document.addEventListener('toggle', refit, true);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
    window.addEventListener('load', refit);
    const current = (y) => {
      let k = 0;
      all.forEach((sl, j) => { if (sl.offsetTop <= y + 4) k = j; });
      return k;
    };
    const updateCount = () => {
      const j = current(window.scrollY + window.innerHeight * 0.35);
      const st = stepsOf(all[j]);
      const shown = st.filter((el) => !isHidden(el)).length;
      counter.textContent = `${j + 1} / ${all.length}` + (st.length ? `  ·  step ${shown}/${st.length}` : '');
    };
    document.addEventListener('scroll', updateCount, { passive: true });
    updateCount();

    let lastJump = { top: 0, at: 0 };
    const KEYS = { n: 1, p: -1, PageDown: 1, PageUp: -1, ArrowRight: 1, ArrowLeft: -1 };
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest && e.target.closest('input, select, textarea, [contenteditable]')) return;
      if (e.key === 'a' || e.key === 'A') {
        // reveal every step of the current slide at once
        stepsOf(all[current(window.scrollY)]).forEach((el) => el.classList.remove('step-hidden'));
        updateCount();
        return;
      }
      const dir = KEYS[e.key];
      if (!dir) return;
      e.preventDefault();
      const skip = e.shiftKey && dir > 0; // Shift+→ / Shift+PageDown: next slide, skipping steps
      // while a smooth scroll is still running, continue from its target
      const y = Date.now() - lastJump.at < 150 ? lastJump.top : window.scrollY;
      const vh = window.innerHeight;
      const k = current(y);
      const top = all[k].offsetTop;
      const bottom = top + all[k].offsetHeight;
      const st = stepsOf(all[k]);
      let target;
      if (dir > 0) {
        const nextStep = skip ? null : st.find(isHidden);
        if (skip && k + 1 < all.length) target = all[k + 1].offsetTop;
        else if (nextStep) {
          // reveal the next step; scroll only if it is below the screen
          nextStep.classList.remove('step-hidden');
          const r = nextStep.getBoundingClientRect();
          if (r.bottom > vh - 8) {
            const to = Math.min(y + r.bottom - vh + 32, bottom - vh);
            if (to > y) { lastJump = { top: to, at: Date.now() }; window.scrollTo({ top: to, behavior: 'instant' }); }
          }
          updateCount();
          return;
        } else if (bottom > y + vh + 4) target = Math.min(y + vh * 0.85, bottom - vh);
        else if (k + 1 < all.length) target = all[k + 1].offsetTop;
      } else if (y > top + 4) {
        target = Math.max(top, y - vh * 0.85);
      } else {
        const shownSteps = st.filter((el) => !isHidden(el));
        if (shownSteps.length) {
          shownSteps[shownSteps.length - 1].classList.add('step-hidden');
          updateCount();
          return;
        }
        if (k > 0) {
          // back to the previous slide in its final state, as in Beamer
          target = all[k - 1].offsetTop;
          stepsOf(all[k - 1]).forEach((el) => el.classList.remove('step-hidden'));
        }
      }
      if (target == null) return;
      lastJump = { top: target, at: Date.now() };
      window.scrollTo({ top: target, behavior: 'instant' });
      updateCount();
    });
  }

  function boot() {
    slides();
    document.querySelectorAll('[data-widget]').forEach((node) => {
      const fn = WIDGETS[node.dataset.widget];
      if (!fn) return;
      try { fn(node); } catch (e) { console.error('Widget failed:', node.dataset.widget, e); }
    });
    typeset(document.body);
    progressBar();
    fitSlides([...document.querySelectorAll('.slide')]);
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) window.scrollTo({ top: target.offsetTop, behavior: 'instant' });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.M105 = { SEQ, FUN, makePlot, makeFPlot };
})();
