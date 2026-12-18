{
// ---------- setup ----------
// The live database is the default. Only branch previews (-git-<branch>- except main) and local test hosts use staging,
// so any production alias or custom domain stays on live.
window.CARRY_DB_FOR = h => /^(localhost|127\.0\.0\.1|app\.test)$/.test(h) || (/-git-/.test(h) && !/-git-main-/.test(h)) ? 'staging' : 'live';
const LIVE = window.CARRY_DB_FOR(location.hostname) === 'live';
const SUPABASE_URL = LIVE ? 'https://alihfjpamofnyxhjxoku.supabase.co' : 'https://xhhhdpuqvynjdnowilfd.supabase.co';
const SUPABASE_KEY = LIVE ? 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFsaWhmanBhbW9mbnl4aGp4b2t1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MzA1OTUsImV4cCI6MjExMjMwNjU5NX0.P8JK9lmmYK3wbAPgcr6NcPZF8g7FjLALx1Fks-Ge97k'
  : 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhoaGhkcHVxdnluamRub3dpbGZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3Mjk0NTcsImV4cCI6MjExMjMwNTQ1N30.4srP61ea3qOTlNUWLo-0HFmqVs268agJrGvqdkG2EZI';
if (!LIVE) document.addEventListener('DOMContentLoaded', () => document.body.insertAdjacentHTML('afterbegin', '<div class="staging">نسخة تجربة · أي حاجة تسجلها هنا مش بتوصل للسيستم الحقيقي</div>'));
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (v, d = 2) => (v === null || v === undefined || v === '' || isNaN(v)) ? '' : Number(v).toLocaleString('en-US', {maximumFractionDigits: d});
const p2 = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const today = () => ymd(new Date());
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d); };
// Supabase returns at most 1000 rows per request: fetch in pages so a month or a year is never cut short
async function all(mk) {
  let out = [];
  for (let i = 0; ; i += 1000) {
    const {data, error} = await mk().order('id').range(i, i + 999);
    if (error) return {data: null, error};
    out = out.concat(data || []);
    if (!data || data.length < 1000) return {data: out, error: null};
  }
}
// dashboard periods: day, week (Saturday to today), month to date, year to date
const PERIODS = {day: 'النهارده', week: 'الأسبوع ده', month: 'الشهر ده', year: 'السنة دي', custom: 'في الفترة دي'};
function periodRange(k) {
  const t = new Date(), a = new Date(t);
  if (k === 'week') a.setDate(t.getDate() - (t.getDay() + 1) % 7);
  if (k === 'month') a.setDate(1);
  if (k === 'year') { a.setMonth(0); a.setDate(1); }
  if (k === 'custom') { const c = S.hr || {}; const f = c.f || ymd(t), z = c.t || ymd(t); return f <= z ? {a: f, z} : {a: z, z: f}; }
  return {a: ymd(a), z: ymd(t)};
}
const srt = (p, k) => p.then(r => (r.data && r.data.sort((x, y) => String(x[k]).localeCompare(String(y[k]))), r));
const dayLabel = s => parseDay(s).toLocaleDateString('ar-EG-u-nu-latn', {weekday: 'long', day: 'numeric', month: 'long'});
const hm = t => String(t || '').slice(0, 5);
const OT = 10; // hours per day before overtime (same hourly rate)

const ROLES = {owner: 'صاحب المصنع', manager: 'مدير مصنع', accountant: 'محاسب', supervisor: 'مشرف إنتاج', viewer: 'مشاهد بس'};
const STATUSES = ['استلام أوردر', 'قص', 'تشغيل على المكن', 'تشطيب', 'منتهي', 'ملغي'];
const S = {user: null, role: null, view: 'home', day: today(), edit: null, ord: null, ordFilter: 'open', newOrd: false,
  ref: {workers: [], models: [], stages: [], clients: [], orders: [], materials: []}};
// permissions come from the database (perms.js); the database enforces them, the app only shows/hides
const can = (res, act) => CarryPerms.can(res, act || 'view');
const canAny = (list, act) => list.some(r => can(r, act));
const isOwner = () => CarryPerms.isOwner();
const canMoney = () => can('money_figures');
const MONEY_RES = ['reports', 'payments', 'expenses', 'deliveries'], DATA_RES = ['workers', 'departments', 'stages', 'models', 'materials', 'clients', 'assets'];
const TAB_OK = {home: () => true, attendance: () => can('attendance'), production: () => can('production'), orders: () => can('orders'),
  money: () => canAny(MONEY_RES), data: () => canAny(DATA_RES) || isOwner()};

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
// Wages are not readable straight from the tables (column privileges). Users allowed to see them get them from
// rate_rows / worker_rates; everyone else gets 0. Each row needs its id to be matched.
async function addRates(tbl, res, a, z) {
  if (res.error || !res.data) return res;
  res.data.forEach(r => { r.hourly_rate_snapshot = 0; });
  if (!canMoney() || !res.data.length) return res;
  const q = await all(() => sb.rpc('rate_rows', {p_table: tbl, p_from: a || null, p_to: z || null}));
  if (q.error) return {data: null, error: q.error};
  const m = new Map(q.data.map(x => [x.id, Number(x.rate)]));
  res.data.forEach(r => { r.hourly_rate_snapshot = m.get(r.id) || 0; });
  return res;
}
const LOG_COLS = 'id,work_date,worker_id,stage_id,model_id,model_legacy_text,order_no,start_time,end_time,pieces,rejected,hours,worker_name_snapshot,stage_name_snapshot,model_name_snapshot,stage_order_snapshot,stage_price_snapshot';
const ATT_COLS = 'id,work_date,worker_id,start_time,end_time,hours,worker_name_snapshot';

async function loadRef() {
  const r = await Promise.all([
    sb.from('workers').select('id,code,name,dept,active_status').order('code'),
    sb.from('models').select('id,code,name,price_per_piece,client_id').order('name'),
    sb.from('stages').select('id,name,display_order,model_id,price_per_piece,dept,is_support').order('display_order'),
    sb.from('clients').select('id,name,phone,notes').order('name'),
    sb.from('orders').select('*').order('order_no', {ascending: false}),
    sb.from('materials').select('id,model_id,name,quantity_per_piece,unit,notes').order('name'),
    sb.from('assets').select('*').order('name'),
    sb.from('departments').select('*').order('display_order').order('name')
  ]);
  const e = r.find(x => x.error); if (e) throw e.error;
  [S.ref.workers, S.ref.models, S.ref.stages, S.ref.clients, S.ref.orders, S.ref.materials, S.ref.assets, S.ref.departments] = r.map(x => x.data);
  DEPTS.splice(0, DEPTS.length, ...S.ref.departments.map(d => d.name));
  const wr = canMoney() || can('workers', 'edit') ? await sb.rpc('worker_rates') : {data: []};
  const rm = new Map((wr.data || []).map(x => [x.id, Number(x.hourly_rate)]));
  S.ref.workers.forEach(w => { w.hourly_rate = rm.has(w.id) ? rm.get(w.id) : null; });
}
const byId = (list, id) => list.find(x => x.id === id);
// finished pieces are counted on the last PRODUCTION stage of the model (support stages like bank prep never count)
const lastStage = modelId => Math.max(0, ...S.ref.stages.filter(s => s.model_id === modelId && !s.is_support).map(s => +s.display_order || 0));
const isSup = id => { const s = byId(S.ref.stages, id); return !!(s && s.is_support); };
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
  const v = $('view'), t0 = today();
  if (!S.hp) S.hp = mem('hp') || 'day';
  if (!S.hr) { try { S.hr = JSON.parse(mem('hr') || 'null'); } catch (e) {} if (!S.hr) { const m = monthRange(); S.hr = {f: m.f, t: t0}; } }
  const P = S.hp, {a, z} = periodRange(P), L = PERIODS[P];
  v.innerHTML = '<h1>لوحة المصنع</h1><p class="mute" style="margin:6px 0 10px">' + esc(dayLabel(t0)) + ' · دوس على أي مربع يفتحلك الشاشة بتاعته</p>' +
    '<div class="seg" role="group" aria-label="الفترة">' + Object.keys(PERIODS).map(k => '<button data-p="' + k + '" aria-pressed="' + (P === k) + '">' + esc({day: 'اليوم', week: 'الأسبوع', month: 'الشهر', year: 'السنة', custom: 'فترة أختارها'}[k]) + '</button>').join('') + '</div>' +
    (P === 'custom' ? '<div class="row2" style="max-width:520px;margin:-4px 0 10px"><div class="fld" style="margin-top:0"><label for="hF">من</label><input type="date" id="hF" value="' + esc(a) + '"></div>' +
      '<div class="fld" style="margin-top:0"><label for="hT">إلى</label><input type="date" id="hT" value="' + esc(z) + '"></div></div>' :
    P !== 'day' ? '<p class="mute" style="margin:-4px 0 8px">من <span dir="ltr" class="nw">' + esc(a) + '</span> لحد النهارده' + (P === 'week' ? ' · الأسبوع بيبدأ السبت' : '') + '</p>' : '') +
    '<div class="tiles" id="kp"><p class="mute">بيحمّل…</p></div>';
  v.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { S.hp = b.dataset.p; mem('hp', S.hp); vHome(); });
  if ($('hF')) { const ch = () => { if (!$('hF').value || !$('hT').value) return; S.hr = {f: $('hF').value, t: $('hT').value}; mem('hr', JSON.stringify(S.hr)); vHome(); }; $('hF').onchange = ch; $('hT').onchange = ch; }
  const [att, lg, attT] = await Promise.all([
    all(() => sb.from('attendance').select('id,worker_id,hours').gte('work_date', a).lte('work_date', z)).then(r => addRates('attendance', r, a, z)),
    all(() => sb.from('production_logs').select('pieces,rejected,stage_id,stage_price_snapshot').gte('work_date', a).lte('work_date', z)),
    P === 'day' ? null : sb.from('attendance').select('worker_id').eq('work_date', t0)
  ]);
  if (S.view !== 'home' || S.hp !== P || periodRange(P).a !== a || periodRange(P).z !== z) return;
  const O = S.ref.orders, open = openOrders(), done = O.filter(o => o.status === 'منتهي');
  const late = open.filter(o => o.due_date && o.due_date < t0);
  const present = new Set(((attT || att).data || []).map(r => r.worker_id)).size, active = S.ref.workers.filter(w => w.active_status !== 'متوقف').length;
  const pcs = (lg.data || []).filter(r => !isSup(r.stage_id)).reduce((x, r) => x + Number(r.pieces), 0);
  // money of the period: what the stages done are worth (pieces x stage price) against what the attendance costs in wages
  const sv = (lg.data || []).reduce((x, r) => x + Number(r.pieces) * Number(r.stage_price_snapshot || 0), 0);
  const wg = (att.data || []).reduce((x, r) => x + Number(r.hours) * Number(r.hourly_rate_snapshot), 0), mon = canMoney();
  // a day opens that day's screen; a longer period opens the reports for it (money roles)
  const per = scr => () => { if (P === 'day' || !can('reports')) { S.day = t0; location.hash = scr; } else { S.msub = 'reports'; S.rp = {mode: P === 'week' ? 'week' : 'month', ref: P === 'custom' ? z : t0}; location.hash = 'money'; } };
  const T = [
    {n: open.length, l: 'أوامر مفتوحة', key: 1, need: 'orders', go: () => { S.ordFilter = 'open'; S.ord = null; location.hash = 'orders'; }},
    {n: done.length, l: 'أوامر منتهية', need: 'orders', go: () => { S.ordFilter = 'done'; S.ord = null; location.hash = 'orders'; }},
    {n: late.length, l: 'أوامر متأخرة عن التسليم', need: 'orders', bad: late.length > 0, go: () => { S.ordFilter = 'late'; S.ord = null; location.hash = 'orders'; }},
    {n: present + ' من ' + active, l: 'حضروا النهارده', need: 'attendance', go: () => { S.day = t0; location.hash = 'attendance'; }},
    {n: fmt(pcs), l: 'مراحل اتعملت ' + L, need: 'production', go: per('production')},
    {n: money(sv), l: 'قيمة المراحل ' + L, need: 'production', go: per('production')},
    ...(mon ? [{n: money(wg), l: 'أجور العمال ' + L + ' (من الحضور)', go: per('attendance')},
      {n: money(Math.abs(sv - wg)), l: sv - wg >= 0 ? 'قيمة المراحل أكتر من الأجور بـ' : 'الأجور أكتر من قيمة المراحل بـ', bad: sv - wg < 0, go: per('production')}] : []),
    {n: S.ref.workers.length, l: 'عمال', need: 'workers', go: () => { S.ent = 'workers'; S.edit = null; location.hash = 'data'; }},
    {n: S.ref.models.length, l: 'موديلات', need: 'models', go: () => { S.ent = 'models'; S.edit = null; location.hash = 'data'; }},
    {n: S.ref.stages.length, l: 'مراحل', need: 'stages', go: () => { S.ent = 'stages'; S.edit = null; location.hash = 'data'; }}
  ];
  T.splice(0, T.length, ...T.filter(k => !k.need || can(k.need)));
  $('kp').innerHTML = T.map((k, i) => '<button class="kpi tile' + (k.key ? ' key' : '') + (k.bad ? ' bad' : '') + '" data-t="' + i + '"><b>' + esc(typeof k.n === 'number' ? fmt(k.n) : k.n) + '</b>' + esc(k.l) + '</button>').join('');
  $('kp').querySelectorAll('[data-t]').forEach(b => b.onclick = () => T[+b.dataset.t].go());
}

// ---------- view: attendance ----------
async function vAttendance() {
  const v = $('view'), w = can('attendance', 'add') || can('attendance', 'edit');
  v.innerHTML = '<div class="head"><div><h1>الحضور</h1><p class="mute" style="margin:4px 0 0">' + esc(dayLabel(S.day)) + '</p></div>' + dayNav() + '</div>' +
    '<div class="split">' + (w ? '<section class="box form" id="aForm"></section>' : '') + '<section class="box"><h2>حضور اليوم</h2><div id="aList"><p class="mute">بيحمّل…</p></div></section></div>';
  bindDayNav(vAttendance);
  const {data, error} = await addRates('attendance', await sb.from('attendance').select(ATT_COLS).eq('work_date', S.day).order('start_time'), S.day, S.day);
  if (S.view !== 'attendance') return;
  if (error) { $('aList').textContent = errMsg(error); return; }
  const rows = data, money = canMoney();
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
    acts: r => (can('attendance', 'edit') ? '<button class="ghost sm" data-ed="' + esc(r.id) + '">تعديل</button> ' : '') + (can('attendance', 'delete') ? '<button class="danger sm" data-del="' + esc(r.id) + '">حذف</button>' : ''),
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
  if (!r && !can('attendance', 'add')) { f.innerHTML = '<p class="hint">تقدر تعدّل بس: دوس "تعديل" على سطر من الجدول.</p>'; return; }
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
  const v = $('view'), w = can('production', 'add') || can('production', 'edit');
  v.innerHTML = '<div class="head"><div><h1>الإنتاج اليومي</h1><p class="mute" style="margin:4px 0 0">' + esc(dayLabel(S.day)) + ' · لتقييم العامل وتكلفة المراحل، مش للأجور</p></div>' + dayNav() + '</div>' +
    '<div class="split">' + (w ? '<section class="box form" id="pForm"></section>' : '') + '<section class="box"><h2>شغل اليوم</h2><div id="pList"><p class="mute">بيحمّل…</p></div></section></div>';
  bindDayNav(vProduction);
  const {data, error} = await addRates('production_logs', await sb.from('production_logs').select(LOG_COLS).eq('work_date', S.day).order('start_time'), S.day, S.day);
  if (S.view !== 'production') return;
  if (error) { $('pList').textContent = errMsg(error); return; }
  const rows = data, money = canMoney();
  const cols = [['العامل', r => r.worker_name_snapshot], ['المرحلة', r => r.stage_name_snapshot + (isSup(r.stage_id) ? ' (مساعدة)' : '') + (r.model_name_snapshot ? ' · ' + r.model_name_snapshot : '')],
    ['الوقت', r => hm(r.start_time) + ' - ' + hm(r.end_time), 0, 1], ['ساعات', r => fmt(r.hours), 1], ['قطع', r => fmt(r.pieces), 1], ['مرفوض', r => fmt(r.rejected), 1],
    ['قطعة/ساعة', r => r.hours > 0 && !isSup(r.stage_id) ? fmt(r.pieces / r.hours, 1) : '', 1], ['قيمة المرحلة', r => fmt(r.pieces * (r.stage_price_snapshot || 0)), 1], ['أمر', r => r.order_no || '', 0, 1]];
  if (money) cols.push(['تكلفة', r => fmt(r.hours * r.hourly_rate_snapshot), 1]);
  const P = rows.reduce((x, r) => x + Number(r.pieces), 0), R = rows.reduce((x, r) => x + Number(r.rejected), 0), H = rows.reduce((x, r) => x + Number(r.hours), 0);
  const SV = rows.reduce((x, r) => x + Number(r.pieces) * Number(r.stage_price_snapshot || 0), 0);
  let WG = null;
  if (money) { const a = await addRates('attendance', await sb.from('attendance').select('id,hours').eq('work_date', S.day), S.day, S.day); if (S.view !== 'production') return; if (!a.error) WG = a.data.reduce((x, r) => x + r.hours * r.hourly_rate_snapshot, 0); }
  $('pList').innerHTML = table(rows, cols, {
    empty: 'لسه مفيش شغل متسجل اليوم ده.', sel: r => r.id === S.edit,
    acts: r => (can('production', 'edit') ? '<button class="ghost sm" data-ed="' + esc(r.id) + '">تعديل</button> ' : '') + (can('production', 'delete') ? '<button class="danger sm" data-del="' + esc(r.id) + '">حذف</button>' : ''),
    foot: rows.length ? 'الإجمالي: ' + fmt(P) + ' قطعة · مرفوض ' + fmt(R) + (P + R > 0 ? ' (' + fmt(R / (P + R) * 100, 1) + '%)' : '') + ' · ' + fmt(H) + ' ساعة · قيمة المراحل ' + fmt(SV) + ' ج' : ''
  }) + (WG !== null && (rows.length || WG) ? '<div class="kpis" style="margin-top:12px"><div class="kpi"><b>' + esc(fmt(SV) + ' ج') + '</b>قيمة المراحل اللي اتعملت</div><div class="kpi"><b>' + esc(fmt(WG) + ' ج') + '</b>أجور اليوم (من الحضور)</div>' +
    '<div class="kpi' + (SV - WG < 0 ? ' bad' : ' key') + '"><b>' + esc(fmt(Math.abs(SV - WG)) + ' ج') + '</b>' + (SV - WG >= 0 ? 'المراحل أكتر من الأجور بـ' : 'الأجور أكتر من المراحل بـ') + '</div></div>' + (WG === 0 && rows.length ? '<p class="hint" style="color:var(--bad)">لسه مفيش حضور متسجل اليوم ده، فالأجور صفر.</p>' : '') : '');
  $('pList').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { S.edit = b.dataset.ed; drawLogForm(rows); $('pList').querySelectorAll('tr').forEach(tr => tr.classList.toggle('sel', !!tr.querySelector('[data-ed="' + S.edit + '"]'))); $('pForm').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  $('pList').querySelectorAll('[data-del]').forEach(b => armDelete(b, async () => { if (await del('production_logs', b.dataset.del)) { if (S.edit === b.dataset.del) S.edit = null; vProduction(); } }));
  if (w) drawLogForm(rows);
}
function drawLogForm(rows) {
  const f = $('pForm'), r = S.edit ? rows.find(x => x.id === S.edit) : null;
  if (!r && !can('production', 'add')) { f.innerHTML = '<p class="hint">تقدر تعدّل بس: دوس "تعديل" على سطر من الجدول.</p>'; return; }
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
  if (!r && can('production', 'add')) { f.insertAdjacentHTML('afterbegin', voiceHtml()); bindVoice(); }
  const fillStages = () => {
    const m = $('pM').value || null;
    const st = S.ref.stages.filter(s => (s.model_id || null) === m).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    const last = m ? lastStage(m) : -1;
    $('pSt').innerHTML = (st.length ? '<option value="">اختار المرحلة</option>' : '<option value="">مفيش مراحل للموديل ده</option>') +
      st.map(s => opt(s.id, (s.display_order ? s.display_order + '. ' : '') + s.name + (s.is_support ? ' (مساعدة)' : '') + (!s.is_support && s.display_order > 0 && s.display_order === last ? ' (آخر مرحلة)' : ''), r && r.stage_id === s.id)).join('');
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


// ---------- voice entry for production (speech -> text -> entries to confirm -> save) ----------
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
function voiceHtml() {
  const sr = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  return '<div class="voice"><h2 style="margin-bottom:4px">سجّل بصوتك</h2><p class="hint" style="margin-top:0">قول مثلاً: «أحمد حلوان، مرحلة 12، من 8 لـ 12، 40 قطعة، 2 مرفوض». وتقدر تقول كذا عامل ورا بعض: «مرحلة 3 من 8 لـ 4، بهاء 50 قطعة، فارس 35 قطعة». رقم المرحلة أدق من اسمها.</p>' +
    (sr ? '<button class="mic" id="vMic" type="button">' + MIC + '<span>ابدأ الكلام</span></button>' : '<p class="hint">المتصفح ده مش بيدعم التسجيل المباشر. افتح اللينك من Safari، أو دوس على المايك اللي في الكيبورد واتكلم جوه الخانة.</p>') +
    '<div class="fld"><label for="vTxt">الكلام</label><textarea id="vTxt" rows="3" placeholder="الكلام هيظهر هنا، وتقدر تصلّحه"></textarea></div>' +
    '<div class="acts"><button class="ghost" id="vGo" type="button">افهم الكلام</button></div><div id="vOut"></div></div>';
}
function bindVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  $('vGo').onclick = runVoice;
  if (!SR || !$('vMic')) return;
  let rec = null, base = '';
  $('vMic').onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'ar-EG'; rec.interimResults = true; rec.continuous = true;
    base = $('vTxt').value.trim(); base = base ? base + ' ' : '';
    rec.onresult = e => { let fin = '', tmp = ''; for (let i = 0; i < e.results.length; i++) { const x = e.results[i][0].transcript; if (e.results[i].isFinal) fin += x + ' '; else tmp += x; } $('vTxt').value = base + fin + tmp; };
    rec.onerror = e => { toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'اسمح للمتصفح يستخدم المايك من الإعدادات.' : e.error === 'no-speech' ? 'مسمعتش حاجة. جرّب تاني وقرّب الموبايل.' : 'التسجيل وقف: ' + e.error, true); };
    rec.onend = () => { rec = null; const b = $('vMic'); if (b) { b.classList.remove('rec'); b.querySelector('span').textContent = 'ابدأ الكلام'; } if ($('vTxt') && $('vTxt').value.trim()) runVoice(); };
    try { rec.start(); $('vMic').classList.add('rec'); $('vMic').querySelector('span').textContent = 'بسمعك… دوس لما تخلص'; } catch (e) { rec = null; bad(e); }
  };
}
function runVoice() {
  const txt = $('vTxt').value.trim(); if (!txt) return toast('قول أو اكتب الجملة الأول.', true);
  const ctx = {workers: S.ref.workers.filter(w => w.active_status !== 'متوقف'), models: S.ref.models, stages: S.ref.stages, orders: openOrders(), defaultModel: $('pM') ? $('pM').value || null : null};
  S.vEntries = window.CarryVoice.parse(txt, ctx).map(e => (e.order_no || (e.order_no = ((oo => oo.length === 1 ? oo[0].order_no : '')(openOrders().filter(o => o.model_id === e.model_id)))), e));
  drawVoiceCards();
}
function drawVoiceCards() {
  const E = S.vEntries || [], out = $('vOut');
  if (!E.length) { out.innerHTML = ''; return; }
  out.innerHTML = '<p class="hint">راجع قبل الحفظ' + (E.length > 1 ? ' (' + E.length + ' سجلات)' : '') + ':</p>' + E.map((e, i) => {
    const stg = S.ref.stages.filter(s => (s.model_id || '') === (e.model_id || '')).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    const oo = openOrders().filter(o => o.model_id === e.model_id);
    return '<div class="vcard' + (e.issues.length ? ' warn' : '') + '" data-vi="' + i + '">' + (e.issues.length ? '<p class="iss">' + esc(e.issues.join(' · ')) + '</p>' : '') +
      '<div class="row3 wm"><div class="fld"><label>العامل</label><select data-k="worker_id">' + opt('', 'اختار', !e.worker_id) + S.ref.workers.filter(w => w.active_status !== 'متوقف').map(w => opt(w.id, wName(w), w.id === e.worker_id)).join('') + '</select></div>' +
      '<div class="fld"><label>الموديل</label><select data-k="model_id">' + S.ref.models.map(m => opt(m.id, m.name, m.id === e.model_id)).join('') + opt('', 'بدون موديل', !e.model_id) + '</select></div></div>' +
      '<div class="fld"><label>المرحلة</label><select data-k="stage_id">' + opt('', 'اختار', !e.stage_id) + stg.map(s => opt(s.id, (s.display_order ? s.display_order + '. ' : '') + s.name, s.id === e.stage_id)).join('') + '</select></div>' +
      '<div class="row3"><div class="fld"><label>من</label><input type="time" data-k="start_time" value="' + esc(e.start_time) + '"></div><div class="fld"><label>إلى</label><input type="time" data-k="end_time" value="' + esc(e.end_time) + '"></div>' +
      '<div class="fld"><label>قطع</label><input type="number" inputmode="numeric" min="0" data-k="pieces" value="' + esc(e.pieces ?? '') + '"></div><div class="fld"><label>مرفوض</label><input type="number" inputmode="numeric" min="0" data-k="rejected" value="' + esc(e.rejected ?? 0) + '"></div></div>' +
      '<div class="fld"><label>أمر التصنيع</label><select data-k="order_no">' + opt('', 'بدون أمر', !e.order_no) + oo.map(o => opt(o.order_no, o.order_no + ' · ' + o.client_name_snapshot, o.order_no === e.order_no)).join('') + (e.order_no && !oo.some(o => o.order_no === e.order_no) ? opt(e.order_no, e.order_no, true) : '') + '</select></div>' +
      '<div class="acts"><button class="ghost sm" data-vx="' + i + '" type="button">شيل ده</button></div></div>';
  }).join('') + '<div class="acts"><button id="vSave" type="button">حفظ ' + (E.length > 1 ? 'الكل (' + E.length + ')' : '') + '</button></div>';
  out.querySelectorAll('[data-vi]').forEach(card => {
    const i = +card.dataset.vi;
    card.querySelectorAll('[data-k]').forEach(el => el.onchange = () => {
      const k = el.dataset.k; S.vEntries[i][k] = el.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value;
      if (k === 'model_id') { S.vEntries[i].stage_id = ''; S.vEntries[i].order_no = ''; drawVoiceCards(); }
    });
  });
  out.querySelectorAll('[data-vx]').forEach(b => b.onclick = () => { S.vEntries.splice(+b.dataset.vx, 1); drawVoiceCards(); });
  $('vSave').onclick = async () => {
    // read current values from the cards
    const rows = [];
    for (const [i, e] of S.vEntries.entries()) {
      const card = out.querySelector('[data-vi="' + i + '"]'), g = k => card.querySelector('[data-k="' + k + '"]').value;
      const p = {work_date: S.day, worker_id: g('worker_id'), stage_id: g('stage_id'), order_no: g('order_no') || null, start_time: g('start_time'), end_time: g('end_time'), pieces: Number(g('pieces') || 0), rejected: Number(g('rejected') || 0)};
      if (!g('model_id')) p.model_id = null;
      if (!p.worker_id || !p.stage_id || !p.start_time || !p.end_time || g('pieces') === '') return toast('كمّل السجل رقم ' + (i + 1) + ': العامل والمرحلة والوقت والقطع.', true);
      rows.push(p);
    }
    $('vSave').disabled = true;
    const {data, error} = await sb.from('production_logs').insert(rows).select('id');
    if ($('vSave')) $('vSave').disabled = false;
    if (error) return bad(error);
    toast('اتسجل ' + data.length + (data.length > 1 ? ' سجلات.' : ' سجل.'));
    S.vEntries = null; vProduction();
  };
}

// ---------- view: orders ----------
async function vOrders() {
  const v = $('view'), w = can('orders', 'add');
  v.innerHTML = '<div class="head"><h1>أوامر التصنيع</h1>' + (w ? '<button id="oNew">+ أمر جديد</button>' : '') + '</div>' +
    '<div class="seg" role="group" aria-label="عرض"><button data-f="open" aria-pressed="' + (S.ordFilter === 'open') + '">المفتوحة</button><button data-f="late" aria-pressed="' + (S.ordFilter === 'late') + '">المتأخرة</button><button data-f="done" aria-pressed="' + (S.ordFilter === 'done') + '">المنتهية</button><button data-f="all" aria-pressed="' + (S.ordFilter === 'all') + '">الكل</button></div>' +
    '<div class="split"><section class="box" id="oSide"><div id="oList" class="olist"><p class="mute">بيحمّل…</p></div></section><section class="box" id="oDet"></section></div>';
  if (w) $('oNew').onclick = () => { S.newOrd = true; S.ord = null; drawOrders(); $('oDet').scrollIntoView({behavior: 'smooth', block: 'start'}); };
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { S.ordFilter = b.dataset.f; vOrders(); });
  const [lg, rc, dv] = await Promise.all([
    all(() => sb.from('production_logs').select('id,order_no,stage_id,stage_order_snapshot,stage_price_snapshot,pieces,rejected,hours').not('order_no', 'is', null)).then(r => addRates('production_logs', r)),
    all(() => sb.from('receipts').select('*')).then(r => (r.data && r.data.sort((x, y) => String(y.receipt_date).localeCompare(String(x.receipt_date))), r)),
    sb.rpc('order_delivered')
  ]);
  if (S.view !== 'orders') return;
  if (lg.error || rc.error) { $('oList').textContent = errMsg(lg.error || rc.error); return; }
  S.oLogs = lg.data; S.oRec = rc.data;
  S.oDel = {}; (dv.data || []).forEach(d => { S.oDel[d.order_no] = Number(d.qty); });
  drawOrders();
}
function ordStats(o) {
  const no = String(o.order_no).trim().toLowerCase(), last = lastStage(o.model_id), t = {fin: 0, rej: 0, cost: 0, hrs: 0};
  S.oLogs.filter(l => String(l.order_no || '').trim().toLowerCase() === no).forEach(l => {
    const st = byId(S.ref.stages, l.stage_id), od = st ? (+st.display_order || 0) : (+l.stage_order_snapshot || 0);
    t.rej += +l.rejected; t.hrs += +l.hours; t.cost += l.hours * l.hourly_rate_snapshot; if (st && st.is_support) t.sup = (t.sup || 0) + l.hours * l.hourly_rate_snapshot;
    if (od > 0 && od === last) t.fin += +l.pieces;
    t.done = (t.done || 0) + (+l.pieces || 0) * (l.stage_price_snapshot != null ? +l.stage_price_snapshot : (st ? +st.price_per_piece || 0 : 0));
  });
  // finished = the larger of: pieces logged on the last production stage, and pieces delivered on this order (what was delivered was made)
  t.logFin = t.fin; t.del = (S.oDel || {})[no] || 0; t.fin = Math.max(t.logFin, t.del);
  t.mats = S.ref.materials.filter(m => m.model_id === o.model_id).map(m => {
    const req = o.quantity * m.quantity_per_piece, rec = S.oRec.filter(r => r.order_id === o.id && r.material_id === m.id).reduce((x, r) => x + Number(r.quantity), 0);
    return {m, req, rec, short: Math.round((req - rec) * 100) / 100};
  });
  t.late = !!(o.due_date && o.due_date < today() && o.status !== 'منتهي' && o.status !== 'ملغي');
  return t;
}
const stChip = s => s === 'منتهي' ? 'green' : s === 'ملغي' || s === 'استلام أوردر' ? 'gray' : '';
function drawOrders() {
  const isLate = o => !!(o.due_date && o.due_date < today() && o.status !== 'منتهي' && o.status !== 'ملغي');
  const list = S.ordFilter === 'open' ? openOrders() : S.ordFilter === 'done' ? S.ref.orders.filter(o => o.status === 'منتهي') : S.ordFilter === 'late' ? S.ref.orders.filter(isLate) : S.ref.orders;
  $('oList').innerHTML = list.length ? list.map(o => {
    const t = ordStats(o), pc = o.quantity > 0 ? Math.min(100, Math.round(t.fin / o.quantity * 100)) : 0;
    return '<button class="ocard' + (S.ord === o.id ? ' on' : '') + '" data-o="' + esc(o.id) + '"><div class="l1"><span class="nw">' + esc(o.order_no) + '</span><span>' +
      (t.late ? '<span class="chip red">متأخر</span> ' : '') + '<span class="chip ' + stChip(o.status) + '">' + esc(o.status) + '</span></span></div>' +
      '<div class="l2">' + esc(o.client_name_snapshot || '') + ' · ' + esc(o.model_name_snapshot || '') + '</div>' +
      '<div class="l2"><span class="nw">' + esc(fmt(t.fin)) + ' / ' + esc(fmt(o.quantity)) + ' قطعة منتهية</span>' + (o.due_date ? ' · تسليم <span dir="ltr" class="nw">' + esc(o.due_date) + '</span>' : '') + '</div>' +
      '<div class="bar"><i style="width:' + pc + '%"></i></div></button>';
  }).join('') : '<div class="empty">' + ({open: 'مفيش أوامر مفتوحة.', done: 'مفيش أوامر منتهية لسه.', late: 'مفيش أوامر متأخرة.'}[S.ordFilter] || 'مفيش أوامر لسه.') + '</div>';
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
  const d = $('oDet'), t = ordStats(o), money = canMoney(), q = Number(o.quantity);
  const pc = n => q ? ' (' + Math.round(n / q * 100) + '%)' : '';
  // planned stage prices: sum of the model's stage prices per piece x order quantity, and how much of it is done
  const mst = S.ref.stages.filter(x => x.model_id === o.model_id), sp = mst.reduce((x, y) => x + (+y.price_per_piece || 0), 0), plan = sp * q, done = t.done || 0;
  const unpriced = mst.filter(x => !(+x.price_per_piece)).length;
  let h = '<div class="head" style="margin-bottom:6px"><h2 class="nw">' + esc(o.order_no) + '</h2>' + (t.late ? '<span class="chip red">متأخر عن ميعاد التسليم</span>' : '') + '</div>' +
    '<p class="mute" style="margin:0">' + esc(o.client_name_snapshot || '') + ' · ' + esc(o.model_name_snapshot || '') + ' · من <span dir="ltr" class="nw">' + esc(o.order_date) + '</span>' + (o.due_date ? ' · تسليم <span dir="ltr" class="nw">' + esc(o.due_date) + '</span>' : '') + '</p>' +
    (o.notes ? '<p style="margin:6px 0 0">' + esc(o.notes) + '</p>' : '') +
    '<div class="kpis"><div class="kpi"><b>' + esc(fmt(q)) + '</b>المطلوب</div><div class="kpi key"><b>' + esc(fmt(t.fin)) + '</b>منتهي' + esc(pc(t.fin)) + '<br><span style="font-size:13px">من الإنتاج ' + esc(fmt(t.logFin)) + ' · مسلّم ' + esc(fmt(t.del)) + '</span>' + '</div>' +
    '<div class="kpi' + (t.rej ? ' bad' : '') + '"><b>' + esc(fmt(t.rej)) + '</b>مرفوض</div>' + (money ? '<div class="kpi"><b>' + esc(fmt(t.cost, 0)) + '</b>التكلفة الفعلية (ساعات × أجر)' + (t.sup ? '<br><span class="mute" style="font-size:13px">منها بنك ' + esc(fmt(t.sup, 0)) + '</span>' : '') + '</div>' : '') + '</div>' +
    '<div class="kpis" style="margin-top:-4px"><div class="kpi"><b>' + esc(fmt(sp)) + '</b>سعر المراحل للقطعة (' + mst.length + ' مرحلة)</div>' +
    '<div class="kpi"><b>' + esc(fmt(plan, 0)) + '</b>سعر المراحل للأمر كله (جنيه)</div>' +
    '<div class="kpi"><b>' + esc(fmt(done, 0)) + '</b>مراحل اتعملت بقيمة' + (plan ? ' (' + Math.round(done / plan * 100) + '%)' : '') + '</div></div>' +
    (!mst.length ? '<p class="hint">الموديل ده لسه مالوش مراحل، فمفيش سعر مراحل يتحسب.</p>' : unpriced ? '<p class="hint">' + unpriced + ' مرحلة من ' + mst.length + ' لسه مالهاش سعر.</p>' : '');
  if (can('orders', 'edit')) h += '<div class="row2"><div class="fld"><label for="oSt">الحالة</label><select id="oSt">' + STATUSES.map(s => opt(s, s, s === o.status)).join('') + '</select></div>' +
    '<div class="fld"><label for="oDue">تاريخ التسليم</label><input type="date" id="oDue" value="' + esc(o.due_date || '') + '"></div></div>' +
    '<div class="acts"><button class="ghost" id="oUpd">حفظ الحالة والتاريخ</button></div>';
  if (can('orders', 'delete')) h += '<div class="acts"><button class="danger" id="oDel">حذف الأمر</button></div>';
  h += '<h3 style="margin-top:22px">اللوازم: المطلوب والمستلم من العميل</h3>';
  h += t.mats.length ? table(t.mats, [['الخامة', x => x.m.name], ['للقطعة', x => fmt(x.m.quantity_per_piece, 4) + ' ' + (x.m.unit || ''), 1], ['المطلوب', x => fmt(x.req) + ' ' + (x.m.unit || ''), 1],
    ['المستلم', x => fmt(x.rec) + ' ' + (x.m.unit || ''), 1], ['الفرق', x => x.short > 0.0001 ? 'ناقص ' + fmt(x.short) : x.short < -0.0001 ? 'زيادة ' + fmt(-x.short) : 'كامل', 1]])
    : '<p class="mute">الموديل ده مالوش لوازم متسجلة، فمش هنقدر نحسب المطلوب.</p>';
  const recs = S.oRec.filter(r => r.order_id === o.id);
  h += '<h3 style="margin-top:22px">استلام الخامات</h3>' + table(recs, [['التاريخ', r => r.receipt_date, 0, 1], ['الخامة', r => r.material_name_snapshot], ['الكمية', r => fmt(r.quantity) + ' ' + (r.unit_snapshot || ''), 1], ['ملاحظات', r => r.notes || '']],
    {empty: 'لسه مفيش خامات مستلمة للأمر ده.', acts: can('receipts', 'delete') ? r => '<button class="danger sm" data-rdel="' + esc(r.id) + '">حذف</button>' : null});
  if (can('receipts', 'add') && t.mats.length) h += '<div class="box form" style="margin-top:12px"><h3>تسجيل استلام</h3>' +
    '<div class="fld"><label for="rM">الخامة</label><select id="rM">' + t.mats.map(x => opt(x.m.id, x.m.name + ' (' + (x.m.unit || '') + ')' + (x.short > 0.0001 ? ' · ناقص ' + fmt(x.short) : ''))).join('') + '</select></div>' +
    '<div class="row2"><div class="fld"><label for="rQ">الكمية</label><input type="number" inputmode="decimal" min="0" step="any" id="rQ"></div>' +
    '<div class="fld"><label for="rD">التاريخ</label><input type="date" id="rD" value="' + today() + '"></div></div>' +
    '<div class="fld"><label for="rN">ملاحظات</label><input type="text" autocomplete="off" id="rN"></div><div class="acts"><button id="rSave">حفظ الاستلام</button></div></div>';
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
const DEPTS = []; // filled from the departments list in the database (loadRef)
// field: [key, label, type, required, flag]; type: text | number | select:<list> | ref:<refList>; flag 'money' = hidden from roles without money
const ENT = {
  departments: {t: 'الأقسام', one: 'قسم', w: ['owner', 'manager'], d: ['owner', 'manager'],
    f: [['name', 'اسم القسم', 'text', 1], ['display_order', 'الترتيب في القايمة', 'number']],
    title: r => r.name, sub: r => { const w = S.ref.workers.filter(x => x.dept === r.name).length, st = S.ref.stages.filter(x => x.dept === r.name).length; return (w ? w + ' عامل' : '') + (w && st ? ' · ' : '') + (st ? st + ' مرحلة' : '') || 'مش مستخدم لسه'; },
    num: () => ''},
  workers: {t: 'العمال', one: 'عامل', w: ['owner', 'manager', 'accountant'], d: ['owner', 'manager', 'accountant'],
    f: [['code', 'الكود', 'text'], ['name', 'الاسم', 'text', 1], ['dept', 'القسم', 'select:DEPTS'], ['hourly_rate', 'سعر الساعة (جنيه)', 'number', 1, 'money'], ['active_status', 'الحالة', 'select:ACTIVE', 1]],
    title: r => wName(r), sub: r => [r.dept, r.active_status].filter(Boolean).join(' · '), num: r => canMoney() ? fmt(r.hourly_rate) + ' ج/ساعة' : ''},
  stages: {t: 'المراحل', one: 'مرحلة', w: ['owner', 'manager', 'supervisor'], d: ['owner', 'manager'], byModel: 1,
    f: [['model_id', 'الموديل', 'ref:models'], ['display_order', 'الترتيب في الخط', 'number', 1], ['name', 'اسم المرحلة', 'text', 1], ['dept', 'القسم', 'select:DEPTS'], ['is_support', 'نوع المرحلة', 'yesno:مساعدة (بنك / تحضير، مش بتطلّع قطع)|إنتاج'], ['price_per_piece', 'سعر المرحلة للقطعة (جنيه)', 'number']],
    title: r => (r.display_order ? r.display_order + '. ' : '') + r.name, sub: r => [r.dept, r.is_support ? 'مساعدة' : ''].filter(Boolean).join(' · '), num: r => +r.price_per_piece ? fmt(r.price_per_piece) + ' ج/قطعة' : ''},
  models: {t: 'الموديلات', one: 'موديل', w: ['owner', 'manager'], d: ['owner', 'manager'],
    f: [['code', 'كود الموديل', 'text'], ['name', 'اسم الموديل', 'text', 1], ['client_id', 'العميل', 'ref:clients'], ['price_per_piece', 'سعر التصنيع للقطعة (جنيه)', 'number', 1, 'money']],
    title: r => r.name + (r.code ? ' (' + r.code + ')' : ''), sub: r => ((byId(S.ref.clients, r.client_id) || {}).name || '') + ' · ' + S.ref.stages.filter(s => s.model_id === r.id).length + ' مرحلة بمجموع ' + fmt(S.ref.stages.filter(s => s.model_id === r.id).reduce((x, s) => x + (+s.price_per_piece || 0), 0)) + ' ج · ' + S.ref.materials.filter(m => m.model_id === r.id).length + ' لوازم', num: r => canMoney() ? fmt(r.price_per_piece) + ' ج' : ''},
  materials: {t: 'لوازم الموديل', one: 'لازمة', w: ['owner', 'manager', 'supervisor'], d: ['owner', 'manager'], byModel: 1,
    f: [['model_id', 'الموديل', 'ref:models', 1], ['name', 'اسم الخامة / اللازمة', 'text', 1], ['quantity_per_piece', 'الكمية للقطعة الواحدة', 'number', 1], ['unit', 'الوحدة (متر، قطعة، سم…)', 'text'], ['notes', 'ملاحظات', 'text']],
    title: r => r.name, sub: r => r.notes || '', num: r => fmt(r.quantity_per_piece, 4) + ' ' + (r.unit || '')},
  clients: {t: 'العملاء', one: 'عميل', w: ['owner', 'manager', 'accountant'], d: ['owner', 'manager', 'accountant'],
    f: [['name', 'اسم العميل', 'text', 1], ['phone', 'التليفون', 'text'], ['notes', 'ملاحظات', 'text']],
    title: r => r.name, sub: r => [r.phone, r.notes].filter(Boolean).join(' · '), num: () => ''},
  assets: {t: 'الأصول', one: 'أصل', w: ['owner', 'manager'], d: ['owner', 'manager'], r: ['owner', 'manager', 'accountant', 'viewer'],
    f: [['code', 'كود الأصل', 'text'], ['name', 'اسم الأصل', 'text', 1], ['category', 'النوع', 'select:ACATS'], ['purchase_date', 'تاريخ الشراء', 'date'], ['cost', 'التكلفة (جنيه)', 'number', 0, 'money'], ['status', 'الحالة', 'select:ASTATES'], ['notes', 'المكان / ملاحظات', 'text']],
    title: r => r.name + (r.code ? ' (' + r.code + ')' : ''), sub: r => [r.category, r.status, r.purchase_date ? 'شراء ' + r.purchase_date : '', r.notes].filter(Boolean).join(' · '), num: r => canMoney() ? fmt(r.cost) + ' ج' : ''}
};
const LISTS = {DEPTS, ACTIVE: ['شغال', 'متوقف'], ACATS: ['ماكينة', 'قوالب وأدوات', 'أثاث ومكاتب', 'أجهزة', 'مركبات', 'أخرى'], ASTATES: ['شغال', 'صيانة', 'خارج الخدمة', 'مباع']};
const entVisible = k => k === 'users' ? isOwner() : can(k);
if (!S.ent) S.ent = 'workers';
async function vData() {
  const v = $('view');
  v.innerHTML = '<div class="head"><h1>البيانات الأساسية</h1></div><div class="seg" role="group" aria-label="النوع">' +
    ['workers', 'departments'].concat(Object.keys(ENT).filter(k => k !== 'workers' && k !== 'departments'), 'users').filter(entVisible).map(k => '<button data-e="' + k + '" aria-pressed="' + (S.ent === k) + '">' + esc(k === 'users' ? 'المستخدمين' : ENT[k].t) + '</button>').join('') + '</div>' +
    '<div class="split"><section class="box form" id="dForm"></section><section class="box"><div id="dList"><p class="mute">بيحمّل…</p></div></section></div>';
  v.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { S.ent = b.dataset.e; S.edit = null; vData(); });
  if (!entVisible(S.ent)) S.ent = 'workers';
  if (S.ent === 'users') return drawUsers();
  try { await loadRef(); } catch (e) { $('dList').textContent = errMsg(e); return; }
  if (S.view !== 'data') return;
  drawData();
}
function drawData() {
  const e = ENT[S.ent], canW = can(S.ent, 'add') || can(S.ent, 'edit'), canD = can(S.ent, 'delete');
  if (e.byModel && (S.entModel === undefined || (S.entModel && !byId(S.ref.models, S.entModel)))) S.entModel = (S.ref.models[0] || {}).id || '';
  let rows = S.ref[S.ent].slice();
  if (e.byModel) rows = rows.filter(r => (r.model_id || '') === (S.entModel || ''));
  if (S.ent === 'stages') rows.sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
  let h = '<div class="head" style="margin-bottom:8px"><h2>' + esc(e.t) + ' <span class="mute" style="font-size:15px">(' + rows.length + ')</span></h2></div>';
  if (S.ent === 'stages' && rows.length) {
    // total of stage prices per piece for this model, compared with what the client pays per piece
    const tot = rows.reduce((x, r) => x + (+r.price_per_piece || 0), 0), sup = rows.filter(r => r.is_support).reduce((x, r) => x + (+r.price_per_piece || 0), 0);
    const priced = rows.filter(r => +r.price_per_piece > 0).length, mo = byId(S.ref.models, S.entModel);
    h += '<div class="kpis" style="margin-top:0"><div class="kpi key"><b>' + esc(money(tot)) + '</b>مجموع سعر المراحل للقطعة' + (sup ? '<br><span style="font-size:13px">منها مساعدة ' + esc(money(sup)) + '</span>' : '') + '</div>' +
      (can('reports') && mo && +mo.price_per_piece ? '<div class="kpi"><b>' + esc(money(mo.price_per_piece)) + '</b>سعر التصنيع من العميل</div><div class="kpi' + (mo.price_per_piece - tot < 0 ? ' bad' : '') + '"><b>' + esc(money(mo.price_per_piece - tot)) + '</b>الفرق للقطعة</div>' : '') + '</div>' +
      (priced < rows.length ? '<p class="hint" style="margin-top:-6px">' + (rows.length - priced) + ' مرحلة من ' + rows.length + ' لسه مالهاش سعر.</p>' : '');
  }
  if (e.byModel) h += '<div class="fld" style="margin-top:0;margin-bottom:10px"><label for="dM">الموديل</label><select id="dM">' + S.ref.models.map(m => opt(m.id, m.name + (m.code ? ' (' + m.code + ')' : ''), m.id === S.entModel)).join('') +
    (S.ent === 'stages' ? opt('', 'مراحل مش مربوطة بموديل', S.entModel === '') : '') + '</select></div>';
  h += rows.length ? '<div class="tw"><table><tbody>' + rows.map(r => '<tr' + (r.id === S.edit ? ' class="sel"' : '') + '><td><b>' + esc(e.title(r)) + '</b>' + (e.sub(r) ? '<div class="mute" style="font-size:14px">' + esc(e.sub(r)) + '</div>' : '') + '</td>' +
    '<td class="n">' + esc(e.num(r)) + '</td><td class="a">' + (can(S.ent, 'edit') ? '<button class="ghost sm" data-ed="' + esc(r.id) + '">تعديل</button> ' : '') + (canD ? '<button class="danger sm" data-del="' + esc(r.id) + '">حذف</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>'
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
  if (!r && !can(S.ent, 'add')) { f.innerHTML = '<p class="hint">تقدر تعدّل بس: دوس "تعديل" على سطر من الجدول.</p>'; return; }
  const money = canMoney() || (S.ent === 'workers' && can('workers', 'edit'));
  const defs = {};
  if (!r) {
    if (e.byModel) defs.model_id = S.entModel || '';
    if (S.ent === 'stages') defs.display_order = rows.reduce((x, s) => Math.max(x, +s.display_order || 0), 0) + 1;
    if (S.ent === 'workers') defs.active_status = 'شغال';
    if (S.ent === 'materials') defs.unit = 'قطعة';
    if (S.ent === 'assets') defs.status = 'شغال';
    if (S.ent === 'departments') defs.display_order = S.ref.departments.reduce((x, d) => Math.max(x, +d.display_order || 0), 0) + 1;
  }
  const val = k => r ? (r[k] ?? '') : (defs[k] ?? '');
  f.innerHTML = '<h2>' + (r ? 'تعديل ' + esc(e.one) : 'إضافة ' + esc(e.one)) + '</h2>' + e.f.filter(x => x[4] !== 'money' || money).map(([k, l, t, req]) => {
    const id = 'x_' + k, lab = '<label for="' + id + '">' + esc(l) + (req ? ' *' : '') + '</label>';
    if (t === 'text') return '<div class="fld">' + lab + '<input type="text" autocomplete="off" id="' + id + '" value="' + esc(val(k)) + '"></div>';
    if (t === 'number') return '<div class="fld">' + lab + '<input type="number" inputmode="decimal" step="any" min="0" id="' + id + '" value="' + esc(val(k)) + '"></div>';
    if (t === 'date') return '<div class="fld">' + lab + '<input type="date" id="' + id + '" value="' + esc(val(k)) + '"></div>';
    if (t.startsWith('yesno:')) { const [yes, no] = t.slice(6).split('|'); return '<div class="fld">' + lab + '<select id="' + id + '">' + opt('false', no, !val(k)) + opt('true', yes, !!val(k)) + '</select></div>'; }
    const [kind, src] = t.split(':'), items = kind === 'select' ? LISTS[src].map(x => [x, x]) : S.ref[src].map(x => [x.id, x.name]);
    return '<div class="fld">' + lab + '<select id="' + id + '">' + (req ? '' : opt('', '—', val(k) === '')) + items.map(([a, b]) => opt(a, b, String(val(k)) === String(a))).join('') + '</select></div>';
  }).join('') + (S.ent === 'stages' ? '<p class="hint">لو كتبت رقم ترتيب موجود، المرحلة دي هتاخده والمراحل اللي بعده هتتأخر رقم لوحدها، ولو مسحت مرحلة اللي بعدها بيطلعوا رقم. بعد الحفظ الترتيب بيزيد لوحده، فتقدر تكتب مراحل الخط ورا بعض بسرعة. آخر رقم ترتيب في الموديل هو المرحلة اللي بيتحسب منها المنتج المنتهي.</p>' : '') +
    '<div class="acts"><button id="dSave">' + (r ? 'حفظ التعديل' : 'إضافة') + '</button>' + (r ? '<button class="ghost" id="dCancel">إلغاء</button>' : '') + '</div>' +
    (!r && e.byModel ? bulkHtml() : '');
  if (r) $('dCancel').onclick = () => { S.edit = null; drawData(); };
  if (S.ent === 'stages' && $('x_model_id')) {
    // on phones the list is below the form, so show the model's total right under the model field too
    const sm = () => { const m = $('x_model_id').value, st = S.ref.stages.filter(x => (x.model_id || '') === m), t = st.reduce((x, y) => x + (+y.price_per_piece || 0), 0);
      return st.length ? 'مجموع سعر مراحل الموديل ده: ' + fmt(t) + ' ج للقطعة (' + st.length + ' مرحلة)' : ''; };
    $('x_model_id').closest('.fld').insertAdjacentHTML('beforeend', '<p class="hint" id="xSum" style="font-weight:600;color:var(--ink)"></p>');
    $('xSum').textContent = sm(); $('x_model_id').addEventListener('change', () => { $('xSum').textContent = sm(); });
  }
  if (S.ent === 'stages' && $('x_dept') && $('x_is_support')) $('x_dept').onchange = () => { $('x_is_support').value = $('x_dept').value === 'بنك' ? 'true' : 'false'; };
  if (!r && e.byModel) bindBulk(rows);
  $('dSave').onclick = async () => {
    const p = {};
    for (const [k, l, t, req, flag] of e.f) {
      if (flag === 'money' && !money) continue;
      const raw = $('x_' + k).value.trim();
      if (req && raw === '') return toast('اكتب ' + l.replace(/ \(.*\)$/, '') + '.', true);
      p[k] = t.startsWith('yesno:') ? raw === 'true' : t === 'number' ? (raw === '' ? 0 : Number(raw)) : (raw === '' ? null : raw);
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



// speech -> one callback per finished sentence (used by the bulk boxes)
function bindDictation(btn, onSentence, idle) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec = null;
  const label = t => { const sp = btn.querySelector('span'); if (sp) sp.textContent = t; };
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'ar-EG'; rec.interimResults = false; rec.continuous = true;
    let done = 0;
    rec.onresult = e => { for (let i = done; i < e.results.length; i++) if (e.results[i].isFinal) { const t = e.results[i][0].transcript.trim(); if (t) onSentence(t); done = i + 1; } };
    rec.onerror = e => { toast(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'اسمح للمتصفح يستخدم المايك من الإعدادات.' : e.error === 'no-speech' ? 'مسمعتش حاجة. جرّب تاني.' : 'التسجيل وقف: ' + e.error, true); };
    rec.onend = () => { rec = null; btn.classList.remove('rec'); label(idle); };
    try { rec.start(); btn.classList.add('rec'); label('بسمعك… دوس لما تخلص'); } catch (e) { rec = null; bad(e); }
  };
}
// a spoken sentence -> bulk lines: "قص الوش قسم مكنة سعر 1.5" -> "قص الوش | مكنة | 1.5"
function spokenToBulk(txt, stages) {
  const V = window.CarryVoice, n = x => V.norm(x);
  const parts = txt.split(/[،,؛\n]|\s(?:وبعدين|بعدين|بعدها|وبعدها|اللي بعدها|المرحله اللي بعدها|المرحلة اللي بعدها|سطر جديد|التاليه|التالية)\s/).map(x => x.trim()).filter(Boolean);
  return parts.map(p => {
    let name = p, a = '', b = '';
    if (stages) {
      // department: prefer the one said after the word "قسم", then the longest name, then the one said last; the first word of the sentence belongs to the stage name
      const flex = w => w.replace(/[ةه]/g, '[ةه]').replace(/[اأإآ]/g, '[اأإآ]');
      let best = null;
      [...DEPTS].sort((x, y) => y.length - x.length).forEach(d => {
        const re = new RegExp('(قسم\\s+)?(?:ال)?' + d.split(' ').map(flex).join('\\s+') + '(?=\\s|$|[،,.])', 'g'); let m;
        while ((m = re.exec(p))) {
          if (m.index > 0 && !/\s/.test(p[m.index - 1])) continue;
          if (!m[1] && m.index === 0) continue;
          const score = (m[1] ? 1e6 : 0) + d.length * 1e3 + m.index;
          if (!best || score > best.score) best = {d, i: m.index, len: m[0].length, score};
        }
      });
      if (best) { a = best.d; name = (p.slice(0, best.i) + ' ' + p.slice(best.i + best.len)); }
      const pp = V.prep(p), pm0 = pp.match(/(?:سعر|بسعر|السعر)\s*(\d+(?:\.\d+)?|نص|ربع)(?:\s*(?:و\s*)?(نص|ربع))?/) || pp.match(/(\d+(?:\.\d+)?|نص|ربع)(?:\s*(?:و\s*)?(نص|ربع))?\s*جنيه/);
      const pm = pm0 ? [pm0[0], pm0[1] === 'نص' ? '0.5' : pm0[1] === 'ربع' ? '0.25' : pm0[1], pm0[2]] : null;
      if (pm) { b = String(+pm[1] + (pm[2] === 'نص' ? 0.5 : pm[2] === 'ربع' ? 0.25 : 0)); const r1 = /(?:بسعر|السعر|سعر)\s*\S+(?:\s*(?:و\s*)?(?:نص|ربع))?(?:\s*جني[هة])?/; name = r1.test(name) ? name.replace(r1, ' ') : name.replace(/\S+\s*(?:و\s*)?(?:نص|ربع)?\s*جني[هة]/, ' '); }
    } else {
      const qm = V.prep(p).match(/(?:كميه|الكميه|بكميه)\s*(\d+(?:\.\d+)?|نص|ربع)\s*(\S+)?/);
      const UNITS = ['متر', 'سم', 'قطعة', 'كيلو', 'جرام', 'لفة', 'بكرة', 'علبة', 'زوج', 'طقم'];
      if (qm) { a = qm[1] === 'نص' ? '0.5' : qm[1] === 'ربع' ? '0.25' : qm[1]; b = qm[2] ? (UNITS.find(u => n(u) === qm[2]) || qm[2]) : ''; name = name.replace(/(?:بكمية|بكميه|الكمية|الكميه|كمية|كميه).*$/, ''); }
    }
    name = name.replace(/\s+/g, ' ').trim();
    return [name, a, b].filter((x, i) => i === 0 || x || (i === 1 && b)).join(' | ');
  }).filter(x => x && !/^\s*\|/.test(x));
}

// bulk add: one line per stage (name | dept | price) or per material (name | qty | unit), saved together (all or nothing)
function bulkHtml() {
  const st = S.ent === 'stages', m = byId(S.ref.models, S.entModel);
  return '<details class="box" style="margin-top:16px;background:var(--bg)"' + (S.bulkOpen ? ' open' : '') + ' id="bWrap"><summary style="font-weight:700;cursor:pointer;min-height:32px">' +
    (st ? 'إضافة مراحل كتير مرة واحدة' : 'إضافة لوازم كتير مرة واحدة') + '</summary>' +
    '<p class="hint">للموديل: <b>' + esc(m ? m.name : 'مراحل مش مربوطة بموديل') + '</b> (غيّره من القايمة في الناحية التانية). ' +
    (st ? 'سطر لكل مرحلة: الاسم | القسم | السعر. القسم والسعر اختياري، والأقسام: ' + esc(DEPTS.join('، ')) + '. الترتيب بيكمل بعد آخر مرحلة.' : 'سطر لكل لازمة: الاسم | الكمية للقطعة | الوحدة. الكمية والوحدة اختياري.') + '</p>' +
    (window.SpeechRecognition || window.webkitSpeechRecognition ? '<button class="mic" id="bMic" type="button">' + MIC + '<span>' + (st ? 'قول المراحل بصوتك' : 'قول اللوازم بصوتك') + '</span></button><p class="hint">' +
      (st ? 'قول كل مرحلة واسكت ثانية، كل جملة هتبقى سطر. وتقدر تقول القسم والسعر: «قص الوش قسم مكنة سعر 1.5».' : 'قول كل لازمة واسكت ثانية. قول الكمية بكلمة «كمية»: «قماش بطانة كمية نص متر».') + '</p>' : '') +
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
      out.push({model_id: S.entModel || null, display_order: ++n, name, dept, price_per_piece: price, is_support: dept === 'بنك'});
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
  if ($('bMic')) bindDictation($('bMic'), txt => {
    const lines = spokenToBulk(txt, S.ent === 'stages');
    const cur = $('bTxt').value.replace(/\s+$/, '');
    $('bTxt').value = (cur ? cur + '\n' : '') + lines.join('\n'); info();
  }, S.ent === 'stages' ? 'قول المراحل بصوتك' : 'قول اللوازم بصوتك');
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


// ---------- view: money (treasury, payments in, expenses out, deliveries, client accounts, worker balances) ----------
const ECATS = ['إيجار', 'كهرباء ومياه', 'خامات مساعدة', 'صيانة', 'مواصلات ونقل', 'مرتبات إدارة', 'مستلزمات', 'مرتب مدير مصنع', 'مرتب مدير تشغيل', 'مرتب محاسب', 'مرتب مخزن', 'مرتب عمالة بنك', 'مرتب عمالة مكنة', 'مرتب القص', 'سلف عمالة', 'أخرى'];
LISTS.ECATS = ECATS; LISTS.METHODS = ['نقدي', 'تحويل بنكي', 'شيك', 'أخرى', 'رصيد افتتاحي'];
// an opening balance is the client's old credit from before the system: it counts in his account, never as cash in the treasury
const OPENING = 'رصيد افتتاحي', isCash = r => r.method !== OPENING;
const MSUB = {reports: 'التقارير', treasury: 'الخزنة', payments: 'الوارد', expenses: 'الصادر', deliveries: 'التسليمات', clients: 'حسابات العملاء', workers: 'أرصدة العمال'};
// adj = cash count correction, own = owner withdrawals: both move cash only, never factory cost, profit or a client's account
const ADJ = 'تسوية خزنة', OWN = 'مسحوبات صاحب المصنع';
LISTS.ECATS.push(OWN, ADJ);
const KIND = {fac: 'مصروف مصنع', adv: 'مدفوع لعامل', cli: 'على حساب عميل', own: 'مسحوبات صاحب المصنع', adj: 'تسوية خزنة'};
const xk = r => r.category === ADJ ? 'adj' : r.category === OWN ? 'own' : (r.category === 'سلف عمالة' || r.worker_id) ? 'adv' : (r.client_id ? 'cli' : 'fac');
const monthRange = () => { const d = new Date(); return {f: ymd(new Date(d.getFullYear(), d.getMonth(), 1)), t: ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))}; };
const inR = d => (!S.rg.f || d >= S.rg.f) && (!S.rg.t || d <= S.rg.t);
const money = v => fmt(v) + ' ج';
const MF = {
  payments: {t: 'payments', date: 'payment_date', one: 'دفعة من عميل', hint: 'كل مبلغ استلمته من عميل. «رصيد افتتاحي» لرصيد قديم من قبل السيستم: بيتحسب للعميل ومش بيدخل الخزنة. المتبقي على العميل = قيمة التسليمات + المصروفات المحمّلة عليه - المحصّل.',
    f: [['payment_date', 'التاريخ', 'date', 1], ['client_id', 'العميل', 'ref:clients', 1], ['amount', 'المبلغ المحصّل (جنيه)', 'number', 1], ['method', 'طريقة الدفع', 'select:METHODS'], ['reference_no', 'رقم المرجع / الشيك', 'text'], ['notes', 'ملاحظات', 'text']]},
  expenses: {t: 'expenses', date: 'expense_date', one: 'مصروف', hint: 'أجور العمال بتتحسب من الحضور فمتسجلهاش هنا. أي مبلغ بتدفعه لعامل (سلفة أو مرتب): اختار اسمه، وبيتخصم من مستحقه ومش بيتحسب على المصنع. المصروف اللي على حساب عميل: اختار العميل، وبيتحسب عليه.',
    f: [['expense_date', 'التاريخ', 'date', 1], ['category', 'البند', 'select:ECATS', 1], ['amount', 'المبلغ (جنيه)', 'number', 1], ['worker_id', 'العامل (لو المبلغ اتدفع له)', 'ref:workers'], ['client_id', 'على حساب عميل', 'ref:clients'], ['description', 'البيان', 'text']]},
  deliveries: {t: 'deliveries', date: 'delivery_date', one: 'تسليم', hint: 'القيمة = الكمية × سعر التصنيع في الموديل وقت التسليم، وبتتثبت مع السجل.',
    f: [['delivery_date', 'التاريخ', 'date', 1], ['model_id', 'الموديل', 'ref:models', 1], ['client_id', 'العميل', 'ref:clients', 1], ['quantity', 'الكمية المسلّمة (قطعة)', 'number', 1], ['order_no', 'أمر التصنيع', 'order'], ['delivery_note_no', 'رقم إذن التسليم', 'text'], ['notes', 'ملاحظات', 'text']]}
};
async function vMoney() {
  const v = $('view');
  if (!canAny(MONEY_RES)) { v.innerHTML = '<h1>الحسابات</h1><p class="mute">مش مسموحلك تشوف الحسابات.</p>'; return; }
  if (!S.rg) S.rg = monthRange();
  const subOk = k => ({reports: can('reports') && canMoney(), workers: can('reports') && canMoney(), treasury: can('reports'), clients: can('reports')})[k] ?? can(k);
  if (!S.msub || !subOk(S.msub)) S.msub = Object.keys(MSUB).find(subOk);
  v.innerHTML = '<div class="head"><h1>الحسابات</h1></div><div class="seg" role="group" aria-label="الحسابات">' +
    Object.keys(MSUB).filter(subOk).map(k => '<button data-m="' + k + '" aria-pressed="' + (S.msub === k) + '">' + esc(MSUB[k]) + '</button>').join('') + '</div>' +
    (S.msub !== 'clients' && S.msub !== 'reports' ? '<div class="row2" style="max-width:520px;margin-bottom:6px"><div class="fld" style="margin-top:0"><label for="rF">من</label><input type="date" id="rF" value="' + esc(S.rg.f || '') + '"></div>' +
      '<div class="fld" style="margin-top:0"><label for="rT">إلى</label><input type="date" id="rT" value="' + esc(S.rg.t || '') + '"></div></div>' +
      '<div class="seg"><button id="rMonth">الشهر ده</button><button id="rAll">كل الفترات</button></div>' : '') +
    '<div id="mBody"><p class="mute">بيحمّل…</p></div>';
  v.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.msub = b.dataset.m; S.edit = null; S.stmt = null; vMoney(); });
  if ($('rF')) { const go = () => { S.rg = {f: $('rF').value, t: $('rT').value}; drawMoney(); };
    $('rF').onchange = go; $('rT').onchange = go;
    $('rMonth').onclick = () => { S.rg = monthRange(); vMoney(); }; $('rAll').onclick = () => { S.rg = {f: '', t: ''}; vMoney(); }; }
  const r = await Promise.all([
    srt(all(() => sb.from('payments').select('*')), 'payment_date'), srt(all(() => sb.from('expenses').select('*')), 'expense_date'),
    srt(all(() => sb.from('deliveries').select('*')), 'delivery_date'),
    all(() => sb.from('attendance').select('id,worker_id,work_date,hours,worker_name_snapshot')).then(r => addRates('attendance', r))
  ]);
  if (S.view !== 'money') return;
  const e = r.find(x => x.error); if (e) { $('mBody').textContent = errMsg(e.error); return; }
  S.M = {payments: r[0].data, expenses: r[1].data, deliveries: r[2].data, attendance: r[3].data};
  drawMoney();
}
function drawMoney() {
  const k = S.msub;
  if (MF[k]) return drawMoneyEntity(k);
  if (k === 'reports') return drawReports();
  if (k === 'treasury') return drawTreasury();
  if (k === 'clients') return drawClients();
  if (k === 'workers') return drawWorkerBal();
}
function wBal(wid, skip) {
  const due = S.M.attendance.filter(a => a.worker_id === wid).reduce((x, a) => x + a.hours * a.hourly_rate_snapshot, 0);
  const paid = S.M.expenses.filter(x => x.worker_id === wid && x.id !== skip).reduce((x, a) => x + Number(a.amount), 0);
  return {due, paid, bal: due - paid};
}
function drawMoneyEntity(k) {
  const F = MF[k], all = S.M[k].filter(r => inR(r[F.date])).slice().reverse();
  const rows = k === 'expenses' && S.xf && S.xf !== 'all' ? all.filter(x => xk(x) === S.xf) : all;
  const r = S.edit ? S.M[k].find(x => x.id === S.edit) : null;
  const mw = can(k, 'add') || can(k, 'edit');
  $('mBody').innerHTML = '<div class="split">' + (mw ? '<section class="box form" id="mForm"></section>' : '') + '<section class="box"><div id="mList"></div></section></div>';
  let cols, foot;
  if (k === 'payments') {
    cols = [['التاريخ', x => x.payment_date, 0, 1], ['العميل', x => x.client_name_snapshot], ['المبلغ', x => money(x.amount), 1], ['الطريقة', x => [x.method, x.reference_no].filter(Boolean).join(' · ')], ['ملاحظات', x => x.notes || '']];
    foot = 'إجمالي المحصّل: ' + money(rows.reduce((x, a) => x + Number(a.amount), 0));
  } else if (k === 'expenses') {
    cols = [['التاريخ', x => x.expense_date, 0, 1], ['البند', x => x.category || ''], ['النوع', x => KIND[xk(x)] + (x.worker_name_snapshot ? ': ' + x.worker_name_snapshot : x.client_name_snapshot ? ': ' + x.client_name_snapshot : '')], ['البيان', x => x.description || ''], ['المبلغ', x => money(x.amount), 1]];
    const t = {fac: 0, adv: 0, cli: 0, own: 0, adj: 0}; all.forEach(x => t[xk(x)] += Number(x.amount)); S.xt = t;
    foot = 'الإجمالي: ' + money(rows.reduce((x, a) => x + Number(a.amount), 0));
  } else {
    cols = [['التاريخ', x => x.delivery_date, 0, 1], ['العميل', x => x.client_name_snapshot], ['الموديل', x => x.model_name_snapshot], ['الكمية', x => fmt(x.quantity), 1], ['السعر', x => fmt(x.unit_price_snapshot), 1], ['القيمة', x => money(x.amount_snapshot), 1], ['أمر', x => x.order_no || '', 0, 1], ['إذن', x => x.delivery_note_no || '']];
    foot = 'الإجمالي: ' + fmt(rows.reduce((x, a) => x + Number(a.quantity), 0)) + ' قطعة · ' + money(rows.reduce((x, a) => x + Number(a.amount_snapshot), 0));
  }
  const xs = S.xt || {fac: 0, adv: 0, cli: 0}, xb = (v, l, n) => '<button data-xf="' + v + '" aria-pressed="' + ((S.xf || 'all') === v) + '">' + l + (n !== undefined ? ' · ' + esc(money(n)) : '') + '</button>';
  $('mList').innerHTML = '<h2 style="margin-bottom:8px">' + esc(MSUB[k]) + ' <span class="mute" style="font-size:15px">(' + rows.length + ')</span></h2>' +
    (k === 'expenses' ? '<div class="seg" role="group" aria-label="النوع">' + xb('all', 'الكل') + xb('fac', 'مصروفات المصنع', xs.fac) + xb('cli', 'على حساب عملاء', xs.cli) + xb('adv', 'مدفوع لعمال', xs.adv) + (xs.own ? xb('own', 'مسحوبات', xs.own) : '') + (xs.adj ? xb('adj', 'تسوية خزنة', xs.adj) : '') + '</div>' : '') +
    table(rows, cols, {empty: 'مفيش حاجة متسجلة في الفترة دي.', sel: x => x.id === S.edit, foot: rows.length ? foot : '',
      acts: mw || can(k, 'delete') ? x => (can(k, 'edit') ? '<button class="ghost sm" data-ed="' + esc(x.id) + '">تعديل</button> ' : '') + (can(k, 'delete') ? '<button class="danger sm" data-del="' + esc(x.id) + '">حذف</button>' : '') : null});
  $('mList').querySelectorAll('[data-xf]').forEach(b => b.onclick = () => { S.xf = b.dataset.xf; drawMoney(); });
  $('mList').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { S.edit = b.dataset.ed; drawMoney(); $('mForm').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  $('mList').querySelectorAll('[data-del]').forEach(b => armDelete(b, async () => { if (await del(F.t, b.dataset.del)) { if (S.edit === b.dataset.del) S.edit = null; vMoney(); } }));
  if (mw) drawMoneyForm(k, r);
}
function drawMoneyForm(k, r) {
  const F = MF[k], f = $('mForm');
  if (!r && !can(k, 'add')) { f.innerHTML = '<p class="hint">تقدر تعدّل بس: دوس "تعديل" على سطر من الجدول.</p>'; return; }
  const val = key => r ? (r[key] ?? '') : (key === F.date ? today() : key === 'method' ? 'نقدي' : '');
  f.innerHTML = '<h2>' + (r ? 'تعديل ' : 'تسجيل ') + esc(F.one) + '</h2><p class="hint">' + esc(F.hint) + '</p>' + F.f.map(([key, l, t, req]) => {
    const id = 'm_' + key, lab = '<label for="' + id + '">' + esc(l) + (req ? ' *' : '') + '</label>';
    if (t === 'date') return '<div class="fld">' + lab + '<input type="date" id="' + id + '" value="' + esc(val(key)) + '"></div>';
    if (t === 'text') return '<div class="fld">' + lab + '<input type="text" autocomplete="off" id="' + id + '" value="' + esc(val(key)) + '"></div>';
    if (t === 'number') return '<div class="fld">' + lab + '<input type="number" inputmode="decimal" step="any" min="0" id="' + id + '" value="' + esc(val(key)) + '"></div>';
    if (t === 'order') return '<div class="fld">' + lab + '<select id="' + id + '"></select></div>';
    const [kind, src] = t.split(':'), items = kind === 'select' ? LISTS[src].map(x => [x, x]) : S.ref[src].filter(x => src !== 'workers' || x.active_status !== 'متوقف' || (r && r[key] === x.id)).map(x => [x.id, src === 'workers' ? wName(x) : x.name]);
    return '<div class="fld">' + lab + '<select id="' + id + '">' + opt('', req ? 'اختار' : '—', val(key) === '') + items.map(([a, b]) => opt(a, b, String(val(key)) === String(a))).join('') + '</select></div>';
  }).join('') + '<p class="hint" id="mInfo"></p><div class="acts"><button id="mSave">' + (r ? 'حفظ التعديل' : 'حفظ') + '</button>' + (r ? '<button class="ghost" id="mCancel">إلغاء</button>' : '') + '</div>';
  if (r) $('mCancel').onclick = () => { S.edit = null; drawMoney(); };
  if (k === 'deliveries') {
    const fillOrders = keep => { const m = $('m_model_id').value, oo = openOrders().filter(o => o.model_id === m), cur = keep ? (r && r.order_no) : null;
      let h = opt('', 'بدون أمر', false) + oo.map(o => opt(o.order_no, o.order_no + ' · ' + o.client_name_snapshot + ' · ' + fmt(o.quantity) + ' قطعة', cur ? cur === o.order_no : oo.length === 1)).join('');
      if (cur && !oo.some(o => o.order_no === cur)) h += opt(cur, cur, true);
      $('m_order_no').innerHTML = h; };
    const prev = () => { const m = byId(S.ref.models, $('m_model_id').value), q = Number($('m_quantity').value || 0), pr = r && r.model_id === $('m_model_id').value ? r.unit_price_snapshot : (m ? m.price_per_piece : 0);
      $('mInfo').textContent = m && q ? fmt(q) + ' × ' + fmt(pr) + ' = ' + money(Math.round(q * pr * 100) / 100) : ''; };
    $('m_model_id').onchange = () => { const m = byId(S.ref.models, $('m_model_id').value); if (m && m.client_id) $('m_client_id').value = m.client_id; fillOrders(false); prev(); };
    $('m_order_no').onchange = () => { const o = S.ref.orders.find(x => x.order_no === $('m_order_no').value); if (o) $('m_client_id').value = o.client_id; };
    $('m_quantity').oninput = prev; fillOrders(true); prev();
  }
  if (k === 'expenses') {
    // the kind is chosen first; only the field that kind needs is shown
    let kind = r ? xk(r) : (S.xf && S.xf !== 'all' ? S.xf : 'fac');
    $('m_category').closest('.fld').insertAdjacentHTML('beforebegin', '<div class="fld"><label>نوع المصروف *</label><div class="seg" role="group" aria-label="نوع المصروف" style="margin:0">' +
      '<button type="button" data-k="fac">مصروف مصنع</button><button type="button" data-k="cli">على حساب عميل</button><button type="button" data-k="adv">مدفوع لعامل</button><button type="button" data-k="own">مسحوبات صاحب المصنع</button><button type="button" data-k="adj">تسوية خزنة</button></div></div>');
    const cf0 = $('m_category').closest('.fld');
    const wf = $('m_worker_id').closest('.fld'), cf = $('m_client_id').closest('.fld');
    wf.querySelector('label').textContent = 'العامل *'; cf.querySelector('label').textContent = 'العميل *';
    const info = () => {
      if ($('m_category').value === 'سلف عمالة' && kind !== 'adv') { kind = 'adv'; }
      if ($('m_category').value === ADJ) kind = 'adj'; else if ($('m_category').value === OWN) kind = 'own';
      if (kind === 'adj' || kind === 'own') $('m_category').value = kind === 'adj' ? ADJ : OWN;
      cf0.classList.toggle('hide', kind === 'adj' || kind === 'own');
      f.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind));
      wf.classList.toggle('hide', kind !== 'adv'); cf.classList.toggle('hide', kind !== 'cli');
      const w = $('m_worker_id').value;
      if (kind === 'adv') { if (w) { const b = wBal(w, r && r.id), a = Number($('m_amount').value || 0); $('mInfo').textContent = 'هيتخصم من مستحق العامل. رصيده المتاح دلوقتي ' + money(b.bal) + (a > b.bal ? ' — المبلغ أكبر من رصيده.' : '.'); $('mInfo').style.color = a > b.bal ? 'var(--bad)' : ''; }
        else { $('mInfo').textContent = 'اختار العامل اللي استلم المبلغ.'; $('mInfo').style.color = ''; } }
      else if (kind === 'cli') { $('mInfo').textContent = 'هيتحسب على العميل في كشف حسابه، ومش بيتحسب على المصنع.'; $('mInfo').style.color = ''; }
      else if (kind === 'own') { $('mInfo').textContent = 'فلوس خدتها لنفسك من الخزنة: بتقلل الخزنة بس، ومش بتتحسب مصروف على المصنع ولا بتقلل الربح.'; $('mInfo').style.color = ''; }
      else if (kind === 'adj') { $('mInfo').textContent = 'لتظبيط رصيد الخزنة على الجرد الحقيقي (فلوس اتصرفت قبل السيستم أو فرق جرد). بتقلل الخزنة بس، ومش مصروف ولا بتأثر على الربح أو العملاء. اكتب السبب في البيان.'; $('mInfo').style.color = ''; }
      else { $('mInfo').textContent = 'مصروف على المصنع، وبيقلل الربح.'; $('mInfo').style.color = ''; }
    };
    f.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; const c = $('m_category').value; if ((kind !== 'adv' && c === 'سلف عمالة') || ((c === ADJ || c === OWN) && kind !== 'adj' && kind !== 'own')) $('m_category').value = ''; info(); });
    ['m_worker_id', 'm_client_id', 'm_category'].forEach(id => $(id).onchange = info); $('m_amount').oninput = info; info();
    S.xkind = () => kind;
  }
  $('mSave').onclick = async () => {
    const p = {};
    for (const [key, l, t, req] of F.f) {
      const raw = $('m_' + key).value.trim();
      if (req && raw === '') return toast('كمّل: ' + l.replace(/ \(.*\)$/, '') + '.', true);
      p[key] = t === 'number' ? Number(raw) : (raw === '' ? null : raw);
      if (t === 'number' && !(p[key] > 0)) return toast(l + ': لازم رقم أكبر من صفر.', true);
    }
    if (k === 'expenses') {
      const kd = S.xkind ? S.xkind() : 'fac';
      if (kd === 'adv') { if (!p.worker_id) return toast('اختار العامل.', true); p.client_id = null; }
      else if (kd === 'cli') { if (!p.client_id) return toast('اختار العميل.', true); p.worker_id = null; if (p.category === 'سلف عمالة') return toast('السلفة نوعها مدفوع لعامل.', true); }
      else if (kd === 'adj' || kd === 'own') { p.worker_id = null; p.client_id = null; p.category = kd === 'adj' ? ADJ : OWN; }
      else { p.worker_id = null; p.client_id = null; if (p.category === 'سلف عمالة') return toast('السلفة نوعها مدفوع لعامل.', true); if (p.category === ADJ || p.category === OWN) return toast('اختار النوع من الزراير اللي فوق.', true); }
    }
    $('mSave').disabled = true;
    const q = r ? sb.from(F.t).update(p).eq('id', r.id).select('id') : sb.from(F.t).insert(p).select('id');
    const {data, error} = await q; $('mSave').disabled = false;
    if (error) return bad(error);
    if (!data.length) return toast('مش مسموحلك تعدّل ده بدورك الحالي.', true);
    toast(r ? 'اتعدّل.' : 'اتسجل.'); S.edit = null; vMoney();
  };
}
function drawTreasury() {
  const M = [];
  S.M.payments.filter(isCash).forEach(r => M.push({d: r.payment_date, i: 1, a: +r.amount, k: 'in', l: 'تحصيل من ' + r.client_name_snapshot, s: [r.method, r.reference_no, r.notes].filter(Boolean).join(' · ')}));
  S.M.expenses.forEach(r => { const x = xk(r); M.push({d: r.expense_date, i: 2, a: +r.amount, k: x, l: x === 'adv' ? 'دفعة لعامل: ' + (r.worker_name_snapshot || '') + ' (' + (r.category || '') + ')' : x === 'adj' || x === 'own' ? r.category : (r.category || 'أخرى') + (x === 'cli' ? ' (على حساب ' + (r.client_name_snapshot || '') + ')' : ''), s: r.description || ''}); });
  M.sort((x, y) => x.d.localeCompare(y.d) || x.i - y.i);
  const R = [], T = {in: 0, fac: 0, adv: 0, cli: 0, own: 0, adj: 0}; let open = 0;
  M.forEach(m => { const sg = m.k === 'in' ? 1 : -1; if (S.rg.f && m.d < S.rg.f) { open += sg * m.a; return; } if (S.rg.t && m.d > S.rg.t) return; T[m.k] += m.a; R.push(m); });
  const out = T.fac + T.adv + T.cli + T.own + T.adj; let run = open;
  R.forEach(m => { run += m.k === 'in' ? m.a : -m.a; m.run = run; });
  $('mBody').innerHTML = '<div class="kpis"><div class="kpi"><b>' + esc(money(T.in)) + '</b>الوارد (محصّل)</div><div class="kpi"><b>' + esc(money(out)) + '</b>إجمالي الصادر</div>' +
    '<div class="kpi key"><b>' + esc(money(run)) + '</b>رصيد الخزنة آخر الفترة</div><div class="kpi' + (T.in - out < 0 ? ' bad' : '') + '"><b>' + esc(money(T.in - out)) + '</b>صافي الفترة</div>' +
    '<div class="kpi"><b>' + esc(money(T.fac)) + '</b>مصروفات المصنع</div><div class="kpi"><b>' + esc(money(T.adv)) + '</b>مدفوع لعمال</div><div class="kpi"><b>' + esc(money(T.cli)) + '</b>على حساب عملاء</div>' + (T.own ? '<div class="kpi"><b>' + esc(money(T.own)) + '</b>مسحوبات صاحب المصنع</div>' : '') + (T.adj ? '<div class="kpi"><b>' + esc(money(T.adj)) + '</b>تسوية خزنة</div>' : '') + '</div>' +
    '<section class="box"><h2 style="margin-bottom:6px">الحركة بالتاريخ</h2><p class="mute" style="margin:0 0 6px">رصيد قبل الفترة: <b class="num">' + esc(money(open)) + '</b> (من المسجّل في السيستم بس)</p>' +
    table(R.slice().reverse(), [['التاريخ', m => m.d, 0, 1], ['البيان', m => m.l + (m.s ? ' · ' + m.s : '')], ['وارد', m => m.k === 'in' ? fmt(m.a) : '', 1], ['صادر', m => m.k !== 'in' ? fmt(m.a) : '', 1], ['الرصيد', m => fmt(m.run), 1]],
      {empty: 'مفيش حركة في الفترة دي.'}) + '<p class="hint">كشف نقدي: كل مبلغ دخل أو خرج بتاريخه، وده شامل المدفوع للعمال. الأجور في الأرباح بتتحسب مرة واحدة من الحضور.</p></section>';
}
function clientAccounts() {
  const A = {}; S.ref.clients.forEach(c => A[c.id] = {id: c.id, n: c.name, q: 0, due: 0, chg: 0, paid: 0});
  const g = (id, n) => A[id] || (A[id] = {id, n: n || 'عميل', q: 0, due: 0, chg: 0, paid: 0});
  S.M.deliveries.forEach(r => { const a = g(r.client_id, r.client_name_snapshot); a.q += +r.quantity; a.due += +r.amount_snapshot; });
  S.M.payments.forEach(r => { g(r.client_id, r.client_name_snapshot).paid += +r.amount; });
  S.M.expenses.filter(r => xk(r) === 'cli').forEach(r => { g(r.client_id, r.client_name_snapshot).chg += +r.amount; });
  return Object.values(A).map(a => (a.bal = a.due + a.chg - a.paid, a));
}
function drawClients() {
  const L = clientAccounts().sort((x, y) => y.bal - x.bal);
  const tot = L.reduce((x, a) => ({due: x.due + a.due, chg: x.chg + a.chg, paid: x.paid + a.paid}), {due: 0, chg: 0, paid: 0});
  const bl = b => b < 0 ? 'مقدم ' + money(-b) : money(b);
  let h = '<div class="kpis"><div class="kpi"><b>' + esc(money(tot.due)) + '</b>إجمالي المسلّم</div><div class="kpi"><b>' + esc(money(tot.chg)) + '</b>مصروفات على العملاء</div><div class="kpi"><b>' + esc(money(tot.paid)) + '</b>إجمالي المحصّل</div>' +
    '<div class="kpi key"><b>' + esc(bl(tot.due + tot.chg - tot.paid)) + '</b>المتبقي على العملاء</div></div>' +
    '<section class="box"><h2 style="margin-bottom:6px">حسابات العملاء</h2><p class="hint" style="margin-top:0">الرصيد = المسلّم + المصروفات المحمّلة - المحصّل. بالسالب يبقى العميل دافع مقدم.</p>' +
    table(L, [['العميل', a => a.n], ['مسلّم', a => fmt(a.q) + ' قطعة', 1], ['قيمة المسلّم', a => money(a.due), 1], ['محمّل عليه', a => money(a.chg), 1], ['محصّل', a => money(a.paid), 1], ['الرصيد', a => bl(a.bal), 1]],
      {empty: 'مفيش عملاء.', sel: a => a.id === S.stmt, acts: a => '<button class="ghost sm" data-st="' + esc(a.id) + '">كشف حساب</button>'}) + '</section><div id="stmt"></div>';
  $('mBody').innerHTML = h;
  $('mBody').querySelectorAll('[data-st]').forEach(b => b.onclick = () => { S.stmt = b.dataset.st; drawClients(); $('stmt').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  if (S.stmt) {
    const id = S.stmt, a = L.find(x => x.id === id), E = [];
    S.M.deliveries.filter(r => r.client_id === id).forEach(r => E.push({d: r.delivery_date, i: 1, dr: +r.amount_snapshot, cr: 0, l: 'تسليم ' + fmt(r.quantity) + ' ' + r.model_name_snapshot + ' × ' + fmt(r.unit_price_snapshot) + (r.order_no ? ' · ' + r.order_no : '') + (r.delivery_note_no ? ' · إذن ' + r.delivery_note_no : '')}));
    S.M.expenses.filter(r => xk(r) === 'cli' && r.client_id === id).forEach(r => E.push({d: r.expense_date, i: 2, dr: +r.amount, cr: 0, l: 'مصروف عليه: ' + (r.category || '') + (r.description ? ' · ' + r.description : '')}));
    S.M.payments.filter(r => r.client_id === id).forEach(r => E.push({d: r.payment_date, i: 3, dr: 0, cr: +r.amount, l: (r.method === OPENING ? '' : 'دفعة ') + [r.method, r.reference_no].filter(Boolean).join(' · ')}));
    E.sort((x, y) => x.d.localeCompare(y.d) || x.i - y.i); let run = 0; E.forEach(e => { run += e.dr - e.cr; e.run = run; });
    $('stmt').innerHTML = '<section class="box" style="margin-top:18px"><h2 style="margin-bottom:6px">كشف حساب: ' + esc(a ? a.n : '') + '</h2>' +
      table(E, [['التاريخ', e => e.d, 0, 1], ['البيان', e => e.l], ['عليه', e => e.dr ? fmt(e.dr) : '', 1], ['دفع', e => e.cr ? fmt(e.cr) : '', 1], ['الرصيد', e => bl(e.run), 1]],
        {empty: 'مفيش حركة للعميل ده.', foot: E.length ? 'الرصيد الحالي: ' + bl(run) : ''}) + '</section>';
  }
}
function drawWorkerBal() {
  const W = {}; const g = (id, n) => W[id] || (W[id] = {id, n, h: 0, ot: 0, c: 0, a: 0, all: 0, allPaid: 0});
  S.ref.workers.forEach(w => g(w.id, wName(w)));
  const day = {};
  S.M.attendance.forEach(r => { const m = g(r.worker_id, r.worker_name_snapshot), c = r.hours * r.hourly_rate_snapshot; m.all += c;
    if (inR(r.work_date)) { m.h += +r.hours; m.c += c; const k = r.worker_id + '|' + r.work_date; day[k] = (day[k] || 0) + Number(r.hours); } });
  Object.keys(day).forEach(k => { g(k.split('|')[0]).ot += Math.max(0, day[k] - OT); });
  S.M.expenses.filter(r => r.worker_id).forEach(r => { const m = g(r.worker_id, r.worker_name_snapshot); m.allPaid += +r.amount; if (inR(r.expense_date)) m.a += +r.amount; });
  const L = Object.values(W).filter(m => m.all || m.allPaid || m.h).sort((x, y) => (y.all - y.allPaid) - (x.all - x.allPaid));
  const T = L.reduce((x, m) => ({c: x.c + m.c, a: x.a + m.a, b: x.b + m.all - m.allPaid}), {c: 0, a: 0, b: 0});
  $('mBody').innerHTML = '<div class="kpis"><div class="kpi"><b>' + esc(money(T.c)) + '</b>أجور الفترة (من الحضور)</div><div class="kpi"><b>' + esc(money(T.a)) + '</b>مدفوع لعمال في الفترة</div><div class="kpi key"><b>' + esc(money(T.b)) + '</b>المستحق للعمال (كل الفترات)</div></div>' +
    '<section class="box"><h2 style="margin-bottom:6px">أرصدة العمال</h2><p class="hint" style="margin-top:0">الأجر = ساعات الحضور × سعر الساعة وقت التسجيل، والسهر جواه بنفس السعر. الرصيد = كل الأجور - كل المدفوع له (سلف ومرتبات) من أول ما بدأ.</p>' +
    table(L, [['العامل', m => m.n], ['ساعات الفترة', m => fmt(m.h), 1], ['سهر', m => m.ot ? fmt(m.ot) : '', 1], ['أجر الفترة', m => money(m.c), 1], ['مدفوع في الفترة', m => money(m.a), 1], ['الرصيد المستحق', m => money(m.all - m.allPaid), 1]],
      {empty: 'لسه مفيش حضور أو مدفوعات للعمال.'}) + '</section>';
}


// ---------- users (owner only): runs through the admin-users server function, which re-checks the caller is an owner ----------
async function adminCall(body) {
  const {data, error} = await sb.functions.invoke('admin-users', {body});
  if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) {} throw new Error(m); }
  if (data && data.error) throw new Error(data.error);
  return data;
}
const genPass = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; let x = ''; const r = new Uint32Array(10); crypto.getRandomValues(r); r.forEach(n => x += a[n % a.length]); return x; };
async function drawUsers() {
  $('dForm').innerHTML = '<h2>إضافة مستخدم</h2><p class="hint">اكتب إيميل الشخص وباسورد مؤقت، واختار دوره. ابعتله الإيميل والباسورد، ويقدر يدخل على طول من نفس اللينك.</p>' +
    '<div class="fld"><label for="uE">الإيميل *</label><input type="email" id="uE" dir="ltr" autocomplete="off"></div>' +
    '<div class="fld"><label for="uP">الباسورد * (8 على الأقل)</label><div style="display:flex;gap:8px"><input type="text" autocomplete="off" id="uP" dir="ltr" autocomplete="off" value="' + genPass() + '"><button class="ghost sm" id="uGen" type="button" style="flex:none">جديد</button></div></div>' +
    '<div class="fld"><label for="uR">الدور *</label><select id="uR">' + ['supervisor', 'accountant', 'viewer', 'manager', 'owner'].filter(k => k !== 'owner' || S.role === 'owner').map(k => opt(k, ROLES[k])).join('') + '</select></div>' +
    '<p class="hint">الدور بيملا صلاحيات الشخص كبداية: مشرف الإنتاج (الحضور والإنتاج والمراحل واستلام الخامات، من غير فلوس)، المحاسب (الحسابات والحضور والأوامر والعمال)، مشاهد بس (يشوف من غير تعديل)، مدير المصنع (كل حاجة إلا المستخدمين والصلاحيات). بعد ما تضيفه، دوس "الصلاحيات" جنب اسمه عشان تغيّر أي صفحة. تغيير الدور من القايمة بيرجّع صلاحياته لقالب الدور الجديد.</p>' +
    '<div class="acts"><button id="uSave">إضافة المستخدم</button></div><p class="hint" id="uDone"></p>';
  $('uGen').onclick = () => { $('uP').value = genPass(); };
  $('uSave').onclick = async () => {
    const email = $('uE').value.trim(), password = $('uP').value, role = $('uR').value;
    if (!email || password.length < 8) return toast('اكتب الإيميل وباسورد 8 حروف أو أرقام على الأقل.', true);
    $('uSave').disabled = true;
    try { await adminCall({action: 'create', email, password, role});
      $('uDone').textContent = 'اتعمل الحساب. ابعت للشخص: اللينك ' + location.origin + ' · الإيميل ' + email + ' · الباسورد ' + password;
      toast('اتضاف ' + email + '.'); $('uE').value = ''; $('uP').value = genPass(); await listUsers();
    } catch (e) { bad(e); }
    $('uSave').disabled = false;
  };
  await listUsers();
}
async function listUsers() {
  const box = $('dList'); box.innerHTML = '<p class="mute">بيحمّل…</p>';
  let users;
  try { users = (await adminCall({action: 'list'})).users; } catch (e) { box.innerHTML = '<p style="color:var(--bad)">' + esc(errMsg(e)) + '</p>'; return; }
  if (S.view !== 'data' || S.ent !== 'users') return;
  users.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
  box.innerHTML = '<h2 style="margin-bottom:8px">المستخدمين <span class="mute" style="font-size:15px">(' + users.length + ')</span></h2><div class="tw"><table><tbody>' + users.map(u =>
    '<tr><td><b dir="ltr" style="overflow-wrap:anywhere">' + esc(u.email) + '</b>' + (u.me ? ' <span class="chip gray">إنت</span>' : '') +
    '<div class="mute" style="font-size:13px">' + (u.last_sign_in_at ? 'آخر دخول ' + esc(u.last_sign_in_at.slice(0, 10)) : 'لسه مدخلش') + '</div>' +
    (S.role !== 'owner' && u.role === 'owner' ? '<div style="margin-top:6px"><span class="chip">' + esc(ROLES.owner) + '</span></div></td><td class="a"></td></tr>' :
    '<div class="row2" style="margin-top:8px"><select data-role="' + esc(u.id) + '" aria-label="الدور">' + opt('', 'بدون دور (ممنوع يشوف حاجة)', !u.role) + Object.keys(ROLES).filter(k => k !== 'owner' || S.role === 'owner').map(k => opt(k, ROLES[k], u.role === k)).join('') + '</select>' +
    '<button class="ghost sm" data-pw="' + esc(u.id) + '">باسورد جديد</button></div>' + (u.role && u.role !== 'owner' ? '<button class="sm" style="margin-top:8px" data-perm="' + esc(u.id) + '">الصلاحيات</button>' : '') + '<div class="hint" data-pwbox="' + esc(u.id) + '"></div></td>' +
    '<td class="a">' + (u.me ? '' : '<button class="danger sm" data-udel="' + esc(u.id) + '">حذف</button>') + '</td></tr>')).join('') + '</tbody></table></div>' +
    '<p class="hint">"بدون دور" بيقفل على الشخص من غير ما تمسح حسابه. المسح نهائي.</p>';
  box.querySelectorAll('[data-role]').forEach(sel => sel.onchange = async () => {
    try { await adminCall({action: 'set_role', id: sel.dataset.role, role: sel.value || null}); toast('اتغيّر الدور.'); } catch (e) { bad(e); }
    listUsers();
  });
  box.querySelectorAll('[data-pw]').forEach(b => b.onclick = () => {
    const id = b.dataset.pw, w = box.querySelector('[data-pwbox="' + id + '"]'), np = genPass();
    w.innerHTML = '<div style="display:flex;gap:8px;margin-top:6px"><input type="text" dir="ltr" value="' + np + '" aria-label="الباسورد الجديد"><button class="sm" style="flex:none">حفظ</button></div>';
    w.querySelector('button').onclick = async () => { const pw = w.querySelector('input').value;
      try { await adminCall({action: 'set_password', id, password: pw}); w.textContent = 'اتغيّر الباسورد لـ: ' + pw + ' — ابعته للشخص.'; } catch (e) { bad(e); } };
  });
  box.querySelectorAll('[data-udel]').forEach(b => armDelete(b, async () => { try { await adminCall({action: 'delete', id: b.dataset.udel}); toast('اتمسح الحساب.'); listUsers(); } catch (e) { bad(e); } }));
  box.querySelectorAll('[data-perm]').forEach(b => b.onclick = () => drawPerms(users.find(u => u.id === b.dataset.perm)));
}

// ---------- permissions of one user (owner only; the database refuses anyone else) ----------
const ACT_AR = {view: 'يشوف', add: 'يضيف', edit: 'يعدّل', delete: 'يمسح'};
async function drawPerms(u) {
  const f = $('dForm'); f.innerHTML = '<p class="mute">بيحمّل…</p>'; f.scrollIntoView({behavior: 'smooth', block: 'start'});
  const [pr, rr, au] = await Promise.all([
    sb.from('user_permissions').select('resource,can_view,can_add,can_edit,can_delete').eq('user_id', u.id),
    sb.from('user_roles').select('role,read_only').eq('user_id', u.id).maybeSingle(),
    sb.from('permission_audit').select('resource,before,after,at').eq('user_id', u.id).order('at', {ascending: false}).limit(20)
  ]);
  const e = [pr, rr, au].find(x => x.error); if (e) { f.textContent = errMsg(e.error); return; }
  const cur = {}; (pr.data || []).forEach(x => { cur[x.resource] = Object.assign({}, x); });
  const RES = CarryPerms.resources(), TPL = CarryPerms.templates();
  const box = (res, a, on, dis) => '<input type="checkbox" data-r="' + esc(res) + '" data-a="' + a + '" aria-label="' + esc(ACT_AR[a]) + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '>';
  const draw = () => {
    const ro = $('pRO') ? $('pRO').checked : !!(rr.data && rr.data.read_only);
    $('pGrid').innerHTML = '<div class="tw"><table class="perm"><thead><tr><th>الصفحة</th>' + CarryPerms.ACTIONS.map(a => '<th>' + ACT_AR[a] + '</th>').join('') + '</tr></thead><tbody>' +
      RES.map(x => '<tr><td>' + esc(x.label) + '</td>' + CarryPerms.ACTIONS.map(a => '<td>' + (x.actions.includes(a) ? box(x.resource, a, cur[x.resource] && cur[x.resource]['can_' + a], ro && a !== 'view') : '') + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>';
    // any action needs view; taking view away takes the rest away
    $('pGrid').querySelectorAll('input').forEach(i => i.onchange = () => { const x = cur[i.dataset.r] || (cur[i.dataset.r] = {resource: i.dataset.r}); x['can_' + i.dataset.a] = i.checked;
      if (i.dataset.a !== 'view' && i.checked) x.can_view = true;
      if (i.dataset.a === 'view' && !i.checked) x.can_add = x.can_edit = x.can_delete = false;
      draw(); });
  };
  f.innerHTML = '<h2>صلاحيات <span dir="ltr">' + esc(u.email) + '</span></h2>' +
    '<p class="hint">اختار كل صفحة يشوفها، ولو يقدر يضيف أو يعدّل أو يمسح فيها. التغيير بيتطبق في الداتابيز على طول، وعنده بعد ما يحدّث الصفحة.</p>' +
    '<div class="fld"><label class="chk"><input type="checkbox" id="pRO"' + (rr.data && rr.data.read_only ? ' checked' : '') + '> مشاهد بس (يقفل الإضافة والتعديل والمسح كلهم)</label></div>' +
    '<div class="fld"><label for="pTpl">املا من دور</label><select id="pTpl">' + opt('', '— اختار —') + ['manager', 'accountant', 'supervisor', 'viewer'].map(k => opt(k, ROLES[k])).join('') + '</select></div>' +
    '<div id="pGrid"></div><div class="acts"><button id="pSave">حفظ الصلاحيات</button><button class="ghost" id="pBack">رجوع</button></div>' +
    '<h3 style="margin-top:16px">آخر التغييرات</h3>' + ((au.data || []).length ? '<ul class="audit">' + au.data.map(a => '<li><span class="mute" dir="ltr">' + esc(String(a.at).slice(0, 16).replace('T', ' ')) + '</span> ' +
      esc((RES.find(x => x.resource === a.resource) || {}).label || a.resource) + ': ' + esc(CarryPerms.ACTIONS.filter(k => a.after && a.after['can_' + k]).map(k => ACT_AR[k]).join('، ') || 'ولا حاجة') + '</li>').join('') + '</ul>' : '<p class="mute">لسه مفيش.</p>');
  draw();
  $('pRO').onchange = draw;
  $('pTpl').onchange = () => { const k = $('pTpl').value; if (!k) return;
    RES.forEach(x => { const t = TPL.find(y => y.role === k && y.resource === x.resource); cur[x.resource] = {resource: x.resource, can_view: !!(t && t.can_view), can_add: !!(t && t.can_add), can_edit: !!(t && t.can_edit), can_delete: !!(t && t.can_delete)}; });
    $('pRO').checked = k === 'viewer'; draw(); };
  $('pBack').onclick = () => drawUsers();
  $('pSave').onclick = async () => {
    $('pSave').disabled = true;
    const before = {}; (pr.data || []).forEach(x => { before[x.resource] = x; });
    const same = (a, b) => CarryPerms.ACTIONS.every(k => !!(a && a['can_' + k]) === !!(b && b['can_' + k]));
    const rows = RES.filter(x => !same(cur[x.resource], before[x.resource])).map(x => ({user_id: u.id, resource: x.resource,
      can_view: !!(cur[x.resource] && cur[x.resource].can_view), can_add: !!(cur[x.resource] && cur[x.resource].can_add),
      can_edit: !!(cur[x.resource] && cur[x.resource].can_edit), can_delete: !!(cur[x.resource] && cur[x.resource].can_delete)}));
    const ro = $('pRO').checked;
    let err = null;
    if (rows.length) { const r = await sb.from('user_permissions').upsert(rows, {onConflict: 'user_id,resource'}).select('resource'); err = r.error || (r.data && r.data.length !== rows.length ? {message: 'row-level security'} : null); }
    if (!err && ro !== !!(rr.data && rr.data.read_only)) { const r = await sb.from('user_roles').update({read_only: ro}).eq('user_id', u.id).select('user_id'); err = r.error || (!r.data.length ? {message: 'row-level security'} : null); }
    $('pSave').disabled = false;
    if (err) return bad(err);
    toast(rows.length || ro !== !!(rr.data && rr.data.read_only) ? 'اتحفظت الصلاحيات.' : 'مفيش تغيير.');
    drawPerms(u);
  };
}

// ---------- reports (inside money): weekly (Saturday to Friday) or monthly, same rules as the first version ----------
async function drawReports() {
  if (!S.rp) S.rp = {mode: 'week', ref: today()};
  const R = S.rp, ref = parseDay(R.ref); let a, z;
  if (R.mode === 'week') { const s = new Date(ref); s.setDate(ref.getDate() - (ref.getDay() + 1) % 7); const e = new Date(s); e.setDate(s.getDate() + 6); a = ymd(s); z = ymd(e); }
  else { a = ymd(new Date(ref.getFullYear(), ref.getMonth(), 1)); z = ymd(new Date(ref.getFullYear(), ref.getMonth() + 1, 0)); }
  const body = $('mBody');
  body.innerHTML = '<div class="seg"><button data-rm="week" aria-pressed="' + (R.mode === 'week') + '">أسبوعي</button><button data-rm="month" aria-pressed="' + (R.mode === 'month') + '">شهري</button>' +
    '<button id="rpPrev">→ السابق</button><button id="rpNext">التالي ←</button></div><p class="mute" style="margin:0 0 6px">من <span dir="ltr" class="nw">' + esc(a) + '</span> إلى <span dir="ltr" class="nw">' + esc(z) + '</span>' + (R.mode === 'week' ? ' · الأسبوع من السبت للجمعة' : '') + '</p><div id="rpBody"><p class="mute">بيحمّل…</p></div>';
  body.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { R.mode = b.dataset.rm; drawReports(); });
  const mv = n => { const d = parseDay(R.ref); if (R.mode === 'week') d.setDate(d.getDate() + 7 * n); else { d.setDate(1); d.setMonth(d.getMonth() + n); } R.ref = ymd(d); drawReports(); };
  $('rpPrev').onclick = () => mv(-1); $('rpNext').onclick = () => mv(1);
  const {data: logs, error} = await all(() => sb.from('production_logs').select('id,work_date,worker_id,worker_name_snapshot,stage_id,model_id,model_name_snapshot,stage_order_snapshot,stage_price_snapshot,pieces,rejected,hours').gte('work_date', a).lte('work_date', z)).then(r => addRates('production_logs', r, a, z));
  if (S.view !== 'money' || S.msub !== 'reports') return;
  if (error) { $('rpBody').textContent = errMsg(error); return; }
  const inP = d => d >= a && d <= z, P = {}, D = {}, C = {}, W = {}, dd = k => D[k] || (D[k] = {fin: 0, lab: 0, exp: 0, dl: 0, pay: 0, sv: 0});
  let TL = 0, TF = 0, TJ = 0, TE = 0, TR = 0, TA = 0, TC = 0, LA = 0;
  logs.forEach(r => {
    const st = byId(S.ref.stages, r.stage_id), m = (st ? st.model_id : r.model_id) || '', o = st ? (+st.display_order || 0) : (+r.stage_order_snapshot || 0), lb = r.hours * r.hourly_rate_snapshot;
    const mo = byId(S.ref.models, m), p = P[m] || (P[m] = {id: m, n: m ? ((mo || {}).name || r.model_name_snapshot || 'موديل') : 'بدون موديل', pr: mo ? +mo.price_per_piece : 0, fin: 0, rej: 0, lab: 0, dir: 0, dirH: 0, sup: 0});
    const sup = !!(st && st.is_support);
    dd(r.work_date).sv += (+r.pieces || 0) * (+r.stage_price_snapshot || 0);
    p.lab += lb; if (sup) p.sup += lb; else { p.dir += lb; p.dirH += +r.hours; } p.rej += +r.rejected; LA += lb; TJ += +r.rejected; dd(r.work_date);
    const wk = W[r.worker_id] || (W[r.worker_id] = {n: r.worker_name_snapshot, h: 0, pc: 0, rj: 0, sh: 0}); if (sup) wk.sh += +r.hours; else { wk.h += +r.hours; wk.pc += +r.pieces; wk.rj += +r.rejected; }
    if (o > 0 && m && o === lastStage(m)) { p.fin += +r.pieces; TF += +r.pieces; dd(r.work_date).fin += +r.pieces; }
  });
  S.M.attendance.filter(r => inP(r.work_date)).forEach(r => { const c = r.hours * r.hourly_rate_snapshot; TL += c; dd(r.work_date).lab += c; });
  S.M.expenses.filter(r => inP(r.expense_date)).forEach(r => { const x = xk(r); if (x === 'adj' || x === 'own') return; if (x === 'adv') { TA += +r.amount; return; } if (x === 'cli') { TC += +r.amount; return; }
    const k = r.category || 'أخرى'; TE += +r.amount; C[k] = (C[k] || 0) + +r.amount; dd(r.expense_date).exp += +r.amount; });
  Object.values(P).forEach(p => { p.rev = p.fin * p.pr; TR += p.rev; });
  // indirect pool = attendance wages not logged on a model's stages (bank, setup, idle, unlogged time), spread by direct machine hours
  const MP = Object.values(P).filter(p => p.id), logged = MP.reduce((x, p) => x + p.dir + p.sup, 0), pool = Math.max(0, TL - logged);
  const H = MP.reduce((x, p) => x + p.dirH, 0), F = MP.reduce((x, p) => x + p.fin, 0);
  MP.forEach(p => { p.alloc = pool * (H > 0 ? p.dirH / H : F > 0 ? p.fin / F : 0); p.full = p.dir + p.sup + p.alloc; p.unit = p.fin > 0 ? p.full / p.fin : null; p.profit = p.rev - p.full; });
  const dl = S.M.deliveries.filter(r => inP(r.delivery_date)), pm = S.M.payments.filter(r => inP(r.payment_date) && isCash(r)), DM = {}, DC = {};
  let DQ = 0, DA = 0, PA = 0;
  dl.forEach(r => { DQ += +r.quantity; DA += +r.amount_snapshot; dd(r.delivery_date).dl += +r.quantity;
    const m = DM[r.model_id] || (DM[r.model_id] = {n: r.model_name_snapshot, q: 0, v: 0}); m.q += +r.quantity; m.v += +r.amount_snapshot;
    const c = DC[r.client_id] || (DC[r.client_id] = {n: r.client_name_snapshot, q: 0, v: 0}); c.q += +r.quantity; c.v += +r.amount_snapshot; });
  pm.forEach(r => { PA += +r.amount; dd(r.payment_date).pay += +r.amount; });
  const NP = TR - TL - TE, NA = DA - TL - TE;
  if (!Object.keys(D).length) { $('rpBody').innerHTML = '<div class="empty">مفيش بيانات في الفترة دي.</div>'; return; }
  const k = (v, l, cls) => '<div class="kpi' + (cls ? ' ' + cls : '') + '"><b>' + esc(v) + '</b>' + esc(l) + '</div>';
  let h = '<div class="kpis">' + k(money(NA), 'صافي الربح الفعلي', NA < 0 ? 'bad' : 'key') + k(money(DA), 'الإيراد الفعلي (تسليمات)') + k(money(TL), 'العمالة (من الحضور)') + k(money(TE), 'مصروفات المصنع') +
    k(money(NP), 'صافي الربح التقديري', NP < 0 ? 'bad' : '') + k(money(TR), 'الإيراد التقديري (منتهي × السعر)') + k(fmt(TF), 'قطع منتهية') + k(fmt(TJ), 'مرفوض') + k(fmt(DQ), 'قطع مسلّمة') + k(money(PA), 'المحصّل من العملاء') +
    (TA ? k(money(TA), 'مدفوع لعمال (من الأجور، مش مصروف)') : '') + (TC ? k(money(TC), 'مصروفات على حساب عملاء') : '') + '</div>';
  if (LA > 0 && TL === 0) h += '<p class="hint" style="color:var(--bad)">تنبيه: فيه إنتاج متسجل في الفترة بس مفيش حضور، فالعمالة صفر والربح مبالغ فيه.</p>';
  else if (LA > 0) h += '<p class="hint">تكلفة ساعات المراحل المسجّلة ' + esc(money(LA)) + ' مقابل أجور الحضور ' + esc(money(TL)) + ' (الفرق = ساعات حضور من غير تسجيل على مراحل).</p>';
  h += '<div class="grid"><section class="box"><h2>تكلفة وربح كل موديل</h2>' + table(MP.sort((x, y) => y.fin - x.fin), [['الموديل', p => p.n], ['منتهي', p => fmt(p.fin), 1], ['مرفوض', p => fmt(p.rej), 1],
    ['مراحل مباشرة', p => money(p.dir), 1], ['بنك متسجل', p => money(p.sup), 1], ['نصيبه من البنك والوقت الغير متسجل', p => money(p.alloc), 1], ['التكلفة الكاملة', p => money(p.full), 1],
    ['تكلفة القطعة', p => p.unit === null ? '' : money(p.unit), 1], ['الإيراد', p => p.pr ? money(p.rev) : 'مفيش سعر', 1], ['الربح', p => p.pr ? money(p.profit) : '', 1]], {empty: 'مفيش إنتاج على موديلات في الفترة.'}) +
    '<p class="hint">نصيب البنك = أجور الحضور اللي مش متسجلة على مراحل موديل (' + esc(money(pool)) + ')، متوزّعة على الموديلات حسب ساعات المكن المباشرة لكل موديل' + (H > 0 ? '' : ' (ولأن مفيش ساعات مباشرة متسجلة اتوزّعت بعدد القطع المنتهية)') + '. الربح هنا قبل مصروفات المصنع.</p></section>';
  const WL = Object.values(W);
  if (WL.length) h += '<section class="box"><h2>تقييم العمال</h2>' + table(WL.sort((x, y) => (y.h ? y.pc / y.h : 0) - (x.h ? x.pc / x.h : 0)), [['العامل', w => w.n], ['ساعات إنتاج', w => fmt(w.h), 1], ['قطع', w => fmt(w.pc), 1],
    ['قطعة/ساعة', w => w.h > 0 ? fmt(w.pc / w.h, 1) : '', 1], ['مرفوض %', w => w.pc + w.rj > 0 ? fmt(w.rj / (w.pc + w.rj) * 100, 1) : '', 1], ['ساعات بنك ومساعدة', w => w.sh ? fmt(w.sh) : '', 1]]) +
    '<p class="hint">عامل البنك بيتقيّم بساعاته على الأوامر، مش بعدد القطع.</p></section>';
  if (dl.length) h += '<section class="box"><h2>التسليمات حسب الموديل</h2>' + table(Object.values(DM).sort((x, y) => y.q - x.q), [['الموديل', m => m.n], ['الكمية', m => fmt(m.q), 1], ['القيمة', m => money(m.v), 1]]) +
    '<h3 style="margin-top:14px">حسب العميل</h3>' + table(Object.values(DC).sort((x, y) => y.q - x.q), [['العميل', c => c.n], ['الكمية', c => fmt(c.q), 1], ['القيمة', c => money(c.v), 1]]) + '</section>';
  if (Object.keys(C).length) h += '<section class="box"><h2>المصروفات حسب البند</h2>' + table(Object.keys(C).sort((x, y) => C[y] - C[x]), [['البند', c => c], ['المبلغ', c => money(C[c]), 1]]) + '</section>';
  h += '<section class="box"><h2>حسب اليوم</h2>' + table(Object.keys(D).sort(), [['اليوم', d => d, 0, 1], ['منتهي', d => fmt(D[d].fin), 1], ['قيمة المراحل', d => money(D[d].sv), 1], ['أجور الحضور', d => money(D[d].lab), 1], ['الفرق', d => money(D[d].sv - D[d].lab), 1], ['مصروفات', d => money(D[d].exp), 1], ['مسلّم', d => fmt(D[d].dl), 1], ['محصّل', d => money(D[d].pay), 1]]) + '</section></div>';
  h += '<p class="hint">المنتج المنتهي = القطع المتسجلة على آخر مرحلة في خط الموديل (أعلى رقم ترتيب). الإيراد التقديري = القطع المنتهية × سعر التصنيع الحالي. الإيراد الفعلي = القطع المسلّمة × سعر التصنيع وقت التسليم. صافي الربح = الإيراد - أجور الحضور - مصروفات المصنع. المدفوع للعمال جزء من الأجور فمش بيتحسب مرتين، والمصروفات على حساب عملاء مش بتتحسب على المصنع.</p>';
  $('rpBody').innerHTML = h;
}


// shrink any figure that does not fit its box (long amounts like 1,061,608 ج) so it shows whole on one line
function fitNums(root) {
  (root || document).querySelectorAll('.kpi b').forEach(b => {
    b.style.fontSize = '';
    let size = parseFloat(getComputedStyle(b).fontSize), guard = 0;
    while (b.scrollWidth > b.clientWidth + 1 && size > 13 && guard++ < 30) { size -= 1; b.style.fontSize = size + 'px'; }
  });
}
let fitT;
new MutationObserver(() => { clearTimeout(fitT); fitT = setTimeout(() => fitNums(), 30); }).observe(document.body, {childList: true, subtree: true});
window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => fitNums(), 100); });

// ---------- routing + auth ----------
const VIEWS = {home: vHome, attendance: vAttendance, production: vProduction, orders: vOrders, money: vMoney, data: vData};
function route() {
  const v = (location.hash || '#home').slice(1);
  S.view = VIEWS[v] && (!S.role || TAB_OK[v]()) ? v : 'home'; S.edit = null;
  document.querySelectorAll('#tabs a').forEach(a => { if (a.dataset.v === S.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (!S.role) return;
  VIEWS[S.view]().catch(bad);
}
window.addEventListener('hashchange', route);

async function enter(user) {
  S.user = user; $('who').textContent = user.email;
  let error = null;
  try { await CarryPerms.load(sb, user.id); } catch (e) { error = e; }
  S.role = CarryPerms.role();
  $('roleChip').textContent = S.role ? ROLES[S.role] : 'بدون دور';
  $('boot').classList.add('hide'); $('login').classList.add('hide'); $('app').classList.remove('hide');
  if (error) { $('view').textContent = errMsg(error); return; }
  if (S.role && !CarryPerms.hasAny()) { S.role = null; $('tabs').classList.add('hide'); $('view').innerHTML = '<h1>لوحة المصنع</h1><div class="box" style="margin-top:16px;border-color:var(--y)">مفيش صلاحيات لسه، كلم صاحب المصنع يحدّدلك تشوف إيه.</div>'; return; }
  if (!S.role) { $('tabs').classList.add('hide'); $('view').innerHTML = '<h1>لوحة المصنع</h1><div class="box" style="margin-top:16px;border-color:var(--y)">حسابك اتعمل بس لسه مالوش دور. اطلب من صاحب المصنع يدّيك دور عشان تشوف البيانات.</div>'; return; }
  $('tabs').classList.remove('hide');
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('hide', !TAB_OK[a.dataset.v]()));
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
