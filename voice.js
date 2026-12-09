// CARRY voice entry: turns a spoken (or typed) Egyptian-Arabic sentence into production-log entries.
// Pure functions (no DOM) so they can be tested on their own. Exposed as window.CarryVoice.
(function (root) {
  const AR_DIGITS = {'٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '٫': '.'};
  function norm(s) {
    return String(s || '')
      .replace(/[ً-ْـ]/g, '')            // diacritics, tatweel
      .replace(/[٠-٩٫]/g, c => AR_DIGITS[c])
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .toLowerCase().replace(/[^\p{L}\p{N}:.\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  }
  const ONES = {'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'تنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'تلات': 3, 'اربعه': 4, 'اربع': 4, 'خمسه': 5, 'خمس': 5,
    'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7, 'تمانيه': 8, 'ثمانيه': 8, 'تمن': 8, 'تسعه': 9, 'تسع': 9};
  const TEENS = {'عشره': 10, 'عشر': 10, 'حداشر': 11, 'احداشر': 11, 'اتناشر': 12, 'اطناشر': 12, 'تلتاشر': 13, 'اربعتاشر': 14, 'اربعطاشر': 14, 'خمستاشر': 15, 'خمسطاشر': 15,
    'ستاشر': 16, 'سطاشر': 16, 'سبعتاشر': 17, 'سبعطاشر': 17, 'تمنتاشر': 18, 'تمنطاشر': 18, 'تسعتاشر': 19, 'تسعطاشر': 19};
  const TENS = {'عشرين': 20, 'تلاتين': 30, 'ثلاثين': 30, 'اربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'ثمانين': 80, 'تسعين': 90};
  const HUNDREDS = {'ميه': 100, 'مايه': 100, 'ميت': 100, 'ميتين': 200, 'متين': 200, 'تلتميه': 300, 'ربعميه': 400, 'خمسميه': 500};
  // spoken numbers -> digits ("خمسه وتلاتين" -> 35, "ميه وعشرين" -> 120)
  function wordsToDigits(t) {
    const val = w => ONES[w] ?? TEENS[w] ?? TENS[w] ?? HUNDREDS[w];
    const toks = t.split(' '), out = [];
    for (let i = 0; i < toks.length; i++) {
      let w = toks[i];
      const strip = x => (x.startsWith('و') && val(x.slice(1)) !== undefined) ? x.slice(1) : x;
      if (val(w) === undefined && val(strip(w)) !== undefined) w = strip(w);
      if (val(w) === undefined) { out.push(w); continue; }
      let n = val(w), j = i + 1;
      while (j < toks.length) {
        const nx = toks[j], v = val(strip(nx)), joined = nx === 'و' && j + 1 < toks.length ? val(toks[j + 1]) : undefined;
        const add = v !== undefined && nx.startsWith('و') ? v : joined;
        if (add === undefined) break;
        if (add >= n && !(n < 10 && add >= 20 && add < 100) && !(n >= 100)) break;
        n += add; j += (joined !== undefined && nx === 'و') ? 2 : 1;
      }
      out.push(String(n)); i = j - 1;
    }
    return out.join(' ');
  }
  function prep(text) { return wordsToDigits(norm(text)); }

  // clock times: "من 8 ل 12", "من 8 ونص الي 1", "8:30"; factory day, so 1..6 means afternoon
  function toClock(h, m) { h = +h; m = +(m || 0); if (h >= 1 && h <= 6) h += 12; if (h > 23 || m > 59) return null; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }
  const T = '(\\d{1,2})(?:[:.](\\d{2}))?(?:\\s*(?:و\\s*)?(نص|ربع|تلت))?';
  const frac = f => f === 'نص' ? 30 : f === 'ربع' ? 15 : f === 'تلت' ? 20 : 0;
  function parseTimes(t) {
    const re = new RegExp('(?:^|\\s)(?:من\\s*(?:الساعه\\s*)?)' + T + '\\s*(?:ل|لل|لحد|الي|لغايه|ل\\s*الساعه|الي\\s*الساعه|لحد\\s*الساعه)\\s*' + T + '(?=\\s|$)');
    const m = t.match(re);
    if (!m) return null;
    const s = toClock(m[1], m[2] || frac(m[3])), e = toClock(m[4], m[5] || frac(m[6]));
    return s && e ? {start: s, end: e, raw: m[0]} : null;
  }
  const PIECE = '(?:قطعه|قطع|حته|حتت|حتة|قطعة|شنطه|شنط)';
  const REJ = '(?:مرفوض|مرفوضه|رفض|بايظ|بايظه|بايظين|تالف|تالفه|هالك|عيب|معيوب)';
  function parseCounts(t) {
    let pieces = null, rejected = null;
    let m = t.match(new RegExp('(\\d+)\\s*' + REJ)) || t.match(new RegExp(REJ + '\\s*(\\d+)'));
    if (m) { rejected = +m[1]; t = t.replace(m[0], ' '); }
    m = t.match(new RegExp('(\\d+)\\s*' + PIECE)) || t.match(new RegExp('(?:خلص|عمل|طلع|انتاج)\\s*(\\d+)'));
    if (m) pieces = +m[1];
    return {pieces, rejected};
  }
  // ---- matching against the factory's own lists ----
  function wordsOf(s) { return norm(s).split(' ').filter(Boolean); }
  function findWorkers(t, workers) {
    const hits = [];
    workers.forEach(w => {
      const full = norm(w.name), first = full.split(' ')[0];
      let i = full.length > 1 ? t.indexOf(full) : -1, len = full.length;
      if (i < 0 && first.length > 2) {
        const sameFirst = workers.filter(x => norm(x.name).split(' ')[0] === first).length;
        if (sameFirst === 1) { const m = t.match(new RegExp('(?:^|\\s)(?:ال)?' + first + '(?=\\s|$)')); if (m) { i = m.index + (m[0].length - first.length); len = first.length; } }
      }
      if (i < 0 && w.code) {
        const c = String(+norm(w.code) || norm(w.code));
        const m = t.match(new RegExp('(?:عامل|كود|العامل)\\s*(?:رقم\\s*)?0*' + c + '(?=\\s|$)'));
        if (m) { i = m.index; len = m[0].length; }
      }
      if (i >= 0) hits.push({w, i, len});
    });
    hits.sort((a, b) => a.i - b.i);
    return hits.filter((h, k) => !hits.some((o, j) => j !== k && o.i <= h.i && o.i + o.len >= h.i + h.len && o.len > h.len));
  }
  function ambiguousNames(t, workers, hits) {
    const firsts = {}; workers.forEach(w => { const f = norm(w.name).split(' ')[0]; (firsts[f] = firsts[f] || []).push(w); });
    return Object.keys(firsts).filter(f => firsts[f].length > 1 && f.length > 2 && new RegExp('(?:^|\\s)' + f + '(?=\\s|$)').test(t) &&
      !hits.some(h => norm(h.w.name).split(' ')[0] === f && t.indexOf(norm(h.w.name)) >= 0)).map(f => firsts[f].map(w => w.name).join(' ولا '));
  }
  function findModel(t, models) {
    let best = null;
    models.forEach(m => {
      const n = norm(m.name), c = m.code ? norm(m.code) : '';
      if (n.length > 2 && t.includes(n) && (!best || n.length > best.len)) best = {m, len: n.length};
      if (c && new RegExp('(?:موديل|كود)\\s*' + c.replace(/[-.]/g, '\\$&') + '(?=\\s|$)').test(t) && !best) best = {m, len: c.length};
    });
    return best ? best.m : null;
  }
  function findStage(t, stages, modelId) {
    const list = stages.filter(s => (s.model_id || null) === (modelId || null));
    const m = t.match(/(?:مرحله|المرحله|خطوه)\s*(?:رقم\s*)?(\d+)/);
    if (m) { const s = list.find(x => +x.display_order === +m[1]); return s ? {s, how: 'num'} : {s: null, how: 'num-missing', n: +m[1]}; }
    // by name: the stage whose words are most covered by the sentence
    const tw = new Set(t.split(' ')); let best = null;
    list.forEach(s => {
      const sw = wordsOf(s.name).filter(w => w.length > 1 && !/^\d+$/.test(w)); if (!sw.length) return;
      const hit = sw.filter(w => tw.has(w) || tw.has('ال' + w) || (w.startsWith('ال') && tw.has(w.slice(2)))).length, score = hit / sw.length;
      if (hit && score >= 0.6 && (!best || score > best.score || (score === best.score && sw.length > best.n))) best = {s, score, n: sw.length};
    });
    return best ? {s: best.s, how: 'name'} : null;
  }
  function findOrder(t, orders) {
    const m = t.match(/(?:امر|الامر|mo)\s*(?:رقم\s*)?-?\s*(\d+)/);
    if (!m) return null;
    const o = orders.find(x => +String(x.order_no).replace(/\D/g, '') === +m[1]);
    return o ? o.order_no : 'MO-' + String(m[1]).padStart(3, '0');
  }

  // main: sentence -> entries [{worker, model, stage, start, end, pieces, rejected, order_no, issues:[]}]
  function parse(text, ctx) {
    const t = prep(text), hits = findWorkers(t, ctx.workers || []);
    const model = findModel(t, ctx.models || []);
    const shared = {times: parseTimes(t)};
    const amb = ambiguousNames(t, ctx.workers || [], hits);
    const chunks = hits.length ? hits.map((h, k) => ({w: h.w, txt: t.slice(h.i, k + 1 < hits.length ? hits[k + 1].i : t.length)})) : [{w: null, txt: t}];
    const prefix = hits.length ? t.slice(0, hits[0].i) : '';   // said once before the names: applies to everyone
    const out = chunks.map(ch => {
      const mdl = findModel(ch.txt, ctx.models || []) || model;
      const modelId = mdl ? mdl.id : (ctx.defaultModel || null);
      let st = findStage(ch.txt, ctx.stages || [], modelId);
      if ((!st || !st.s) && prefix) { const ps = findStage(prefix, ctx.stages || [], modelId); if (ps && (ps.s || !st)) st = ps; }
      const tm = parseTimes(ch.txt) || shared.times;
      const cnt = parseCounts(tm ? ch.txt.replace(tm.raw, ' ') : ch.txt);
      const issues = [];
      if (!ch.w) issues.push(amb.length ? 'مين فيهم: ' + amb.join('، ') + '؟' : 'مش لاقي اسم العامل');
      if (!st || !st.s) issues.push(st && st.how === 'num-missing' ? 'مفيش مرحلة رقم ' + st.n + ' في الموديل ده' : 'مش لاقي المرحلة');
      if (!tm) issues.push('الوقت مش واضح');
      if (cnt.pieces === null) issues.push('عدد القطع مش واضح');
      return {worker_id: ch.w ? ch.w.id : '', model_id: modelId || '', stage_id: st && st.s ? st.s.id : '', start_time: tm ? tm.start : '', end_time: tm ? tm.end : '',
        pieces: cnt.pieces, rejected: cnt.rejected ?? 0, order_no: findOrder(ch.txt, ctx.orders || []) || findOrder(t, ctx.orders || []) || '', issues, heard: ch.txt};
    });
    if (hits.length && amb.length) out.push({worker_id: '', model_id: model ? model.id : (ctx.defaultModel || ''), stage_id: '', start_time: '', end_time: '', pieces: null, rejected: 0, order_no: '', issues: ['مين فيهم: ' + amb.join('، ') + '؟'], heard: ''});
    return out;
  }
  root.CarryVoice = {norm, prep, parse, parseTimes, parseCounts};
})(typeof window !== 'undefined' ? window : globalThis);
