{
// ---------- setup ----------
const SUPABASE_URL = 'https://alihfjpamofnyxhjxoku.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFsaWhmanBhbW9mbnl4aGp4b2t1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MzA1OTUsImV4cCI6MjExMjMwNjU5NX0.P8JK9lmmYK3wbAPgcr6NcPZF8g7FjLALx1Fks-Ge97k';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (v, d = 2) => (v === null || v === undefined || v === '' || isNaN(v)) ? '' : Number(v).toLocaleString('en-US', {maximumFractionDigits: d});
const p2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const today = () => ymd(new Date());
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d); };
const dayLabel = s => parseDay(s).toLocaleDateString('ar-EG-u-nu-latn', {weekday: 'long', day: 'numeric', month: 'long'});
const hm = t => String(t || '').slice(0, 5);
const OT = 10; // hours per day before overtime (same hourly rate)

const ROLES = {owner: 'صاحب المصنع', accountant: 'محاسب', supervisor: 'مشرف إنتاج'};
const CAN = {
  attW: ['owner', 'accountant', 'supervisor'], attD: ['owner', 'accountant'],
  logW: ['owner', 'supervisor'], logD: ['owner'],
  ordW: ['owner', 'accountant'], ordD: ['owner', 'accountant'],
  recW: ['owner', 'supervisor'], recD: ['owner'],
  money: ['owner', 'accountant']
};
const STATUSES = ['جديد', 'قيد التنفيذ', 'منتهي', 'ملغي'];
const S = {user: null, role: null, view: 'home', day: today(), edit: null, ord: null, ordFilter: 'open', newOrd: false,
  ref: {workers: [], models: [], stages: [], clients: [], orders: [], materials: []}};
const can = k => CAN[k].includes(S.role);

function mem(k, v) {
  try { if (v === undefined) return localStorage.getItem('carry.' + k); localStorage.setItem('carry.' + k, v); } catch (e) { return null; }
}
let toastT;
function toast(msg, bad) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast on' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, bad ? 5000 : 2500);
}
function errMsg(e) {
  const m = (e && (e.message || e.error_description)) || String(e || '');
  if (/row-level security|permission denied/i.test(m)) return 'مش مسموحلك تعمل ده بدورك الحالي.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'مفيش اتصال بالنت. جرّب تاني.';
  if (/violates foreign key/i.test(m)) return 'مينفعش تمسحه لأن فيه بيانات تانية مربوطة بيه.';
  if (/duplicate key/i.test(m)) return 'الرقم ده موجود قبل كده.';
  if (/violates check constraint/i.test(m)) return 'فيه قيمة مش مقبولة. راجع الأرقام.';
  return m;
}
const bad = (e) => { toast(errMsg(e), true); };

// two-tap delete: first tap asks, second tap deletes
function armDelete(btn, run) {
  btn.addEventListener('click', async () => {
    if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = 'متأكد؟'; setTimeout(() => { btn.dataset.armed = ''; btn.textContent = 'حذف'; }, 4000); return; }
    btn.disabled = true; await run(); btn.disabled = false;
  });
}
async function del(table, id) {
  const {data, error} = await sb.from(table).delete().eq('id', id).select('id');
  if (error) { bad(error); return false; }
  if (!data || !data.length) { toast('مش مسموحلك تحذف ده بدورك الحالي.', true); return false; }
  toast('اتحذف.'); return true;
}

// table: cols = [label, fn(row) -> text, 'n' for numbers]; acts(row) -> trusted html
function table(rows, cols, opts = {}) {
  if (!rows.length) return '<div class="empty">' + esc(opts.empty || 'مفيش بيانات.') + '</div>';
  const head = '<thead><tr>' + cols.map(c => '<th' + (c[2] ? ' class="n"' : '') + '>' + esc(c[0]) + '</th>').join('') + (opts.acts ? '<th></th>' : '') + '</tr></thead>';
  const body = '<tbody>' + rows.map(r => '<tr' + (opts.sel && opts.sel(r) ? ' class="sel"' : '') + '>' +
    cols.map((c, i) => '<td data-l="' + esc(c[0]) + '" class="' + (i === 0 ? 'first ' : '') + (c[2] ? 'n' : '') + '">' + (c[3] ? '<span dir="ltr" class="nw">' + esc(c[1](r)) + '</span>' : esc(c[1](r))) + '</td>').join('') +
    (opts.acts ? '<td class="a">' + opts.acts(r) + '</td>' : '') + '</tr>').join('') + '</tbody>';
  const foot = opts.foot ? '<tfoot><tr><td colspan="' + (cols.length + (opts.acts ? 1 : 0)) + '">' + esc(opts.foot) + '</td></tr></tfoot>' : '';
  return '<div class="tw"><table class="stack">' + head + body + foot + '</table></div>';
}
const opt = (v, t, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(t) + '</option>';
const wName = w => (w.code ? w.code + ' - ' : '') + w.name;

// ---------- reference data ----------
async function loadRef() {
  const r = await Promise.all([
    sb.from('workers').select('id,code,name,dept,hourly_rate,active_status').order('code'),
    sb.from('models').select('id,code,name,price_per_piece,client_id').order('name'),
    sb.from('stages').select('id,name,display_order,model_id,price_per_piece,dept').order('display_order'),
    sb.from('clients').select('id,name,phone,notes').order('name'),
    sb.from('orders').select('*').order('order_no', {ascending: false}),
    sb.from('materials').select('id,model_id,name,quantity_per_piece,unit,notes').order('name')
  ]);
  const e = r.find(x => x.error); if (e) throw e.error;
  [S.ref.workers, S.ref.models, S.ref.stages, S.ref.clients, S.ref.orders, S.ref.materials] = r.map(x => x.data);
}
const byId = (list, id) => list.find(x => x.id === id);
const lastStage = modelId => Math.max(0, ...S.ref.stages.filter(s => s.model_id === modelId).map(s => +s.display_order || 0));
const openOrders = () => S.ref.orders.filter(o => o.status !== 'منتهي' && o.status !== 'ملغي');

function dayNav() {
  return '<div class="dayNav"><button class="ghost sm" id="dPrev" aria-label="اليوم اللي قبل">→</button>' +
    '<input type="date" id="dPick" value="' + esc(S.day) + '" aria-label="اليوم">' +
    '<button class="ghost sm" id="dNext" aria-label="اليوم اللي بعد">←</button>' +
    (S.day !== today() ? '<button class="ghost sm" id="dToday">النهارده</button>' : '') + '</div>';
}
function bindDayNav(redraw) {
  const go = d => { if (!d) return; S.day = d; S.edit = null; redraw(); };
  $('dPrev').onclick = () => go(addDays(S.day, -1));
  $('dNext').onclick = () => go(addDays(S.day, 1));
  $('dPick').onchange = e => go(e.target.value);
  if ($('dToday')) $('dToday').onclick = () => go(today());
}

// ---------- view: home ----------
async function vHome() {
  const v = $('view');
  v.innerHTML = '<h1>لوحة المصنع</h1><p class="mute" id="st">بيحمّل…</p><div class="kpis" id="kp"></div>' +
    '<div class="grid"><section class="box"><h2>أوامر التصنيع المفتوحة</h2><div id="hOrd"></div></section>' +
    '<section class="box"><h2>العمال</h2><div id="hW"></div></section>' +
    '<section class="box"><h2>الموديلات</h2><div id="hM"></div></section>' +
    '<section class="box"><h2>آخر سجلات الإنتاج</h2><div id="hL"></div></section></div>';
  const {data: logs, error} = await sb.from('production_logs').select('work_date,worker_name_snapshot,stage_name_snapshot,hours,pieces,rejected').order('work_date', {ascending: false}).limit(15);
  if (S.view !== 'home') return;
  if (error) { $('st').textContent = errMsg(error); return; }
  const oo = openOrders(), money = can('money');
  const sc = {}; S.ref.stages.forEach(s => { if (s.model_id) sc[s.model_id] = (sc[s.model_id] || 0) + 1; });
  $('st').textContent = dayLabel(today());
  $('kp').innerHTML = [['أوامر مفتوحة', oo.length, 1], ['عمال', S.ref.workers.filter(w => w.active_status !== 'متوقف').length], ['موديلات', S.ref.models.length], ['مراحل', S.ref.stages.length]]
    .map(k => '<div class="kpi' + (k[2] ? ' key' : '') + '"><b>' + esc(fmt(k[1])) + '</b>' + esc(k[0]) + '</div>').join('');
  $('hOrd').innerHTML = table(oo, [['رقم', o => o.order_no, 0, 1], ['العميل', o => o.client_name_snapshot], ['الموديل', o => o.model_name_snapshot], ['الكمية', o => fmt(o.quantity), 1], ['التسليم', o => o.due_date || '', 0, 1], ['الحالة', o => o.status]], {empty: 'مفيش أوامر مفتوحة.'});
  const wc = [['كود', w => w.code], ['الاسم', w => w.name], ['القسم', w => w.dept || '']];
  if (money) wc.push(['سعر الساعة', w => fmt(w.hourly_rate), 1]);
  wc.push(['الحالة', w => w.active_status || '']);
  $('hW').innerHTML = table(S.ref.workers, wc);
  const mc = [['كود', m => m.code || ''], ['الموديل', m => m.name]];
  if (money) mc.push(['سعر القطعة', m => fmt(m.price_per_piece), 1]);
  mc.push(['مراحل', m => fmt(sc[m.id] || 0), 1]);
  $('hM').innerHTML = table(S.ref.models, mc);
  $('hL').innerHTML = table(logs, [['التاريخ', l => l.work_date, 0, 1], ['العامل', l => l.worker_name_snapshot], ['المرحلة', l => l.stage_name_snapshot], ['ساعات', l => fmt(l.hours), 1], ['قطع', l => fmt(l.pieces), 1], ['مرفوض', l => fmt(l.rejected), 1]]);
}

// ---------- view: attendance ----------
async function vAttendance() {
  const v = $('view'), w = can('attW');
  v.innerHTML = '<div class="head"><div><h1>الحضور</h1><p class="mute" style="margin:4px 0 0">' + esc(dayLabel(S.day)) + '</p></div>' + dayNav() + '</div>' +
    '<div class="split">' + (w ? '<section class="box form" id="aForm"></section>' : '') + '<section class="box"><h2>حضور اليوم</h2><div id="aList"><p class="mute">بيحمّل…</p></div></section></div>';
  bindDayNav(vAttendance);
  const {data, error} = await sb.from('attendance').select('*').eq('work_date', S.day).order('start_time');
  if (S.view !== 'attendance') return;
  if (error) { $('aList').textContent = errMsg(error); return; }
  const rows = data, money = can('money');
  // per worker day totals (overtime = hours above 10, paid at the same rate)
  const tot = {}; rows.forEach(r => { tot[r.worker_id] = (tot[r.worker_id] || 0) + Number(r.hours); });
  const shown = {};
  const cols = [['العامل', r => r.worker_name_snapshot], ['من - إلى', r => hm(r.start_time) + ' - ' + hm(r.end_time), 0, 1], ['ساعات', r => fmt(r.hours), 1],
    ['سهر', r => { if (shown[r.worker_id]) return ''; shown[r.worker_id] = 1; const o = tot[r.worker_id] - OT; return o > 0 ? fmt(o) : ''; }, 1]];
  if (money) cols.push(['الأجر', r => fmt(r.hours * r.hourly_rate_snapshot), 1]);
  const H = rows.reduce((x, r) => x + Number(r.hours), 0), W = rows.reduce((x, r) => x + r.hours * r.hourly_rate_snapshot, 0);
  const otT = Object.values(tot).reduce((x, h) => x + Math.max(0, h - OT), 0);
  $('aList').innerHTML = table(rows, cols, {
    empty: 'لسه مفيش حضور متسجل اليوم ده.', sel: r => r.id === S.edit,
    acts: r => (w ? '<button class="ghost sm" data-ed="' + esc(r.id) + '">تعديل</button> ' : '') + (can('attD') ? '<button class="danger sm" data-del="' + esc(r.id) + '">حذف</button>' : ''),
    foot: rows.length ? 'الإجمالي: ' + Object.keys(tot).length + ' عامل · ' + fmt(H) + ' ساعة' + (otT > 0 ? ' · سهر ' + fmt(otT) : '') + (money ? ' · أجور ' + fmt(W) + ' جنيه' : '') : ''
  }) + (() => {
    const missing = S.ref.workers.filter(x => x.active_status !== 'متوقف' && !tot[x.id]);
    return missing.length ? '<p class="notyet">لسه مسجلوش حضور: ' + esc(missing.map(x => x.name).join('، ')) + '</p>' : '';
  })();
  $('aList').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { S.edit = b.dataset.ed; drawAttForm(rows); $('aList').querySelectorAll('tr').forEach(tr => tr.classList.toggle('sel', !!tr.querySelector('[data-ed="' + S.edit + '"]'))); $('aForm').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  $('aList').querySelectorAll('[data-del]').forEach(b => armDelete(b, async () => { if (await del('attendance', b.dataset.del)) { if (S.edit === b.dataset.del) S.edit = null; vAttendance(); } }));
  if (w) drawAttForm(rows);
}
function drawAttForm(rows) {
  const f = $('aForm'), r = S.edit ? rows.find(x => x.id === S.edit) : null;
  const done = {}; rows.forEach(x => done[x.worker_id] = 1);
  const ws = S.ref.workers.filter(x => x.active_status !== 'متوقف' || (r && r.worker_id === x.id));
  f.innerHTML = '<h2>' + (r ? 'تعديل حضور' : 'تسجيل حضور') + '</h2><p class="hint">من جهاز البصمة. الساعات بعد ' + OT + ' ساعات في اليوم بتتحسب سهر بنفس سعر الساعة.</p>' +
    '<div class="fld"><label for="aW">العامل</label><select id="aW"><option value="">اختار العامل</option>' +
    ws.map(x => opt(x.id, wName(x) + (done[x.id] && !(r && r.worker_id === x.id) ? ' ✓' : ''), r && r.worker_id === x.id)).join('') + '</select></div>' +
    '<div class="row2"><div class="fld"><label for="aS">الحضور</label><input type="time" id="aS" value="' + esc(r ? hm(r.start_time) : (mem('aS') || '08:00')) + '"></div>' +
    '<div class="fld"><label for="aE">الانصراف</label><input type="time" id="aE" value="' + esc(r ? hm(r.end_time) : (mem('aE') || '18:00')) + '"></div></div>' +
    '<p class="hint" id="aH"></p><div class="acts"><button id="aSave">' + (r ? 'حفظ التعديل' : 'حفظ') + '</button>' + (r ? '<button class="ghost" id="aCancel">إلغاء</button>' : '') + '</div>';
  const calc = () => { const s = $('aS').value, e = $('aE').value; if (!s || !e) return $('aH').textContent = '';
    let d = (+e.slice(0, 2) * 60 + +e.slice(3, 5)) - (+s.slice(0, 2) * 60 + +s.slice(3, 5)); if (d < 0) d += 1440;
    $('aH').textContent = '= ' + fmt(d / 60) + ' ساعة' + (d / 60 > OT ? ' (منها سهر ' + fmt(d / 60 - OT) + ')' : '') + (e < s ? ' · بعد نص الليل' : ''); };
  $('aS').oninput = $('aE').oninput = calc; calc();
  if (r) $('aCancel').onclick = () => { S.edit = null; vAttendance(); };
  $('aSave').onclick = async () => {
    const p = {work_date: S.day, worker_id: $('aW').value, start_time: $('aS').value, end_time: $('aE').value};
    if (!p.worker_id || !p.start_time || !p.end_time) return toast('اختار العامل واكتب وقت الحضور والانصراف.', true);
    $('aSave').disabled = true;
    const q = r ? sb.from('attendance').update(p).eq('id', r.id).select('id') : sb.from('attendance').insert(p).select('id');
    const {data, error} = await q; $('aSave').disabled = false;
    if (error) return bad(error);
    if (!data.length) return toast('مش مسموحلك تعدّل ده بدورك الحالي.', true);
    mem('aS', p.start_time); mem('aE', p.end_time);
    toast(r ? 'اتعدّل.' : 'اتسجل حضور ' + (byId(S.ref.workers, p.worker_id) || {}).name + '.');
    S.edit = null; vAttendance();
  };
}

// ---------- view: production ----------
async function vProduction() {
  const v = $('view'), w = can('logW');
  v.innerHTML = '<div class="head"><div><h1>الإنتاج اليومي</h1><p class="mute" style="margin:4px 0 0">' + esc(dayLabel(S.day)) + ' · لتقييم العامل وتكلفة المراحل، مش للأجور</p></div>' + dayNav() + '</div>' +
    '<div class="split">' + (w ? '<section class="box form" id="pForm"></section>' : '') + '<section class="box"><h2>شغل اليوم</h2><div id="pList"><p class="mute">بيحمّل…</p></div></section></div>';
  bindDayNav(vProduction);
  const {data, error} = await sb.from('production_logs').select('*').eq('work_date', S.day).order('start_time');
  if (S.view !== 'production') return;
  if (error) { $('pList').textContent = errMsg(error); return; }
  const rows = data, money = can('money');
  const cols = [['العامل', r => r.worker_name_snapshot], ['المرحلة', r => r.stage_name_snapshot + (r.model_name_snapshot ? ' · ' + r.model_name_snapshot : '')],
    ['الوقت', r => hm(r.start_time) + ' - ' + hm(r.end_time), 0, 1], ['ساعات', r => fmt(r.hours), 1], ['قطع', r => fmt(r.pieces), 1], ['مرفوض', r => fmt(r.rejected), 1],
    ['قطعة/ساعة', r => r.hours > 0 ? fmt(r.pieces / r.hours, 1) : '', 1], ['أمر', r => r.order_no || '', 0, 1]];
  if (money) cols.push(['تكلفة', r => fmt(r.hours * r.hourly_rate_snapshot), 1]);
  const P = rows.reduce((x, r) => x + Number(r.pieces), 0), R = rows.reduce((x, r) => x + Number(r.rejected), 0), H = rows.reduce((x, r) => x + Number(r.hours), 0);
  $('pList').innerHTML = table(rows, cols, {
    empty: 'لسه مفيش شغل متسجل اليوم ده.', sel: r => r.id === S.edit,
    acts: r => (w ? '<button class="ghost sm" data-ed="' + esc(r.id) + '">تعديل</button> ' : '') + (can('logD') ? '<button class="danger sm" data-del="' + esc(r.id) + '">حذف</button>' : ''),
    foot: rows.length ? 'الإجمالي: ' + fmt(P) + ' قطعة · مرفوض ' + fmt(R) + (P + R > 0 ? ' (' + fmt(R / (P + R) * 100, 1) + '%)' : '') + ' · ' + fmt(H) + ' ساعة' : ''
  });
  $('pList').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { S.edit = b.dataset.ed; drawLogForm(rows); $('pList').querySelectorAll('tr').forEach(tr => tr.classList.toggle('sel', !!tr.querySelector('[data-ed="' + S.edit + '"]'))); $('pForm').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  $('pList').querySelectorAll('[data-del]').forEach(b => armDelete(b, async () => { if (await del('production_logs', b.dataset.del)) { if (S.edit === b.dataset.del) S.edit = null; vProduction(); } }));
  if (w) drawLogForm(rows);
}
function drawLogForm(rows) {
  const f = $('pForm'), r = S.edit ? rows.find(x => x.id === S.edit) : null;
  const ws = S.ref.workers.filter(x => x.active_status !== 'متوقف' || (r && r.worker_id === x.id));
  const saved = mem('pM');
  const mSel = r ? (r.model_id || '') : (saved !== null && (saved === '' || byId(S.ref.models, saved)) ? saved : ((S.ref.models[0] || {}).id || ''));
  f.innerHTML = '<h2>' + (r ? 'تعديل سجل' : 'تسجيل شغل') + '</h2>' +
    '<div class="fld"><label for="pW">العامل</label><select id="pW"><option value="">اختار العامل</option>' + ws.map(x => opt(x.id, wName(x), r && r.worker_id === x.id)).join('') + '</select></div>' +
    '<div class="fld"><label for="pM">الموديل</label><select id="pM">' + S.ref.models.map(m => opt(m.id, m.name + (m.code ? ' (' + m.code + ')' : ''), m.id === mSel)).join('') + opt('', 'مراحل مش مربوطة بموديل', mSel === '') + '</select></div>' +
    '<div class="fld"><label for="pSt">المرحلة</label><select id="pSt"></select></div>' +
    '<div class="fld"><label for="pO">أمر التصنيع</label><select id="pO"></select></div>' +
    '<div class="row2"><div class="fld"><label for="pS">دخل المرحلة</label><input type="time" id="pS" value="' + esc(r ? hm(r.start_time) : (mem('pS') || '08:00')) + '"></div>' +
    '<div class="fld"><label for="pE">خرج منها</label><input type="time" id="pE" value="' + esc(r ? hm(r.end_time) : (mem('pE') || '')) + '"></div></div>' +
    '<div class="row2"><div class="fld"><label for="pP">القطع اللي خلّصها</label><input type="number" inputmode="numeric" min="0" id="pP" value="' + esc(r ? +r.pieces : '') + '"></div>' +
    '<div class="fld"><label for="pR">المرفوض</label><input type="number" inputmode="numeric" min="0" id="pR" value="' + esc(r ? +r.rejected : '') + '"></div></div>' +
    '<div class="acts"><button id="pSave">' + (r ? 'حفظ التعديل' : 'حفظ') + '</button>' + (r ? '<button class="ghost" id="pCancel">إلغاء</button>' : '') + '</div>';
  const fillStages = () => {
    const m = $('pM').value || null;
    const st = S.ref.stages.filter(s => (s.model_id || null) === m).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    const last = m ? lastStage(m) : -1;
    $('pSt').innerHTML = (st.length ? '<option value="">اختار المرحلة</option>' : '<option value="">مفيش مراحل للموديل ده</option>') +
      st.map(s => opt(s.id, (s.display_order ? s.display_order + '. ' : '') + s.name + (s.display_order > 0 && s.display_order === last ? ' (آخر مرحلة)' : ''), r && r.stage_id === s.id)).join('');
    const oo = openOrders().filter(o => m && o.model_id === m);
    let html = '<option value="">بدون أمر</option>' + oo.map(o => opt(o.order_no, o.order_no + ' · ' + o.client_name_snapshot + ' · ' + fmt(o.quantity) + ' قطعة', r ? r.order_no === o.order_no : oo.length === 1)).join('');
    if (r && r.order_no && !oo.some(o => o.order_no === r.order_no)) html += opt(r.order_no, r.order_no, true);
    $('pO').innerHTML = html;
  };
  $('pM').onchange = () => { mem('pM', $('pM').value); fillStages(); };
  fillStages();
  if (r) $('pCancel').onclick = () => { S.edit = null; vProduction(); };
  $('pSave').onclick = async () => {
    const p = {work_date: S.day, worker_id: $('pW').value, stage_id: $('pSt').value, order_no: $('pO').value || null, start_time: $('pS').value, end_time: $('pE').value,
      pieces: Number($('pP').value || 0), rejected: Number($('pR').value || 0)};
    if (!$('pM').value) p.model_id = null;
    if (!p.worker_id || !p.stage_id || !p.start_time || !p.end_time) return toast('كمّل العامل والمرحلة ووقت الدخول والخروج.', true);
    if (p.pieces < 0 || p.rejected < 0) return toast('العدد ميبقاش بالسالب.', true);
    $('pSave').disabled = true;
    const q = r ? sb.from('production_logs').update(p).eq('id', r.id).select('id') : sb.from('production_logs').insert(p).select('id');
    const {data, error} = await q; $('pSave').disabled = false;
    if (error) return bad(error);
    if (!data.length) return toast('مش مسموحلك تعدّل ده بدورك الحالي.', true);
    mem('pS', p.end_time); mem('pE', '');
    toast(r ? 'اتعدّل.' : 'اتسجل.');
    S.edit = null; vProduction();
  };
}

// ---------- view: orders ----------
async function vOrders() {
  const v = $('view'), w = can('ordW');
  v.innerHTML = '<div class="head"><h1>أوامر التصنيع</h1>' + (w ? '<button id="oNew">+ أمر جديد</button>' : '') + '</div>' +
    '<div class="seg" role="group" aria-label="عرض"><button data-f="open" aria-pressed="' + (S.ordFilter === 'open') + '">المفتوحة</button><button data-f="all" aria-pressed="' + (S.ordFilter === 'all') + '">الكل</button></div>' +
    '<div class="split"><section class="box" id="oSide"><div id="oList" class="olist"><p class="mute">بيحمّل…</p></div></section><section class="box" id="oDet"></section></div>';
  if (w) $('oNew').onclick = () => { S.newOrd = true; S.ord = null; drawOrders(); $('oDet').scrollIntoView({behavior: 'smooth', block: 'start'}); };
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { S.ordFilter = b.dataset.f; vOrders(); });
  const [lg, rc] = await Promise.all([
    sb.from('production_logs').select('order_no,stage_id,stage_order_snapshot,pieces,rejected,hours,hourly_rate_snapshot').not('order_no', 'is', null),
    sb.from('receipts').select('*').order('receipt_date', {ascending: false})
  ]);
  if (S.view !== 'orders') return;
  if (lg.error || rc.error) { $('oList').textContent = errMsg(lg.error || rc.error); return; }
  S.oLogs = lg.data; S.oRec = rc.data;
  drawOrders();
}
function ordStats(o) {
  const no = String(o.order_no).trim().toLowerCase(), last = lastStage(o.model_id), t = {fin: 0, rej: 0, cost: 0, hrs: 0};
  S.oLogs.filter(l => String(l.order_no || '').trim().toLowerCase() === no).forEach(l => {
    const st = byId(S.ref.stages, l.stage_id), od = st ? (+st.display_order || 0) : (+l.stage_order_snapshot || 0);
    t.rej += +l.rejected; t.hrs += +l.hours; t.cost += l.hours * l.hourly_rate_snapshot;
    if (od > 0 && od === last) t.fin += +l.pieces;
  });
  t.mats = S.ref.materials.filter(m => m.model_id === o.model_id).map(m => {
    const req = o.quantity * m.quantity_per_piece, rec = S.oRec.filter(r => r.order_id === o.id && r.material_id === m.id).reduce((x, r) => x + Number(r.quantity), 0);
    return {m, req, rec, short: Math.round((req - rec) * 100) / 100};
  });
  t.late = !!(o.due_date && o.due_date < today() && o.status !== 'منتهي' && o.status !== 'ملغي');
  return t;
}
const stChip = s => s === 'منتهي' ? 'green' : s === 'ملغي' ? 'gray' : s === 'قيد التنفيذ' ? '' : 'gray';
function drawOrders() {
  const list = (S.ordFilter === 'open' ? openOrders() : S.ref.orders);
  $('oList').innerHTML = list.length ? list.map(o => {
    const t = ordStats(o), pc = o.quantity > 0 ? Math.min(100, Math.round(t.fin / o.quantity * 100)) : 0;
    return '<button class="ocard' + (S.ord === o.id ? ' on' : '') + '" data-o="' + esc(o.id) + '"><div class="l1"><span class="nw">' + esc(o.order_no) + '</span><span>' +
      (t.late ? '<span class="chip red">متأخر</span> ' : '') + '<span class="chip ' + stChip(o.status) + '">' + esc(o.status) + '</span></span></div>' +
      '<div class="l2">' + esc(o.client_name_snapshot || '') + ' · ' + esc(o.model_name_snapshot || '') + '</div>' +
      '<div class="l2"><span class="nw">' + esc(fmt(t.fin)) + ' / ' + esc(fmt(o.quantity)) + ' قطعة منتهية</span>' + (o.due_date ? ' · تسليم <span dir="ltr" class="nw">' + esc(o.due_date) + '</span>' : '') + '</div>' +
      '<div class="bar"><i style="width:' + pc + '%"></i></div></button>';
  }).join('') : '<div class="empty">' + (S.ordFilter === 'open' ? 'مفيش أوامر مفتوحة.' : 'مفيش أوامر لسه.') + '</div>';
  $('oList').querySelectorAll('[data-o]').forEach(b => b.onclick = () => { S.ord = b.dataset.o; S.newOrd = false; drawOrders(); $('oDet').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  if (S.newOrd) return drawNewOrder();
  const o = S.ord && byId(S.ref.orders, S.ord);
  if (!o) { $('oDet').innerHTML = '<p class="mute">اختار أمر من القايمة عشان تشوف تفاصيله والخامات المستلمة.</p>'; return; }
  drawOrder(o);
}
function drawNewOrder() {
  const d = $('oDet');
  d.innerHTML = '<h2>أمر تصنيع جديد</h2><p class="hint">رقم الأمر بيتعمل تلقائي (MO-001، MO-002…).</p>' +
    '<div class="fld"><label for="nC">العميل</label><select id="nC"><option value="">اختار العميل</option>' + S.ref.clients.map(c => opt(c.id, c.name)).join('') + '</select></div>' +
    '<div class="fld"><label for="nM">الموديل</label><select id="nM"><option value="">اختار الموديل</option>' + S.ref.models.map(m => opt(m.id, m.name + (m.code ? ' (' + m.code + ')' : ''))).join('') + '</select></div>' +
    '<div class="fld"><label for="nQ">الكمية (قطعة)</label><input type="number" inputmode="numeric" min="1" id="nQ"></div>' +
    '<div class="row2"><div class="fld"><label for="nD">تاريخ الأمر</label><input type="date" id="nD" value="' + today() + '"></div>' +
    '<div class="fld"><label for="nDue">تاريخ التسليم</label><input type="date" id="nDue"></div></div>' +
    '<div class="fld"><label for="nN">ملاحظات</label><textarea id="nN"></textarea></div>' +
    '<p class="hint" id="nMat"></p><div class="acts"><button id="nSave">إنشاء الأمر</button><button class="ghost" id="nCancel">إلغاء</button></div>';
  $('nM').onchange = () => { const m = byId(S.ref.models, $('nM').value); if (m && m.client_id && !$('nC').value) $('nC').value = m.client_id;
    const n = S.ref.materials.filter(x => x.model_id === $('nM').value).length; $('nMat').textContent = $('nM').value ? (n ? 'الموديل ده ليه ' + n + ' لوازم، وهتظهر المطلوبة منها بعد الإنشاء.' : 'الموديل ده لسه مالوش لوازم متسجلة.') : ''; };
  $('nCancel').onclick = () => { S.newOrd = false; drawOrders(); };
  $('nSave').onclick = async () => {
    const p = {client_id: $('nC').value, model_id: $('nM').value, quantity: Number($('nQ').value), order_date: $('nD').value || today(), due_date: $('nDue').value || null, notes: $('nN').value.trim() || null};
    if (!p.client_id || !p.model_id || !(p.quantity > 0)) return toast('اختار العميل والموديل واكتب الكمية.', true);
    $('nSave').disabled = true;
    const {data, error} = await sb.from('orders').insert(p).select('id,order_no');
    $('nSave').disabled = false;
    if (error) return bad(error);
    toast('اتعمل أمر ' + data[0].order_no + '.');
    await loadRef(); S.newOrd = false; S.ord = data[0].id; S.ordFilter = 'open'; vOrders();
  };
}
function drawOrder(o) {
  const d = $('oDet'), t = ordStats(o), money = can('money'), q = Number(o.quantity);
  const pc = n => q ? ' (' + Math.round(n / q * 100) + '%)' : '';
  let h = '<div class="head" style="margin-bottom:6px"><h2 class="nw">' + esc(o.order_no) + '</h2>' + (t.late ? '<span class="chip red">متأخر عن ميعاد التسليم</span>' : '') + '</div>' +
    '<p class="mute" style="margin:0">' + esc(o.client_name_snapshot || '') + ' · ' + esc(o.model_name_snapshot || '') + ' · من <span dir="ltr" class="nw">' + esc(o.order_date) + '</span>' + (o.due_date ? ' · تسليم <span dir="ltr" class="nw">' + esc(o.due_date) + '</span>' : '') + '</p>' +
    (o.notes ? '<p style="margin:6px 0 0">' + esc(o.notes) + '</p>' : '') +
    '<div class="kpis"><div class="kpi"><b>' + esc(fmt(q)) + '</b>المطلوب</div><div class="kpi key"><b>' + esc(fmt(t.fin)) + '</b>منتهي' + esc(pc(t.fin)) + '</div>' +
    '<div class="kpi' + (t.rej ? ' bad' : '') + '"><b>' + esc(fmt(t.rej)) + '</b>مرفوض</div>' + (money ? '<div class="kpi"><b>' + esc(fmt(t.cost, 0)) + '</b>تكلفة المراحل (جنيه)</div>' : '') + '</div>';
  if (can('ordW')) h += '<div class="row2"><div class="fld"><label for="oSt">الحالة</label><select id="oSt">' + STATUSES.map(s => opt(s, s, s === o.status)).join('') + '</select></div>' +
    '<div class="fld"><label for="oDue">تاريخ التسليم</label><input type="date" id="oDue" value="' + esc(o.due_date || '') + '"></div></div>' +
    '<div class="acts"><button class="ghost" id="oUpd">حفظ الحالة والتاريخ</button>' + (can('ordD') ? '<button class="danger" id="oDel">حذف</button>' : '') + '</div>';
  h += '<h3 style="margin-top:22px">اللوازم: المطلوب والمستلم من العميل</h3>';
  h += t.mats.length ? table(t.mats, [['الخامة', x => x.m.name], ['للقطعة', x => fmt(x.m.quantity_per_piece, 4) + ' ' + (x.m.unit || ''), 1], ['المطلوب', x => fmt(x.req) + ' ' + (x.m.unit || ''), 1],
    ['المستلم', x => fmt(x.rec) + ' ' + (x.m.unit || ''), 1], ['الفرق', x => x.short > 0.0001 ? 'ناقص ' + fmt(x.short) : x.short < -0.0001 ? 'زيادة ' + fmt(-x.short) : 'كامل', 1]])
    : '<p class="mute">الموديل ده مالوش لوازم متسجلة، فمش هنقدر نحسب المطلوب.</p>';
  const recs = S.oRec.filter(r => r.order_id === o.id);
  h += '<h3 style="margin-top:22px">استلام الخامات</h3>' + table(recs, [['التاريخ', r => r.receipt_date, 0, 1], ['الخامة', r => r.material_name_snapshot], ['الكمية', r => fmt(r.quantity) + ' ' + (r.unit_snapshot || ''), 1], ['ملاحظات', r => r.notes || '']],
    {empty: 'لسه مفيش خامات مستلمة للأمر ده.', acts: can('recD') ? r => '<button class="danger sm" data-rdel="' + esc(r.id) + '">حذف</button>' : null});
  if (can('recW') && t.mats.length) h += '<div class="box form" style="margin-top:12px"><h3>تسجيل استلام</h3>' +
    '<div class="fld"><label for="rM">الخامة</label><select id="rM">' + t.mats.map(x => opt(x.m.id, x.m.name + ' (' + (x.m.unit || '') + ')' + (x.short > 0.0001 ? ' · ناقص ' + fmt(x.short) : ''))).join('') + '</select></div>' +
    '<div class="row2"><div class="fld"><label for="rQ">الكمية</label><input type="number" inputmode="decimal" min="0" step="any" id="rQ"></div>' +
    '<div class="fld"><label for="rD">التاريخ</label><input type="date" id="rD" value="' + today() + '"></div></div>' +
    '<div class="fld"><label for="rN">ملاحظات</label><input type="text" id="rN"></div><div class="acts"><button id="rSave">حفظ الاستلام</button></div></div>';
  d.innerHTML = h;
  if ($('oUpd')) $('oUpd').onclick = async () => {
    const {data, error} = await sb.from('orders').update({status: $('oSt').value, due_date: $('oDue').value || null}).eq('id', o.id).select('id');
    if (error) return bad(error); if (!data.length) return toast('مش مسموحلك تعدّل ده بدورك الحالي.', true);
    toast('اتحفظ.'); await loadRef(); drawOrders();
  };
  if ($('oDel')) armDelete($('oDel'), async () => { if (await del('orders', o.id)) { S.ord = null; await loadRef(); vOrders(); } });
  d.querySelectorAll('[data-rdel]').forEach(b => armDelete(b, async () => { if (await del('receipts', b.dataset.rdel)) vOrders(); }));
  if ($('rSave')) $('rSave').onclick = async () => {
    const p = {order_id: o.id, material_id: $('rM').value, quantity: Number($('rQ').value), receipt_date: $('rD').value, notes: $('rN').value.trim() || null};
    if (!p.material_id || !(p.quantity > 0) || !p.receipt_date) return toast('اختار الخامة واكتب الكمية والتاريخ.', true);
    $('rSave').disabled = true;
    const {error} = await sb.from('receipts').insert(p).select('id'); $('rSave').disabled = false;
    if (error) return bad(error);
    toast('اتسجل الاستلام.'); vOrders();
  };
}


// ---------- view: master data (workers, stages, models, materials, clients) ----------
const DEPTS = ['مكنة', 'تشطيب وجودة', 'بنك', 'إدارة'];
// field: [key, label, type, required, flag]; type: text | number | select:<list> | ref:<refList>; flag 'money' = hidden from roles without money
const ENT = {
  workers: {t: 'العمال', one: 'عامل', w: ['owner', 'accountant'], d: ['owner', 'accountant'],
    f: [['code', 'الكود', 'text'], ['name', 'الاسم', 'text', 1], ['dept', 'القسم', 'select:DEPTS'], ['hourly_rate', 'سعر الساعة (جنيه)', 'number', 1, 'money'], ['active_status', 'الحالة', 'select:ACTIVE', 1]],
    title: r => wName(r), sub: r => [r.dept, r.active_status].filter(Boolean).join(' · '), num: r => can('money') ? fmt(r.hourly_rate) + ' ج/ساعة' : ''},
  stages: {t: 'المراحل', one: 'مرحلة', w: ['owner', 'supervisor'], d: ['owner'], byModel: 1,
    f: [['model_id', 'الموديل', 'ref:models'], ['display_order', 'الترتيب في الخط', 'number', 1], ['name', 'اسم المرحلة', 'text', 1], ['dept', 'القسم', 'select:DEPTS'], ['price_per_piece', 'سعر المرحلة للقطعة (جنيه)', 'number']],
    title: r => (r.display_order ? r.display_order + '. ' : '') + r.name, sub: r => r.dept || '', num: r => +r.price_per_piece ? fmt(r.price_per_piece) + ' ج/قطعة' : ''},
  models: {t: 'الموديلات', one: 'موديل', w: ['owner'], d: ['owner'],
    f: [['code', 'كود الموديل', 'text'], ['name', 'اسم الموديل', 'text', 1], ['client_id', 'العميل', 'ref:clients'], ['price_per_piece', 'سعر التصنيع للقطعة (جنيه)', 'number', 1, 'money']],
    title: r => r.name + (r.code ? ' (' + r.code + ')' : ''), sub: r => ((byId(S.ref.clients, r.client_id) || {}).name || '') + ' · ' + S.ref.stages.filter(s => s.model_id === r.id).length + ' مرحلة · ' + S.ref.materials.filter(m => m.model_id === r.id).length + ' لوازم', num: r => can('money') ? fmt(r.price_per_piece) + ' ج' : ''},
  materials: {t: 'لوازم الموديل', one: 'لازمة', w: ['owner', 'supervisor'], d: ['owner'], byModel: 1,
    f: [['model_id', 'الموديل', 'ref:models', 1], ['name', 'اسم الخامة / اللازمة', 'text', 1], ['quantity_per_piece', 'الكمية للقطعة الواحدة', 'number', 1], ['unit', 'الوحدة (متر، قطعة، سم…)', 'text'], ['notes', 'ملاحظات', 'text']],
    title: r => r.name, sub: r => r.notes || '', num: r => fmt(r.quantity_per_piece, 4) + ' ' + (r.unit || '')},
  clients: {t: 'العملاء', one: 'عميل', w: ['owner', 'accountant'], d: ['owner', 'accountant'],
    f: [['name', 'اسم العميل', 'text', 1], ['phone', 'التليفون', 'text'], ['notes', 'ملاحظات', 'text']],
    title: r => r.name, sub: r => [r.phone, r.notes].filter(Boolean).join(' · '), num: () => ''}
};
const LISTS = {DEPTS, ACTIVE: ['شغال', 'متوقف']};
if (!S.ent) S.ent = 'workers';
async function vData() {
  const v = $('view');
  v.innerHTML = '<div class="head"><h1>البيانات الأساسية</h1></div><div class="seg" role="group" aria-label="النوع">' +
    Object.keys(ENT).map(k => '<button data-e="' + k + '" aria-pressed="' + (S.ent === k) + '">' + esc(ENT[k].t) + '</button>').join('') + '</div>' +
    '<div class="split"><section class="box form" id="dForm"></section><section class="box"><div id="dList"><p class="mute">بيحمّل…</p></div></section></div>';
  v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { S.ent = b.dataset.e; S.edit = null; vData(); });
  try { await loadRef(); } catch (e) { $('dList').textContent = errMsg(e); return; }
  if (S.view !== 'data') return;
  drawData();
}
function drawData() {
  const e = ENT[S.ent], canW = e.w.includes(S.role), canD = e.d.includes(S.role);
  if (e.byModel && (S.entModel === undefined || (S.entModel && !byId(S.ref.models, S.entModel)))) S.entModel = (S.ref.models[0] || {}).id || '';
  let rows = S.ref[S.ent].slice();
  if (e.byModel) rows = rows.filter(r => (r.model_id || '') === (S.entModel || ''));
  if (S.ent === 'stages') rows.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
  let h = '<div class="head" style="margin-bottom:8px"><h2>' + esc(e.t) + ' <span class="mute" style="font-size:15px">(' + rows.length + ')</span></h2></div>';
  if (e.byModel) h += '<div class="fld" style="margin-top:0;margin-bottom:10px"><label for="dM">الموديل</label><select id="dM">' + S.ref.models.map(m => opt(m.id, m.name + (m.code ? ' (' + m.code + ')' : ''), m.id === S.entModel)).join('') +
    (S.ent === 'stages' ? opt('', 'مراحل مش مربوطة بموديل', S.entModel === '') : '') + '</select></div>';
  h += rows.length ? '<div class="tw"><table><tbody>' + rows.map(r => '<tr' + (r.id === S.edit ? ' class="sel"' : '') + '><td><b>' + esc(e.title(r)) + '</b>' + (e.sub(r) ? '<div class="mute" style="font-size:14px">' + esc(e.sub(r)) + '</div>' : '') + '</td>' +
    '<td class="n">' + esc(e.num(r)) + '</td><td class="a">' + (canW ? '<button class="ghost sm" data-ed="' + esc(r.id) + '">تعديل</button> ' : '') + (canD ? '<button class="danger sm" data-del="' + esc(r.id) + '">حذف</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>'
    : '<div class="empty">لسه مفيش ' + esc(e.t) + (e.byModel ? ' للموديل ده' : '') + '.</div>';
  $('dList').innerHTML = h;
  if ($('dM')) $('dM').onchange = () => { S.entModel = $('dM').value; S.edit = null; drawData(); };
  $('dList').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { S.edit = b.dataset.ed; drawData(); $('dForm').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  $('dList').querySelectorAll('[data-del]').forEach(b => armDelete(b, async () => { if (await del(S.ent, b.dataset.del)) { if (S.edit === b.dataset.del) S.edit = null; await loadRef(); drawData(); } }));
  drawDataForm(rows, canW);
}
function drawDataForm(rows, canW) {
  const e = ENT[S.ent], f = $('dForm');
  if (!canW) { f.innerHTML = '<h2>' + esc(e.t) + '</h2><p class="hint">دورك يشوف ' + esc(e.t) + ' بس، من غير إضافة أو تعديل.</p>'; return; }
  const r = S.edit ? byId(S.ref[S.ent], S.edit) : null;
  const money = can('money');
  const defs = {};
  if (!r) {
    if (e.byModel) defs.model_id = S.entModel || '';
    if (S.ent === 'stages') defs.display_order = rows.reduce((x, s) => Math.max(x, +s.display_order || 0), 0) + 1;
    if (S.ent === 'workers') defs.active_status = 'شغال';
    if (S.ent === 'materials') defs.unit = 'قطعة';
  }
  const val = k => r ? (r[k] ?? '') : (defs[k] ?? '');
  f.innerHTML = '<h2>' + (r ? 'تعديل ' + esc(e.one) : 'إضافة ' + esc(e.one)) + '</h2>' + e.f.filter(x => x[4] !== 'money' || money).map(([k, l, t, req]) => {
    const id = 'x_' + k, lab = '<label for="' + id + '">' + esc(l) + (req ? ' *' : '') + '</label>';
    if (t === 'text') return '<div class="fld">' + lab + '<input type="text" id="' + id + '" value="' + esc(val(k)) + '"></div>';
    if (t === 'number') return '<div class="fld">' + lab + '<input type="number" inputmode="decimal" step="any" min="0" id="' + id + '" value="' + esc(val(k)) + '"></div>';
    const [kind, src] = t.split(':'), items = kind === 'select' ? LISTS[src].map(x => [x, x]) : S.ref[src].map(x => [x.id, x.name]);
    return '<div class="fld">' + lab + '<select id="' + id + '">' + (req ? '' : opt('', '—', val(k) === '')) + items.map(([a, b]) => opt(a, b, String(val(k)) === String(a))).join('') + '</select></div>';
  }).join('') + (S.ent === 'stages' ? '<p class="hint">بعد الحفظ الترتيب بيزيد لوحده، فتقدر تكتب مراحل الخط ورا بعض بسرعة. آخر رقم ترتيب في الموديل هو المرحلة اللي بيتحسب منها المنتج المنتهي.</p>' : '') +
    '<div class="acts"><button id="dSave">' + (r ? 'حفظ التعديل' : 'إضافة') + '</button>' + (r ? '<button class="ghost" id="dCancel">إلغاء</button>' : '') + '</div>' +
    (!r && e.byModel ? bulkHtml() : '');
  if (r) $('dCancel').onclick = () => { S.edit = null; drawData(); };
  if (!r && e.byModel) bindBulk(rows);
  $('dSave').onclick = async () => {
    const p = {};
    for (const [k, l, t, req, flag] of e.f) {
      if (flag === 'money' && !money) continue;
      const raw = $('x_' + k).value.trim();
      if (req && raw === '') return toast('اكتب ' + l.replace(/ \(.*\)$/, '') + '.', true);
      p[k] = t === 'number' ? (raw === '' ? 0 : Number(raw)) : (raw === '' ? null : raw);
      if (t === 'number' && (isNaN(p[k]) || p[k] < 0)) return toast(l + ': رقم مش صحيح.', true);
    }
    if (S.ent === 'workers' && p.code && S.ref.workers.some(x => x.id !== (r && r.id) && String(x.code || '').trim() === p.code)) return toast('الكود ' + p.code + ' مستخدم لعامل تاني.', true);
    $('dSave').disabled = true;
    const q = r ? sb.from(S.ent).update(p).eq('id', r.id).select('id') : sb.from(S.ent).insert(p).select('id');
    const {data, error} = await q; $('dSave').disabled = false;
    if (error) return bad(error);
    if (!data.length) return toast('مش مسموحلك تعدّل ده بدورك الحالي.', true);
    toast(r ? 'اتعدّل.' : 'اتضاف ' + (p.name || '') + '.');
    if (e.byModel && p.model_id !== undefined) S.entModel = p.model_id || '';
    S.edit = null; await loadRef(); drawData();
    const first = $('dForm').querySelector('input[type=text]'); if (first && !r) first.focus();
  };
}


// bulk add: one line per stage (name | dept | price) or per material (name | qty | unit), saved together (all or nothing)
function bulkHtml() {
  const st = S.ent === 'stages', m = byId(S.ref.models, S.entModel);
  return '<details class="box" style="margin-top:16px;background:var(--bg)"' + (S.bulkOpen ? ' open' : '') + ' id="bWrap"><summary style="font-weight:700;cursor:pointer;min-height:32px">' +
    (st ? 'إضافة مراحل كتير مرة واحدة' : 'إضافة لوازم كتير مرة واحدة') + '</summary>' +
    '<p class="hint">للموديل: <b>' + esc(m ? m.name : 'مراحل مش مربوطة بموديل') + '</b> (غيّره من القايمة في الناحية التانية). ' +
    (st ? 'سطر لكل مرحلة: الاسم | القسم | السعر. القسم والسعر اختياري، والأقسام: ' + esc(DEPTS.join('، ')) + '. الترتيب بيكمل بعد آخر مرحلة.' : 'سطر لكل لازمة: الاسم | الكمية للقطعة | الوحدة. الكمية والوحدة اختياري.') + '</p>' +
    '<textarea id="bTxt" rows="8" placeholder="' + esc(st ? 'قص الوش | مكنة | 1.5\nتركيب السوستة | مكنة | 2\nتشطيب' : 'سوستة 60 سم | 1 | قطعة\nقماش بطانة | 0.5 | متر') + '"></textarea>' +
    '<p class="hint" id="bInfo"></p><div class="acts"><button id="bSave">' + (st ? 'إضافة المراحل' : 'إضافة اللوازم') + '</button></div></details>';
}
function parseBulk(rows) {
  const st = S.ent === 'stages', lines = $('bTxt').value.split('\n').map(x => x.trim()).filter(Boolean), out = [], errs = [];
  let n = rows.reduce((x, s) => Math.max(x, +s.display_order || 0), 0);
  lines.forEach((ln, i) => {
    const z = ln.split('|').map(x => x.trim()), name = z[0];
    if (!name) { errs.push('سطر ' + (i + 1) + ': مفيش اسم'); return; }
    if (st) {
      const norm = x => x.replace(/[ة]/g, 'ه').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim();
      const dept = z[1] ? (DEPTS.find(d => norm(d) === norm(z[1])) || z[1]) : null, price = z[2] ? Number(z[2].replace(',', '.')) : 0;
      if (dept && !DEPTS.includes(dept)) { errs.push('سطر ' + (i + 1) + ': القسم «' + dept + '» مش من الأقسام'); return; }
      if (isNaN(price) || price < 0) { errs.push('سطر ' + (i + 1) + ': السعر مش رقم'); return; }
      out.push({model_id: S.entModel || null, display_order: ++n, name, dept, price_per_piece: price});
    } else {
      const q = z[1] ? Number(z[1].replace(',', '.')) : 0;
      if (isNaN(q) || q < 0) { errs.push('سطر ' + (i + 1) + ': الكمية مش رقم'); return; }
      out.push({model_id: S.entModel, name, quantity_per_piece: q, unit: z[2] || 'قطعة'});
    }
  });
  return {out, errs};
}
function bindBulk(rows) {
  const w = $('bWrap'); if (!w) return;
  w.ontoggle = () => { S.bulkOpen = w.open; };
  const info = () => { const {out, errs} = parseBulk(rows); $('bInfo').textContent = errs.length ? errs.join(' · ') : out.length ? out.length + (S.ent === 'stages' ? ' مرحلة جاهزة للإضافة' + (out[0].display_order ? ' (من رقم ' + out[0].display_order + ' لـ ' + out[out.length - 1].display_order + ')' : '') : ' لازمة جاهزة للإضافة') : ''; $('bInfo').style.color = errs.length ? 'var(--bad)' : ''; };
  $('bTxt').oninput = info;
  $('bSave').onclick = async () => {
    if (S.ent === 'materials' && !S.entModel) return toast('اختار الموديل الأول.', true);
    const {out, errs} = parseBulk(rows);
    if (errs.length) return toast('صلّح الأسطر دي الأول: ' + errs.join(' · '), true);
    if (!out.length) return toast('اكتب سطر واحد على الأقل.', true);
    $('bSave').disabled = true;
    const {data, error} = await sb.from(S.ent).insert(out).select('id');
    $('bSave').disabled = false;
    if (error) return bad(error);
    toast('اتضاف ' + data.length + (S.ent === 'stages' ? ' مرحلة.' : ' لازمة.'));
    S.bulkOpen = false; await loadRef(); drawData();
  };
}

// ---------- routing + auth ----------
const VIEWS = {home: vHome, attendance: vAttendance, production: vProduction, orders: vOrders, data: vData};
function route() {
  const v = (location.hash || '#home').slice(1);
  S.view = VIEWS[v] ? v : 'home'; S.edit = null;
  document.querySelectorAll('#tabs a').forEach(a => { if (a.dataset.v === S.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (!S.role) return;
  VIEWS[S.view]().catch(bad);
}
window.addEventListener('hashchange', route);

async function enter(user) {
  S.user = user; $('who').textContent = user.email;
  const {data: rr, error} = await sb.from('user_roles').select('role').eq('user_id', user.id).maybeSingle();
  S.role = rr ? rr.role : null;
  $('roleChip').textContent = S.role ? ROLES[S.role] : 'بدون دور';
  $('boot').classList.add('hide'); $('login').classList.add('hide'); $('app').classList.remove('hide');
  if (error) { $('view').textContent = errMsg(error); return; }
  if (!S.role) { $('tabs').classList.add('hide'); $('view').innerHTML = '<h1>لوحة المصنع</h1><div class="box" style="margin-top:16px;border-color:var(--y)">حسابك اتعمل بس لسه مالوش دور. اطلب من صاحب المصنع يدّيك دور عشان تشوف البيانات.</div>'; return; }
  $('tabs').classList.remove('hide');
  try { await loadRef(); } catch (e) { $('view').textContent = errMsg(e); return; }
  route();
}
function leave() {
  S.user = S.role = null;
  $('boot').classList.add('hide'); $('app').classList.add('hide'); $('login').classList.remove('hide');
}
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('loginErr').textContent = ''; $('goBtn').disabled = true; $('goBtn').textContent = 'بيدخل…';
  const {error} = await sb.auth.signInWithPassword({email: $('em').value.trim(), password: $('pw').value});
  $('goBtn').disabled = false; $('goBtn').textContent = 'دخول';
  if (error) $('loginErr').textContent = error.message === 'Invalid login credentials' ? 'الإيميل أو الباسورد غلط.' : errMsg(error);
});
$('outBtn').addEventListener('click', () => sb.auth.signOut());
let shownFor;
sb.auth.onAuthStateChange((ev, session) => {
  const id = session && session.user ? session.user.id : null;
  if (id === shownFor) return;
  shownFor = id;
  setTimeout(() => { id ? enter(session.user) : leave(); }, 0);
});
}
