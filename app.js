/* YAF الإدارة — app.js */
(() => {
'use strict';
const CFG = window.YAF_CONFIG || {};
const DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_KEY;
// جاي من لينك "Reset password" اللي في الإيميل؟ (لازم نقراها قبل ما Supabase يمسح اللينك)
const HASH = new URLSearchParams(location.hash.replace(/^#/, ''));
const RECOVERY = HASH.get('type') === 'recovery';
const LINK_ERROR = HASH.get('error_code') || HASH.get('error') || null;

// الفلتر اللي جاي من لينك (?tab=stock&f=need) — عشان الريفريش يفضل على نفس الفلتر
const QS = new URLSearchParams(location.search);
const VIEWS = ['home', 'sell', 'stock', 'orders', 'expenses', 'report', 'settings'];
const FILTERS = ['all', 'low', 'out', 'main', 'limited', 'nosale', 'hidden', 'need', 'uncounted', 'web', 'who'];
const INIT_VIEW = VIEWS.includes(QS.get('tab')) ? QS.get('tab') : (FILTERS.includes(QS.get('f')) ? 'stock' : 'home');
const INIT_FILTER = FILTERS.includes(QS.get('f')) ? QS.get('f') : 'all';

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(+n || 0).toLocaleString('en-US');
const money = (n) => fmt(n) + ' ج';
const g1 = (n) => (Math.round((+n || 0) * 10) / 10).toLocaleString('en-US');
const dfmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' });
const mfmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
const mKey = (d) => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };
const mDate = (k) => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1);
const OUT = (s) => s === 'sent' || s === 'delivered';
// متحجز من المخزون بس لسه ماخرجش للشحن: مش بيعة لحد ما يتشحن
const WAIT = (o) => o.status === 'sent' && !!o.to_ship;
const STATUS = { sent: 'اتبعت', delivered: 'استلم', refused: 'رفض', cancelled: 'اتلغى' };
const SOURCE = { shopify: 'الموقع', whatsapp: 'واتساب', instagram: 'إنستجرام', facebook: 'فيسبوك', hand: 'إيد بإيد', cost_out: 'خرج بسعر التكلفة', quick: 'بيع سريع', other: 'تاني' };

// ---------- state ----------
const S = {
  user: null, view: INIT_VIEW, products: [], orders: [], months: {}, settings: {}, log: [],
  q: '', filter: INIT_FILTER, open: null, ofilter: 'all', omonth: 'all', rmonth: mKey(new Date()),
  sync: 'idle', syncMsg: '',
};
const set = (k, d) => (S.settings[k] ?? d);

// ---------- cost (same formula as the sheet) ----------
const priceOf = (p, k) => (k === 'tester' ? p.tester_price : k === 'tola' ? p.tola_price : p.bottle_price) || 0;
const KIND_AR = { bottle: 'زجاجة', tester: 'تستر', tola: 'تولة' };
function cost(p, kind) {
  if (kind === 'tola') return (p.oil_price ?? 0) * set('tola_g', 6) + set('tola_parts', 25); // تولة مسك 6 مل: مسك خالص + القزازة
  if (kind !== 'tester' && p.cost_manual != null && p.cost_manual !== '') return +p.cost_manual; // مكتوبة بإيد في الشيت
  const ml = set('bottle_ml', 50), g = p.oil_g ?? 15;
  const liquid = (p.oil_price ?? 0) * g + Math.ceil((ml - g) * set('alcohol_l', 222) / 1000);
  return kind === 'tester' ? liquid * set('tester_ml', 10) / ml + set('tester_parts', 23) : liquid + set('parts', 138);
}

// =====================================================================
// Backend: Supabase or demo
// =====================================================================
const API = DEMO ? demoApi() : supaApi();

function supaApi() {
  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    async session() { const { data } = await sb.auth.getSession(); return data.session?.user || null; },
    async login(email, password) { return ok(await sb.auth.signInWithPassword({ email, password })).user; },
    async logout() { await sb.auth.signOut(); },
    async logNote(what, note) { ok(await sb.from('stock_log').insert({ what, note })); },
    async setPassword(password) { ok(await sb.auth.updateUser({ password })); },
    async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
    async recipes() { return ok(await sb.from('recipes').select('*')); },
    async saveSheet(file, meta) {
      const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80);
      const path = `pricing/${Date.now()}_${safe}`;
      const up = await sb.storage.from('sheets').upload(path, file, { contentType: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      if (up.error) throw new Error(up.error.message);
      ok(await sb.from('sheet_files').insert({ name: file.name, path, size: file.size, modified_at: meta.modified, changes: meta.changes }));
      ok(await sb.from('stock_log').insert({ what: 'sheet', note: `رفع نسخة جديدة من شيت التسعير: ${file.name}${meta.changes ? ' · ' + meta.changes : ''}` }));
    },
    async sheetUrl(f) {
      const { data, error } = await sb.storage.from('sheets').createSignedUrl(f.path, 120, { download: f.name });
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
    async load() {
      const since = new Date(); since.setMonth(since.getMonth() - 13); since.setDate(1);
      const [p, st, mo, o, lg, mb, pu, sh, hd, cn, fx, rq] = await Promise.all([
        sb.from('products').select('*').order('title'),
        sb.from('settings').select('*'),
        sb.from('months').select('*'),
        sb.from('orders').select('*, order_items(*)').gte('created_at', since.toISOString()).order('created_at', { ascending: false }),
        sb.from('stock_log').select('*').order('at', { ascending: false }).limit(300),
        sb.from('members').select('*'),
        sb.from('purchases').select('*').gte('at', since.toISOString()).order('at', { ascending: false }),
        sb.from('sheet_files').select('*').order('at', { ascending: false }).limit(15),
        sb.from('holdings').select('*').gt('qty', 0),
        sb.from('stock_log').select('product_id').in('what', ['have', 'count']).limit(4000),
        sb.from('fixed_costs').select('*').order('sort').order('id'),
        sb.from('scent_requests').select('*').is('done_at', null).order('created_at', { ascending: false }).limit(200),
      ]);
      return { products: ok(p), settings: ok(st), months: ok(mo), orders: ok(o), log: ok(lg), members: ok(mb), purchases: ok(pu), sheets: ok(sh), holdings: hd.error ? [] : hd.data,
        counted: cn.error ? [] : [...new Set((cn.data || []).map((r) => r.product_id))], fixed: fx.error ? null : fx.data, reqs: rq.error ? [] : rq.data };
    },
    async saveFixed(row) {
      if (row.id) return ok(await sb.from('fixed_costs').update({ name: row.name, amount: row.amount, updated_at: new Date().toISOString() }).eq('id', row.id).select().single());
      return ok(await sb.from('fixed_costs').insert({ name: row.name, amount: row.amount, sort: row.sort || 99 }).select().single());
    },
    async delFixed(id) { ok(await sb.from('fixed_costs').delete().eq('id', id)); },
    rpc: async (fn, args) => ok(await sb.rpc(fn, args)),
    async update(table, id, fields) { return ok(await sb.from(table).update(fields).eq('id', id).select().single()); },
    async addProducts(rows) { return ok(await sb.from('products').insert(rows).select()); },
    async saveSetting(key, value) { ok(await sb.from('settings').update({ value }).eq('key', key)); },
    async saveMonth(row) { ok(await sb.from('months').upsert(row)); },
    async shop(action, ids) {
      const { data, error } = await sb.functions.invoke('shopify-api', { body: { action, ids } });
      if (error) {
        let msg = error.message;
        try { const j = await error.context.json(); msg = j.error || msg; } catch (_) {}
        throw new Error(msg);
      }
      if (data?.error) throw new Error(data.error);
      return data;
    },
    async site(body) { // عطور واجهة الموقع (متخزنة على Shopify)
      const { data, error } = await sb.functions.invoke('site-home', { body });
      if (error) { let msg = error.message; try { msg = (await error.context.json()).error || msg; } catch (_) {} throw new Error(msg); }
      return data;
    },
    async reqDone(ids) { ok(await sb.from('scent_requests').update({ done_at: new Date().toISOString() }).in('id', ids)); },
    subscribe(cb) {
      sb.channel('yaf')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, cb)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stock_log' }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'purchases' }, cb)
        .subscribe();
    },
  };
}

function demoApi() {
  const names = [
    ['Vanilla Addiction', 'Vanilla Powder', 4.9, 15, 'أساسي', true, 649, 180],
    ['Sicrocco', 'Bahar', 16, 11, 'أساسي', true, 699, 195],
    ['Burberry Body', 'Burberry Body', 6, 11, 'أساسي', true, 649, 180],
    ['Dominance', 'Decision', 15, 10, 'أساسي', false, 699, 195],
    ['Tornado', 'Bois Imperial', 28, 12.5, 'أساسي', false, 799, 225],
    ['Royal Valley', 'Imperial Valley', 3.5, 12.5, 'أساسي', false, 649, 180],
    ['White Whisper', 'Valaya', 7.5, 15, 'أساسي', false, 649, 180],
    ['Desert Tonka', 'Arabians Tonka', 16.5, 10, 'أساسي', false, 699, 195],
    ['Rose Queen', 'Delina', 11, 12.5, 'ليميتد ستوك', false, 699, 195],
    ['Gilded Oud', 'Nostos', 30, 10, 'ليميتد ستوك', false, 799, 225],
    ['Maverick', 'Blue Talisman', 30, 10, 'ليميتد ستوك', false, 799, 225],
    ['Bare Elegance', 'Rose Amira', 25, 15, 'ليميتد ستوك', false, 799, 225],
  ];
  const haves = [9, 2, 5, 1, 0, 6, 4, 3, 2, 7, 3, 4];
  const oils = [240, 60, 120, 85, 50, 300, 30, 0, 40, 100, 60, 80];
  const D = {
    products: names.map((n, i) => ({
      id: String(1000 + i), handle: n[0].toLowerCase().replace(/ /g, '-'), title: n[0], original: n[1],
      oil_price: n[2], oil_g: n[3], plan_status: n[4], best_seller: n[5], bottle_price: n[6], tester_price: n[7],
      have: haves[i], oil_stock_g: oils[i], shop_status: 'ACTIVE', tracked: false, hidden: false,
      bottle_item: 'demo', bottle_variant: String(5000 + i), tester_variant: String(6000 + i),
    })),
    settings: [
      ['low_alert', 2, 'تنبيه لما يفضل كام زجاجة'], ['cover_days', 14, 'المخزون يكفي كام يوم ("نعمل إيه الأسبوع ده")'],
      ['free_ship_from', 1298, 'الشحن مجاني من'],
      ['order_pack', 2, 'تغليف الشحن لكل أوردر'], ['fixed_default', 7948, 'المصاريف الثابتة الافتراضية للشهر'],
      ['hand_two_pct', 5, 'خصم الزجاجتين إيد بإيد (%)'], ['alcohol_l', 222, 'سعر لتر الكحول'], ['bottle_ml', 50, 'حجم الزجاجة (مل)'],
      ['parts', 138, 'مكونات الزجاجة'], ['tester_ml', 10, 'حجم التستر (مل)'],
      ['tester_parts', 23, 'مكونات التستر — تقدير'], ['tola_g', 6, 'جرامات المسك في التولة'], ['tola_parts', 25, 'قزازة التولة (مع البخاخ)'], ['oil_on_plus', 1, 'زرار + على "عندنا" يخصم زيت (1 = أيوه، 0 = لأ)'],
      ['rp_refuse', 20, 'ربح العطور: نسبة الرفض %'], ['rp_ad', 150, 'ربح العطور: إعلان الأوردر'], ['rp_infl', 10, 'ربح العطور: زيادة الخامات %'], ['rp_orders', 75, 'ربح العطور: أوردرات الشهر'], ['rp_saved', 0, 'ربح العطور: الأرقام اتأكدت'],
    ].map(([key, value, label]) => ({ key, value, label })),
    months: [], orders: [], log: [], seq: 1, purchases: [], pseq: 1, sheets: [], fseq: 6,
    fixed: [['قسط القرض', 2610], ['اشتراك Claude', 1200], ['المصور', 2000], ['الدومين (1000 في السنة)', 83], ['Shopify', 63]].map(([name, amount], i) => ({ id: i + 1, name, amount, sort: i + 1 })),
    members: [{ email: 'owner@demo', name: 'إنت' }, { email: 'omar@demo', name: 'عمر' }, { email: 'yousef@demo', name: 'يوسف' }],
  };
  let ME = 'owner@demo';
  const P = (id) => D.products.find((p) => p.id === id);
  const sv = (k) => D.settings.find((s) => s.key === k).value;
  const log = (product_id, what, delta, note, at) => D.log.unshift({ at: at || new Date().toISOString(), by_email: ME, product_id, what, delta, note });
  const SRC = { shopify: 'الموقع', whatsapp: 'واتساب', instagram: 'إنستجرام', facebook: 'فيسبوك', hand: 'إيد بإيد', cost_out: 'خرج بسعر التكلفة', quick: 'بيع سريع', other: 'تاني' };
  const label = (o) => `${o.number || '#' + o.id} (${SRC[o.source] || 'تاني'}${o.customer ? ' · ' + o.customer : ''}): ${o.order_items.map((i) => i.title + (i.kind === 'tester' ? ' تستر' : i.kind === 'tola' ? ' تولة' : '') + ' ×' + i.qty).join('، ')} · ${Math.round(o.total)} ج`;
  const apply = (o, sign) => {
    const ids = [];
    for (const it of o.order_items) {
      const p = P(it.product_id); if (!p) continue;
      if (it.kind === 'bottle') { if (it.made && sign > 0) { log(p.id, 'have', it.made, 'اتسجلت وقت البيع'); p.have += it.made; it.made = 0; } p.have = Math.max(0, p.have - sign * it.qty); ids.push(p.id); }
      else p.oil_stock_g = Math.max(0, p.oil_stock_g - sign * it.qty * (p.oil_g ?? 15) * sv('tester_ml') / sv('bottle_ml'));
    }
    return ids;
  };
  const mk = (p) => {
    const o = {
      id: D.seq++, source: p.source || 'other', number: p.number || null, customer: p.customer || null, phone: p.phone || null,
      city: p.city || null, status: p.status || 'sent', discount: +p.discount || 0, extra_discount: +p.extra_discount || 0, shipping_paid: +p.shipping_paid || 0, shipping_cost: p.shipping_cost ?? null,
      collected: p.collected !== false, note: p.note || null, created_at: p.created_at || new Date().toISOString(), created_by: p.source === 'shopify' ? 'shopify' : ME,
      order_items: (p.items || []).map((it) => {
        const pr = P(it.product_id);
        return { holder: it.holder || null, made: it.made || 0, product_id: it.product_id, title: it.title || pr?.title, kind: it.kind || 'bottle', qty: +it.qty || 1,
          unit_price: it.unit_price ?? priceOf(pr, it.kind), unit_cost: pr ? cost(pr, it.kind) : 0 };
      }),
    };
    o.subtotal = o.order_items.reduce((a, i) => a + i.qty * i.unit_price, 0);
    o.total = o.subtotal - o.discount + o.shipping_paid;
    o.free_shipping = 'free_shipping' in p ? !!p.free_shipping : (o.shipping_paid === 0 && o.subtotal - o.discount >= sv('free_ship_from'));
    D.orders.unshift(o);
    const touched = OUT(o.status) ? apply(o, 1) : [];
    const keep = ME; if (o.source === 'shopify') ME = 'shopify';
    log(null, 'order_new', null, label(o) + ' · ' + STATUS[o.status], o.created_at); ME = keep;
    return { id: o.id, touched };
  };
  // أوردرات تجريبية آخر 3 أسابيع
  const city = ['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'طنطا'];
  for (let d = 20; d >= 0; d--) {
    if (d % 2) continue;
    const i = d % 7;
    const at = new Date(Date.now() - d * 86400000).toISOString();
    const st = d > 6 ? (d % 6 === 0 ? 'refused' : 'delivered') : 'sent';
    ME = d % 4 ? 'omar@demo' : 'yousef@demo';
    mk({ source: d % 3 ? 'shopify' : 'whatsapp', number: d % 3 ? '#10' + (40 - d) : null, customer: 'عميل ' + (21 - d),
      city: city[d % 5], status: st, created_at: at, items: [{ product_id: D.products[i].id, kind: 'bottle', qty: 1 }] });
    if (OUT(st)) D.products[i].have += 1; // عشان الأرقام اللي فوق تفضل زي ما هي
  }
  // شوية تعديلات تجريبية النهارده
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  ME = 'omar@demo'; log('1005', 'product', null, 'جرامات الزيت في الزجاجة 12.5 ← 15', ago(95));
  mk({ source: 'whatsapp', customer: 'منى', city: 'القاهرة', status: 'delivered', created_at: ago(80), items: [{ product_id: '1000', kind: 'bottle', qty: 2 }] });
  D.products[0].have += 2;
  ME = 'yousef@demo'; log('1003', 'oil', 500, 'بقى 585 جم', ago(50));
  mk({ source: 'hand', customer: 'كريم', status: 'delivered', created_at: ago(30), items: [{ product_id: '1003', kind: 'bottle', qty: 1 }, { product_id: '1001', kind: 'tester', qty: 1 }] });
  D.products[3].have += 1;
  ME = 'owner@demo';
  D.log.sort((a, b) => (a.at < b.at ? 1 : -1));
  D.months.push({ month: mKey(new Date()) + '-01', fixed: null, ads: 2000, other: 0 });
  const addPurchase = (p) => {
    const pr = p.kind === 'oil' ? P(p.product_id) : null;
    const u = p.unit_price ?? pr?.oil_price ?? 0, q = +p.qty || 1;
    const item = pr ? 'زيت ' + pr.title : (p.item || 'مصروف');
    let added = 0;
    if (pr && p.add_to_stock !== false) { pr.oil_stock_g += q; added = q; }
    if (pr && p.update_price && u !== pr.oil_price) { log(pr.id, 'product', null, `سعر جرام الزيت ${pr.oil_price} ← ${u}`); pr.oil_price = u; }
    const x = { id: D.pseq++, at: p.at || new Date().toISOString(), kind: p.kind, product_id: pr?.id || null, item, qty: q, unit: p.unit || (pr ? 'جم' : null),
      unit_price: u, total: Math.round(q * u * 100) / 100, added_g: added, note: p.note || null, by_email: ME };
    D.purchases.unshift(x); D.purchases.sort((a, b) => (a.at < b.at ? 1 : -1));
    const msg = (p.kind === 'other' && q === 1 ? item : `${g1(q)}${x.unit ? ' ' + x.unit : ''} ${item} × ${g1(u)}`) + ` = ${Math.round(x.total)} ج` + (added ? ' (اتضاف على رصيد الزيت)' : '') + (x.note ? ' · ' + x.note : '');
    log(pr?.id || null, 'purchase', x.total, msg, x.at);
    return x;
  };
  ME = 'yousef@demo'; addPurchase({ kind: 'oil', product_id: '1007', qty: 50, unit_price: 16.5, at: ago(200) });
  ME = 'omar@demo'; addPurchase({ kind: 'materials', item: 'قزاز (زجاجة 50 مل)', qty: 100, unit_price: 30, unit: 'قطعة', at: ago(400) });
  addPurchase({ kind: 'other', item: 'مواصلات للمورد', qty: 1, unit_price: 150, at: ago(380) });
  ME = 'owner@demo'; D.log.sort((a, b) => (a.at < b.at ? 1 : -1));
  const clone = (x) => (x === undefined ? null : JSON.parse(JSON.stringify(x)));
  const wait = (v) => new Promise((r) => setTimeout(() => r(clone(v)), 120));
  return {
    async session() { return { email: ME }; },
    async login() { return { email: ME }; },
    async logout() { location.reload(); },
    async logNote(what, note) { log(null, what, null, note); },
    async setPassword() { throw new Error('وضع تجربة'); },
    async resetPassword() { await new Promise((r) => setTimeout(r, 300)); },
    async recipes() { return []; },
    async saveSheet(file, meta) {
      const url = URL.createObjectURL(file);
      D.sheets.unshift({ id: D.sheets.length + 1, at: new Date().toISOString(), by_email: ME, name: file.name, path: url, size: file.size, modified_at: meta.modified, changes: meta.changes });
      log(null, 'sheet', null, `رفع نسخة جديدة من شيت التسعير: ${file.name}${meta.changes ? ' · ' + meta.changes : ''}`);
    },
    async sheetUrl(f) { return f.path; },
    load: () => wait({ holdings: D.products.map((p, i) => ({ product_id: p.id, holder: D.members[i % 3].email, qty: p.have })), counted: D.products.filter((p) => p.have > 0).map((p) => p.id), products: D.products, settings: D.settings, months: D.months, orders: D.orders, log: D.log, members: D.members, purchases: D.purchases, sheets: D.sheets.map((s) => ({ ...s })), fixed: D.fixed.map((f) => ({ ...f })) }),
    async rpc(fn, a) {
      let r;
      if (fn === 'adjust_have') {
        const p = P(a.p_id); const g = a.p_use_oil && a.p_delta > 0 ? (p.oil_g ?? 15) * a.p_delta : 0;
        p.have = Math.max(0, p.have + a.p_delta); p.oil_stock_g = Math.max(0, p.oil_stock_g - g);
        log(p.id, 'have', a.p_delta, g ? 'اتخصم ' + g + ' جم زيت' : null); r = p;
      } else if (fn === 'set_have') { const p = P(a.p_id); const v = Math.max(0, a.p_value); log(p.id, 'count', v - p.have, `كان ${p.have} وبقى ${v}`); p.have = v; r = p; }
      else if (fn === 'adjust_oil') { const p = P(a.p_id); p.oil_stock_g = Math.max(0, p.oil_stock_g + a.p_delta); log(p.id, 'oil', a.p_delta, 'بقى ' + g1(p.oil_stock_g) + ' جم'); r = p; }
      else if (fn === 'set_collected') { const o = D.orders.find((x) => x.id === a.p_order); o.collected = a.p_yes; log(null, 'money', null, label(o)); }
      else if (fn === 'set_to_ship') { const o = D.orders.find((x) => x.id === a.p_order); o.to_ship = a.p_wait; }
      else if (fn === 'set_oil_count') { const p = P(a.p_id); log(p.id, 'oil', a.p_value - (+p.oil_stock_g || 0), 'وزنة'); p.oil_stock_g = a.p_value; p.oil_counted_at = new Date().toISOString(); r = p; }
      else if (fn === 'adjust_have_by') { const p = P(a.p_id), g = a.p_use_oil && a.p_delta > 0 ? (p.oil_g ?? 15) * a.p_delta : 0; p.have = Math.max(0, p.have + a.p_delta); p.oil_stock_g = p.oil_counted_at ? p.oil_stock_g - g : Math.max(0, p.oil_stock_g - g); log(p.id, 'have', a.p_delta, null); r = p; }
      else if (fn === 'transfer_bottles') { r = a.p_items.map((i) => { const H = (D.hold ||= {}), h = (H[i.id] ||= {}), mkn = Math.max(0, i.n - (h[a.p_from] || 0)); P(i.id).have += mkn; h[a.p_from] = (h[a.p_from] || 0) + mkn - i.n; h[a.p_to] = (h[a.p_to] || 0) + i.n; return { id: i.id, n: i.n, made: mkn, g: 0 }; }); log(null, 'move', r.reduce((x, i) => x + i.n, 0), 'نقل'); }
      else if (fn === 'create_order') r = mk(a.p);
      else if (fn === 'add_purchase') r = addPurchase(a.p);
      else if (fn === 'import_sheet') {
        for (const x of a.p.products || []) { const pr = P(x.id); if (pr) for (const k of ['oil_price', 'oil_g', 'plan_status', 'best_seller', 'original']) if (x[k] != null) pr[k] = x[k]; if (pr && 'cost_manual' in x) pr.cost_manual = x.cost_manual; }
        for (const [k, v] of Object.entries(a.p.settings || {})) { const s = D.settings.find((y) => y.key === k); if (s) s.value = v; }
        log(null, 'import', null, `رفع ${a.p.file}: ${(a.p.products || []).length} عطر اتحدّث، ${Object.keys(a.p.settings || {}).length} إعداد`);
        r = { products: (a.p.products || []).length, settings: Object.keys(a.p.settings || {}).length, recipes: (a.p.recipes || []).length };
      }
      else if (fn === 'delete_purchase') {
        const i = D.purchases.findIndex((x) => x.id === a.p_id); const x = D.purchases[i];
        if (x.added_g > 0) { const pr = P(x.product_id); pr.oil_stock_g = Math.max(0, pr.oil_stock_g - x.added_g); }
        log(x.product_id, 'purchase_del', -x.total, `${x.item} · ${Math.round(x.total)} ج${x.added_g > 0 ? ` (اتشال ${g1(x.added_g)} جم من رصيد الزيت)` : ''}`);
        D.purchases.splice(i, 1);
      }
      else if (fn === 'set_order_status') {
        const o = D.orders.find((x) => x.id === a.p_order); let ids = [];
        if (OUT(o.status) && !OUT(a.p_status)) ids = apply(o, -1);
        if (!OUT(o.status) && OUT(a.p_status)) ids = apply(o, 1);
        log(null, 'status', null, `${label(o)} · ${STATUS[o.status]} ← ${STATUS[a.p_status]}${OUT(o.status) && !OUT(a.p_status) ? ' (الزجاجات رجعت للمخزون)' : ''}`);
        o.status = a.p_status; if (o.status !== 'sent') o.to_ship = false; r = { touched: ids };
      } else if (fn === 'update_order') {
        const i = D.orders.findIndex((x) => x.id === a.p_order); const o = D.orders[i]; const before = label(o);
        const ids = OUT(o.status) ? apply(o, -1) : [];
        D.orders.splice(i, 1); const keepSeq = D.seq; D.seq = o.id;
        const q = { ...a.p, created_at: o.created_at, number: o.number };
        const st0 = q.status; q.status = 'refused'; mk(q); D.seq = keepSeq; // من غير ما يخصم
        const n = D.orders.find((x) => x.id === o.id); D.log.shift(); n.status = st0; n.shipping_cost = a.p.shipping_cost;
        D.orders.sort((x, y) => new Date(y.created_at) - new Date(x.created_at));
        const ids2 = OUT(n.status) ? apply(n, 1) : [];
        log(null, 'order_edit', null, before + ' ← ' + label(n)); r = { touched: [...new Set([...ids, ...ids2])] };
      } else if (fn === 'delete_order') {
        const i = D.orders.findIndex((x) => x.id === a.p_order); const o = D.orders[i];
        log(null, 'order_del', null, label(o));
        const ids = OUT(o.status) ? apply(o, -1) : []; D.orders.splice(i, 1); r = { touched: ids };
      }
      return wait(r);
    },
    async addProducts(rows) { rows.forEach((r) => { if (!P(r.id)) D.products.push({ ...r }); }); return wait(rows); },
    async update(t, id, f) {
      const p = P(id), parts = [];
      if ('oil_g' in f && f.oil_g !== p.oil_g) parts.push(`جرامات الزيت في الزجاجة ${p.oil_g ?? '—'} ← ${f.oil_g ?? '—'}`);
      if ('oil_price' in f && f.oil_price !== p.oil_price) parts.push(`سعر جرام الزيت ${p.oil_price ?? '—'} ← ${f.oil_price ?? '—'}`);
      if ('hidden' in f && f.hidden !== p.hidden) parts.push(f.hidden ? 'اتخفى من القايمة' : 'رجع ظاهر في القايمة');
      if (parts.length) log(id, 'product', null, parts.join(' · '));
      Object.assign(p, f); return wait(p);
    },
    async saveFixed(row) {
      let f = row.id && D.fixed.find((x) => x.id === row.id);
      if (f) { if (+f.amount !== +row.amount || f.name !== row.name) log(null, 'setting', null, `مصروف ثابت: ${f.name} ${f.amount} ← ${row.name} ${row.amount}`); Object.assign(f, { name: row.name, amount: row.amount }); }
      else { f = { id: D.fseq++, name: row.name, amount: row.amount, sort: 99 }; D.fixed.push(f); log(null, 'setting', null, `مصروف ثابت جديد: ${f.name} ${f.amount}`); }
      return wait({ ...f });
    },
    async delFixed(id) { const i = D.fixed.findIndex((x) => x.id === id); if (i >= 0) { log(null, 'setting', null, `اتشال مصروف ثابت: ${D.fixed[i].name}`); D.fixed.splice(i, 1); } },
    async saveSetting(k, v) { const s = D.settings.find((x) => x.key === k); if (s.value !== v) log(null, 'setting', null, `${s.label}: ${s.value} ← ${v}`); s.value = v; },
    async saveMonth(row) {
      const i = D.months.findIndex((m) => m.month === row.month); const old = D.months[i] || {};
      const parts = [];
      if (row.fixed !== old.fixed) parts.push('المصاريف الثابتة ' + (row.fixed ?? 'الافتراضي'));
      if (row.ads !== old.ads) parts.push('الإعلانات ' + row.ads);
      if (row.other !== old.other) parts.push('مصاريف تانية ' + row.other);
      if (parts.length) log(null, 'month', null, `شهر ${row.month.slice(0, 7)}: ${parts.join(' · ')}`);
      if (i >= 0) Object.assign(D.months[i], row); else D.months.push(row);
    },
    async shop(action) {
      await new Promise((r) => setTimeout(r, 400));
      if (action === 'push') return { pushed: 1, errors: [] };
      throw new Error('وضع تجربة: Shopify مش متوصل');
    },
    subscribe() {},
  };
}

// =====================================================================
// Data
// =====================================================================
async function reload() {
  const d = await API.load();
  S.products = d.products;
  S.settings = Object.fromEntries(d.settings.map((s) => [s.key, +s.value]));
  S.settingsRows = d.settings;
  S.months = Object.fromEntries(d.months.map((m) => [m.month.slice(0, 7), m]));
  S.orders = d.orders.map((o) => ({ ...o, items: o.order_items || [] }));
  S.log = d.log || [];
  S.purchases = d.purchases || [];
  S.sheets = d.sheets || [];
  S.reqs = d.reqs || [];
  S.fixed = d.fixed; // null = الجدول مش موجود، نرجع للرقم الواحد
  S.members = Object.fromEntries((d.members || []).map((m) => [m.email.toLowerCase(), m.name]));
  S.counted = new Set(d.counted || []);
  S.hold = {};
  for (const h of d.holdings || []) (S.hold[h.product_id] ||= {})[h.holder] = h.qty;
  render();
  if (!$('#modal').hidden && $('#logList')) $('#logList').innerHTML = logList(S.logWho);
}

// =====================================================================
// سجل "آخر التعديلات"
// =====================================================================
const who = (email) => {
  if (!email || email === 'shopify') return 'Shopify';
  return S.members?.[email.toLowerCase()] || email.split('@')[0];
};
const signed = (n) => (n > 0 ? '+' : '−') + g1(Math.abs(n));
// الأسامي الإنجليزي جوه <bdi> عشان ترتيب الجملة العربي مايتلخبطش
const bidi = (s) => s.replace(/[A-Za-z#][A-Za-z0-9#'’.&*\- ]*[A-Za-z0-9](?: (?:تستر )?×\d+)?/g, '<bdi>$&</bdi>');
function describe(l) {
  const n = who(l.by_email), t = esc(prod(l.product_id)?.title || ''), note = bidi(esc(l.note || ''));
  switch (l.what) {
    case 'have': return l.delta > 0 ? `<b>${n}</b> عبّى ${l.delta} زجاجة <b>${t}</b>${l.note ? ' · ' + note : ''}` : `<b>${n}</b> نقّص "عندنا" من <b>${t}</b> ${signed(l.delta)}${l.note ? ' · ' + note : ''}`;
    case 'count': return `<b>${n}</b> عمل جرد <b>${t}</b>: ${note}`;
    case 'move': return t ? `<b>${n}</b> <b>${t}</b>: ${note}` : `<b>${n}</b>: ${note}`;
    case 'holder': return `<b>${n}</b> <b>${t}</b>: ${note}`;
    case 'oil': return `<b>${n}</b> عدّل زيت <b>${t}</b> ${signed(l.delta)} جم · ${note}`;
    case 'order_new': {
      if (!l.by_email || l.by_email === 'shopify') return `أوردر جديد من <b>الموقع</b>: ${note}`;
      return `<b>${n}</b> باع: ${note}`;
    }
    case 'status': return `<b>${n}</b> غيّر حالة أوردر ${note}`;
    case 'order_edit': return `<b>${n}</b> عدّل أوردر ${note}`;
    case 'web': return `<b>${n}</b> <b>${t}</b>: ${note}`;
    case 'pack': return `<b>${n}</b> ${note}`;
    case 'order_del': return `<b>${n}</b> مسح أوردر ${note}`;
    case 'product': return `<b>${n}</b> عدّل <b>${t}</b>: ${note}`;
    case 'setting': return `<b>${n}</b> غيّر إعداد: ${note}`;
    case 'month': return `<b>${n}</b> عدّل مصاريف ${note}`;
    case 'purchase': return `<b>${n}</b> سجّل مصروف: ${note}`;
    case 'import': return `<b>${n}</b> ${note}`;
    case 'sheet': return `<b>${n}</b> ${note}`;
    case 'batch': return batchLine(n, l.note);
    case 'undo': return batchLine(n, l.note, 'تراجع عن');
    case 'purchase_del': return `<b>${n}</b> مسح مصروف: ${note}`;
    case 'sync': return `<b>${n}</b>: ${note}`;
    case 'error': return `<span class="neg">مشكلة في Shopify: ${note}</span>`;
    default: return `<b>${n}</b> ${t} ${l.delta != null ? signed(l.delta) : ''} ${note}`;
  }
}
const dayLabel = (d) => {
  const x = new Date(d), today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - new Date(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
  return diff === 0 ? 'النهارده' : diff === 1 ? 'امبارح' : new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'short' }).format(x);
};
const tfmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
function logList(person, limit = 300) {
  // الحفظ بيتكتب سطر واحد ملخص، فالسطور التفصيلية بتاعته مش بتتكرر تحته
  const all = S.log.filter((l) => !person || (person === 'Shopify' ? who(l.by_email) === 'Shopify' : who(l.by_email) === person));
  const rows = [];
  let cover = null;
  for (const l of all) {
    const t = new Date(l.at).getTime();
    if (l.what === 'batch' || l.what === 'undo') cover = { by: l.by_email, t };
    else if (cover && l.by_email === cover.by && cover.t - t <= 5 * 60000 && ['have', 'count', 'order_new', 'status'].includes(l.what)) continue;
    else if (cover && cover.t - t > 5 * 60000) cover = null;
    rows.push(l);
    if (rows.length >= limit) break;
  }
  if (!rows.length) return '<li class="muted">لسه مفيش تعديلات</li>';
  let day = '', html = '';
  for (const l of rows) {
    const d = dayLabel(l.at);
    if (d !== day) { day = d; html += `<li class="day">${d}</li>`; }
    html += `<li><span class="t">${tfmt.format(new Date(l.at))}</span><span>${describe(l)}</span></li>`;
  }
  return html;
}
function todaySummary() {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const by = {};
  for (const o of S.orders) {
    if (!OUT(o.status) || new Date(o.created_at) < t0) continue;
    const k = o.source === 'shopify' ? 'الموقع' : who(o.created_by);
    const x = (by[k] ||= { b: 0, t: 0, l: 0 });
    for (const it of o.items) x[it.kind === 'tester' ? 't' : it.kind === 'tola' ? 'l' : 'b'] += it.qty;
  }
  const parts = Object.entries(by).map(([k, x]) => `<b>${esc(k)}</b> باع ${x.b} زجاجة${x.t ? ` و${x.t} تستر` : ''}${x.l ? ` و${x.l} تولة` : ''}`);
  // مين ضاف كام زجاجة النهارده
  const add = {};
  for (const l of S.log) if (l.what === 'have' && +l.delta > 0 && new Date(l.at) >= t0) { const k = who(l.by_email); add[k] = (add[k] || 0) + +l.delta; }
  const adds = Object.entries(add).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<b><bdi>${esc(k)}</bdi></b> ضاف ${n} زجاجة`);
  const all = [...adds, ...parts];
  return all.length ? 'النهارده: ' + all.join(' · ') : 'لسه مفيش حاجة النهارده';
}
function openLog() {
  const people = [...new Set(S.log.map((l) => who(l.by_email)))];
  const chip = (p, t) => `<button class="chip ${(S.logWho || '') === p ? 'on' : ''}" data-a="logwho" data-v="${esc(p)}">${esc(t)}</button>`;
  openModal(`<div class="row"><h3 class="grow" style="margin:0">كل التعديلات</h3><button class="btn sm" data-a="close">قفل</button></div>
    <div class="chips" style="margin:10px 0">${chip('', 'الكل')}${people.map((p) => chip(p, p)).join('')}</div>
    <div class="log"><ul id="logList">${logList(S.logWho)}</ul></div>`);
}
let reloadT;
const softReload = () => { clearTimeout(reloadT); reloadT = setTimeout(() => reload().catch(() => {}), 700); };

// Shopify push queue
const pending = new Set(); let pushT;
function queuePush(ids) {
  // العطور اللي لسه مش على شوبيفاي مالهاش لازمة تتبعت
  (ids || []).forEach((i) => { const p = prod(i); if (byG(p) || (p && p.web_mode && p.web_mode !== 'auto')) return; /* المسك بيتحدّث من الجرامات لوحده */ if (p && (p.shop_status === 'LOCAL' || notForSale(p))) return; pending.add(i); });
  if (!pending.size) return;
  clearTimeout(pushT);
  pushT = setTimeout(async () => {
    const ids = [...pending]; pending.clear();
    setSync('busy');
    try {
      const r = await API.shop('push', ids);
      setSync(r.errors?.length ? 'err' : 'ok', r.errors?.join(' / '));
    } catch (e) { setSync('err', e.message); }
  }, 1200);
}
function setSync(s, msg = '') {
  S.sync = s; S.syncMsg = msg;
  const el = $('#syncDot');
  el.className = 'sync ' + s;
  el.title = s === 'ok' ? 'Shopify: اتحدّث' : s === 'busy' ? 'بيبعت لـ Shopify...' : s === 'err' ? 'Shopify: ' + msg : 'Shopify';
}

// =====================================================================
// Calculations
// =====================================================================
const prod = (id) => S.products.find((p) => p.id === id);
const isOff = (p) => p.hidden || p.shop_status === 'GONE' || /يختف/.test(p.plan_status || ''); // يختفي في الشيت = مخفي هنا كمان
const visible = () => S.products.filter((p) => !isOff(p)); // ظاهر في الإدارة ومحسوب في المخزون (بيشمل المسودات)
const isDraft = (p) => p.shop_status === 'DRAFT'; // مسودة على شوبيفاي
const isArchived = (p) => p.shop_status === 'ARCHIVED'; // مؤرشف على شوبيفاي
// مسودة أو مؤرشف: بضاعة موجودة وبتتحسب في المخزون، بس مش معروضة للبيع
const notForSale = (p) => isDraft(p) || isArchived(p);
// المسك رصيده بالجرام: التولة والبرفان 50 مل بيطلعوا من نفس الجرامات. والباكدج بيطلع من تولات المسكات اللي جواه
const isMusk = (p) => !!p && !!p.tola_variant;
const isPack = (p) => !!p && !!(p.pack_from && p.pack_from.length);
const byG = (p) => isMusk(p) || isPack(p);
// الزيت: بعد أول وزنة (oil_counted_at) الرصيد ينفع ينزل تحت الصفر = فيه فاتورة ناقصة
const oilCounted = (p) => !!p?.oil_counted_at && !byG(p);
const useOilFor = (p, d) => d > 0 && set('oil_on_plus', 1) === 1 && !byG(p) && (oilCounted(p) || (+p.oil_stock_g || 0) >= (p.oil_g ?? 15) * d);
const oilMissing = () => S.products.filter((p) => oilCounted(p) && +p.oil_stock_g < -0.5).sort((a, b) => a.oil_stock_g - b.oil_stock_g);
const oilList = () => S.products.filter((p) => !byG(p) && p.shop_status !== 'GONE' && !isArchived(p));
const muskTolas = (p) => Math.floor((+p.oil_stock_g || 0) / set('tola_g', 6));
const muskCan = (p, kind = 'bottle') => isPack(p)
  ? Math.floor(p.pack_from.reduce((a, id) => a + (prod(id) ? muskTolas(prod(id)) : 0), 0) / (p.pack_tolas || 3))
  : kind === 'tola' ? muskTolas(p) : Math.floor((+p.oil_stock_g || 0) / (p.oil_g || 15));
const sellable = () => visible().filter((p) => !notForSale(p));
// العطر ده متاح يتشري على الموقع؟ (null = متاح). o = الترتيب في الفلتر
// مع التتبع: عندنا صفر = Sold out على الموقع. من غير تتبع: بيتباع حتى لو صفر، فبننبّه إنه هيقفل أول ما التتبع يشتغل
const WEB = { auto: 'متاح', sold_out: 'نفدت الكمية', hidden: 'مشيول' };
function webRow(p) {
  if (!['ACTIVE', 'DRAFT'].includes(p.shop_status)) return '';
  const m = p.web_mode || 'auto';
  const hint = m === 'auto' ? 'لما الكمية تخلص بيفضل ظاهر ومكتوب عليه «نفدت الكمية»' : m === 'sold_out' ? 'ظاهر بس مايتشتريش، حتى لو عندك كمية' : 'مش باين للعملاء خالص';
  return `<div class="row" style="margin-top:8px"><span class="muted">على الموقع</span><div class="seg web" role="group" aria-label="على الموقع">${Object.entries(WEB).map(([k, t]) => `<button class="${m === k ? 'on' : ''}" aria-pressed="${m === k}" data-a="webmode" data-id="${p.id}" data-v="${k}">${t}</button>`).join('')}</div></div><div class="p-sub">${hint}</div>`;
}
function webOff(p) {
  if (p.shop_status === 'GONE') return { o: 3, t: 'اتشال من Shopify' };
  if (p.shop_status === 'LOCAL') return { o: 3, t: 'لسه مش على Shopify' };
  if (isDraft(p)) return { o: 2, t: 'مشيول من الموقع' };
  if (p.web_mode === 'sold_out') return { o: 0, t: 'مقفول منك: نفدت الكمية' };
  if (isArchived(p)) return { o: 2, t: 'مؤرشف على Shopify · مش ظاهر' };
  if (byG(p)) {
    if (muskCan(p) > 0) return null;
    if (isMusk(p) && muskCan(p, 'tola') > 0) return { o: 0, t: 'البرفان Sold out · التولة متاحة' };
    return { o: 0, t: 'Sold out على الموقع' };
  }
  if (p.tracked && !(p.have > 0)) return { o: 0, t: 'Sold out على الموقع' };
  if (!p.tracked && !(p.have > 0)) return { o: 1, t: 'عندنا صفر · هيبقى Sold out لما التتبع يشتغل', soon: true };
  return null;
}
const webPill = (p) => { const w = webOff(p); return w ? ` <span class="pill ${w.o === 0 ? 'bad' : 'warn'}">${w.t}</span>` : ''; };
// «خرج بسعر التكلفة»: بيخصم من المخزون، بس مش بيعة ومش ربح
const isCostOut = (o) => !!o && o.source === 'cost_out';
const SOLD = (o) => OUT(o.status) && !isCostOut(o);
const lowAlert = () => set('low_alert', 2);

function soldSince(days) {
  const t = Date.now() - days * 86400000, m = {};
  for (const o of S.orders) {
    if (!SOLD(o) || new Date(o.created_at).getTime() < t) continue;
    for (const it of o.items) if (it.kind === 'bottle' && it.product_id) m[it.product_id] = (m[it.product_id] || 0) + it.qty;
  }
  return m;
}
function monthSold(key) {
  const m = {};
  for (const o of S.orders) {
    if (!SOLD(o) || mKey(o.created_at) !== key) continue;
    for (const it of o.items) {
      if (!it.product_id) continue;
      const x = (m[it.product_id] ||= { bottle: 0, tester: 0, tola: 0 });
      x[it.kind] += it.qty;
    }
  }
  return m;
}
function weekPlan() {
  const sold = soldSince(14), days = set('cover_days', 14), out = [];
  for (const p of sellable()) {
    if (byG(p)) continue; // المسك بيتعمل وقت الطلب
    const s = sold[p.id] || 0;
    const target = Math.ceil((s / 14) * days);
    let make = Math.max(0, target - p.have);
    if (s > 0 && p.have <= lowAlert()) make = Math.max(make, lowAlert() + 1 - p.have);
    if (!make) continue;
    const need = make * (p.oil_g ?? 15);
    out.push({ p, sold: s, make, need, short: Math.max(0, need - (p.oil_stock_g || 0)) });
  }
  return out.sort((a, b) => b.make - a.make);
}
// قيمة البضاعة اللي على الرف (بنفس معادلة الشيت)
const shelfValue = () => visible().reduce((a, p) => a + p.have * cost(p, 'bottle'), 0);
const sumVals = (m) => Object.values(m).reduce((a, n) => a + n, 0);
// اتعبّى كام في آخر N يوم = تغييرات "عندنا" + اللي اتباع (لأن البيع بيخصم من عندنا)
function filledSince(days) {
  const t = Date.now() - days * 86400000;
  let n = 0;
  for (const l of S.log) if (l.what === 'have' && new Date(l.at).getTime() >= t) n += +l.delta || 0;
  return Math.max(0, n + sumVals(soldSince(days)));
}
// فرص: عطر مكسبه حلو وعندنا منه قليل
function chances(skip) {
  return sellable().filter((p) => !byG(p) && !skip.has(p.id) && p.have <= lowAlert() && +p.bottle_price > 0)
    .map((p) => { const c = cost(p, 'bottle'); return { p, profit: p.bottle_price - c, pct: Math.round((p.bottle_price - c) / p.bottle_price * 100) }; })
    .filter((x) => x.profit > 0).sort((a, b) => b.profit - a.profit).slice(0, 3);
}
// عطور عندنا منها كتير ومااتباعتش في 30 يوم (بس لو فيه بيع أصلًا)
function slowOnes() {
  if (!S.orders.some((o) => OUT(o.status))) return [];
  const s30 = soldSince(30);
  return sellable().filter((p) => p.have >= 5 && !s30[p.id]).sort((a, b) => b.have - a.have).slice(0, 3);
}
// الشحن اللي علينا فعلًا في أوردر = تكلفة الشحن ناقص اللي العميل دفعه للشحن (لو التكلفة لسه ماتسجلتش = صفر)
const netShip = (o) => (o.shipping_cost == null ? 0 : shipCost(o) - (+o.shipping_paid || 0));
// تغليف الأوردر (شنطة + تغليف) متسجل على كل أوردر وقت البيع، فتغيير الإعداد مايغيّرش القديم
const packCost = (o) => (o.pack_cost != null ? +o.pack_cost : set('order_pack', 2));
// حساب الأوردر الواحد: بيعة − تكلفة البضاعة − تغليف − الشحن اللي علينا
// اتلغى = مفيش حاجة · رفض = الزجاجات رجعت، بس الشحن اتدفع (العميل مادفعش حاجة)
function orderMoney(o) {
  const z = { sales: 0, goods: 0, pack: 0, ship: 0, cost: 0, profit: 0 };
  if (isCostOut(o)) return z;
  if (o.status === 'refused') { const s = shipCost(o); return { ...z, ship: s, cost: s, profit: -s }; }
  if (!OUT(o.status)) return z;
  const goods = o.items.reduce((a, i) => a + i.qty * (+i.unit_cost || 0), 0), pack = packCost(o), ship = netShip(o);
  const sales = (+o.subtotal || 0) - (+o.discount || 0), cost = goods + pack + ship;
  return { sales, goods, pack, ship, cost, profit: sales - cost };
}
// المصاريف الثابتة: مجموع البنود (المصور، القرض، ...). لو مفيش بنود نرجع للرقم القديم
const fixedItems = () => (S.fixed || []).filter((f) => +f.amount);
// قسط القرض: الفايدة بس مصروف، وباقي القسط بيرجّع أصل القرض (بيخرج من الكاش ومش بيتخصم من الربح)
const prin = (f) => Math.min(+f.amount || 0, +f.principal || 0);
const fixedCash = () => (S.fixed ? S.fixed.reduce((a, f) => a + (+f.amount || 0), 0) : set('fixed_default', 0));
const fixedPrin = () => (S.fixed || []).reduce((a, f) => a + prin(f), 0);
const fixedTotal = () => Math.round((fixedCash() - fixedPrin()) * 100) / 100;
const fixedLine = () => fixedItems().map((f) => `<bdi>${esc(f.name)}</bdi>${prin(f) ? ' (الفايدة بس)' : ''} ${fmt(f.amount - prin(f))}`).join(' + ');
// قبل ما بند ثابت يتغيّر: الشهور اللي فاتت (اللي فيها حركة) تتثبّت على المجموع القديم، فالتغيير يبدأ من الشهر ده
async function pinPastMonths() {
  const now = mKey(new Date()), old = fixedTotal(), oldPrin = fixedPrin();
  const ks = new Set([...S.orders.map((o) => mKey(o.created_at)), ...(S.purchases || []).map((x) => mKey(x.at)), ...Object.keys(S.months)]);
  for (const k of ks) {
    if (k >= now || S.months[k]?.fixed != null) continue;
    const cur = S.months[k] || {};
    const row = { month: k + '-01', fixed: old, principal: oldPrin, ads: +cur.ads || 0, other: +cur.other || 0 };
    await API.saveMonth(row); S.months[k] = { ...cur, ...row };
  }
}
function planCount() { const w = weekPlan(); return w.length + chances(new Set(w.map((x) => x.p.id))).length; }
function monthStats(key) {
  const os = S.orders.filter((o) => mKey(o.created_at) === key && !isCostOut(o)); // «خرج بسعر التكلفة» مش بيعة
  const out = os.filter((o) => OUT(o.status) && !WAIT(o));
  const r = { key, orders: out.length, pieces: 0, bottles: 0, testers: 0, tolas: 0, revenue: 0, discount: 0, cogs: 0, freeShip: 0, pending: 0, gifts: 0, pack: 0, wait: os.filter(WAIT) };
  for (const o of out) {
    r.discount += +o.discount || 0;
    r.freeShip += netShip(o); // تكلفة الشحن المسجلة على كل أوردر، ناقص اللي العميل دفعه للشحن
    r.cogs += packCost(o); r.pack += packCost(o);
    if (o.status === 'sent') r.pending++;
    for (const it of o.items) {
      r.pieces += it.qty; r[it.kind === 'tester' ? 'testers' : it.kind === 'tola' ? 'tolas' : 'bottles'] += it.qty; if (it.kind === 'tester' && +it.unit_price === 0) r.gifts += it.qty;
      r.revenue += it.qty * it.unit_price; r.cogs += it.qty * it.unit_cost;
    }
  }
  // الأوردرات اللي اترفضت: الشحن اتدفع والعميل مادفعش، فده خسارة على الشهر
  r.refusedShip = os.filter((o) => o.status === 'refused').reduce((a, o) => a + shipCost(o), 0);
  r.freeShip += r.refusedShip;
  r.sale = r.revenue - r.discount - r.cogs - r.freeShip;
  const mo = S.months[key] || {};
  r.fixed = mo.fixed ?? fixedTotal();
  r.principal = mo.principal != null ? +mo.principal : fixedPrin(); // أصل القرض: كاش بس
  r.fixedOwn = mo.fixed != null; // الشهر ده ليه رقم مكتوب بإيد
  r.ads = +mo.ads || 0; r.otherManual = +mo.other || 0;
  // المصروفات المسجلة في الشهر
  r.buyOil = 0; r.buyMat = 0; r.otherAuto = 0;
  for (const x of S.purchases || []) {
    if (mKey(x.at) !== key) continue;
    if (x.kind === 'oil') r.buyOil += +x.total; else if (x.kind === 'materials') r.buyMat += +x.total; else r.otherAuto += +x.total;
  }
  r.buy = r.buyOil + r.buyMat;
  r.other = r.otherManual + r.otherAuto;
  r.net = r.sale - r.fixed - r.ads - r.other;
  // الكاش: اللي دخل فعلًا (أوردرات استلمت) واللي خرج (كل المصروفات)
  r.cashIn = out.filter((o) => o.status === 'delivered' && !OWED(o)).reduce((a, o) => a + (+o.subtotal || 0) - (+o.discount || 0), 0);
  r.cashOut = r.buy + r.other + r.fixed + r.principal + r.ads + r.freeShip;
  const refused = os.filter((o) => o.status === 'refused').length;
  const decided = os.filter((o) => o.status === 'delivered' || o.status === 'refused').length;
  r.refused = refused; r.refuseRate = decided ? refused / decided : null;
  return r;
}

// =====================================================================
// Render
// =====================================================================
// نخلي اللينك يوصف الفلتر (الريفريش واللينك اللي يتبعت يفضل زي ما هو)
function syncUrl() {
  const u = new URLSearchParams(location.search);
  if (S.view === 'home') u.delete('tab'); else u.set('tab', S.view);
  if (S.view === 'stock' && (S.filter === 'need' || S.filter === 'uncounted' || S.filter === 'web' || S.filter === 'who')) u.set('f', S.filter); else u.delete('f');
  const qs = u.toString();
  try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch (_) {}
}

function render() {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.view));
  const v = $('#view');
  const rpi = document.activeElement?.dataset?.rpi;
  const fid = ['q', 'sq', 'rpq'].includes(document.activeElement?.id) ? document.activeElement.id : null;
  const keep = fid ? { s: $('#' + fid).selectionStart } : null;
  v.innerHTML = ({ home: vHome, sell: vSell, stock: vStock, orders: vOrders, expenses: vExpenses, report: vReport, settings: vSettings }[S.view])();
  renderPbar();
  if (rpi) $('#rp_' + rpi)?.focus();
  if (keep && $('#' + fid)) { $('#' + fid).focus(); $('#' + fid).setSelectionRange(keep.s, keep.s); }
  renderSellBar();
}

// الزجاجات عند مين
const myEmail = () => (S.user?.email || '').toLowerCase();
const people = () => Object.keys(S.members || {});
const holds = (id) => Object.entries(S.hold?.[id] || {}).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]);
const holdTxt = (id) => holds(id).map(([e, q]) => `<bdi>${esc(who(e))}</bdi> ${q}`).join(' · ');
const holderSelect = (name, sel) => `<select name="${name}" style="width:auto">${people().map((e) => `<option value="${e}" ${e === sel ? 'selected' : ''}>${esc(who(e))}</option>`).join('')}</select>`;
const badge = (p) => {
  if (p.have === 0) return '<span class="pill bad">خلص</span>';
  if (p.have <= lowAlert()) { const h = holds(p.id); return `<span class="pill warn">فاضل ${p.have}${h.length ? ' عند ' + h.map(([e, q]) => `<bdi>${esc(who(e))}</bdi>${h.length > 1 ? ' ' + q : ''}`).join(' و') : ''}</span>`; }
  return '';
};

// ---------- اللوحة ----------
// اللوحة بتقرا الأرقام وتقول المهم: كل جملة محسوبة من البيع والمخزون الحقيقيين، والأهم فوق
function sellRate() { // معدل البيع في الشهر، من آخر 30 يوم (أو من أول بيعة لو أقل)
  const ok = S.orders.filter(SOLD); if (!ok.length) return null;
  const first = Math.min(...ok.map((o) => new Date(o.created_at).getTime()));
  const days = Math.min(30, (Date.now() - first) / 864e5); if (days < 10) return null;
  const m = soldSince(30), n = sumVals(m); return n ? { m, n, days: Math.round(days), perMonth: n / days * 30 } : null;
}
function insights(m) {
  const out = [], R = sellRate(), nm = (p) => `<bdi>${esc(p.title)}</bdi>`, need = m.fixed + m.principal + m.ads + m.other;
  if (m.bottles >= 5 && m.sale > 0 && need > 0) {
    const per = m.sale / m.bottles, goal = Math.ceil(need / per);
    out.push(m.bottles >= goal ? [9, 'ok', `غطيت مصاريف الشهر`, `كل زجاجة جاية بتكسبك حوالي ${money(per)}.`]
      : [9, 'warn', `فاضل ${goal - m.bottles} ${goal - m.bottles <= 10 && goal - m.bottles > 2 ? 'زجاجات' : 'زجاجة'} وتغطي مصاريف الشهر`, `الزجاجة بتسيب حوالي ${money(per)}، والمصاريف ${money(need)}${m.principal ? ' بالقسط كله' : ''}، يعني محتاج ${goal} وانت بعت ${m.bottles}.`]);
  }
  if (R) {
    const L = sellable().filter((p) => !byG(p)), tot = L.reduce((a, p) => a + p.have, 0), mon = tot / R.perMonth;
    if (mon >= 4) out.push([8, 'warn', `البضاعة تكفيك حوالي ${Math.round(mon)} شهور`, `عندك ${fmt(tot)} زجاجة، وبتبيع حوالي ${Math.round(R.perMonth)} في الشهر. ركّز على البيع، وماتعبّيش غير اللي بيخلص.`, 'stock']);
    const low = L.filter((p) => (R.m[p.id] || 0) >= 2 && p.have / (R.m[p.id] / R.days) < 21).sort((a, b) => a.have / R.m[a.id] - b.have / R.m[b.id]);
    if (low.length) out.push([10, 'bad', `عبّي ${nm(low[0])} قبل ما يخلص`, `اتباع ${R.m[low[0].id]} في ${R.days} يوم وفاضل ${low[0].have}، يعني يكفي حوالي ${Math.max(1, Math.round(low[0].have / (R.m[low[0].id] / R.days)))} يوم.${low.length > 1 ? ` وبعده ${low.slice(1, 3).map(nm).join(' و')}.` : ''}`, 'fill', low[0].id]);
    const dead = L.filter((p) => p.have >= 8 && !R.m[p.id]).sort((a, b) => b.have * cost(b, 'bottle') - a.have * cost(a, 'bottle'));
    if (dead.length) out.push([7, 'warn', `${money(dead.reduce((a, p) => a + p.have * cost(p, 'bottle'), 0))} نايمة في ${dead.length} عطر`, `عندك منهم كتير ومااتباعش ولا واحدة: ${dead.slice(0, 3).map((p) => `${nm(p)} (${p.have})`).join('، ')}. دول أولى بعرض أو فيديو.`]);
  }
  const os = S.orders.filter((o) => mKey(o.created_at) === m.key && SOLD(o) && !WAIT(o)), bt = (f) => os.filter(f).reduce((a, o) => a + o.items.filter((i) => i.kind === 'bottle').reduce((x, i) => x + i.qty, 0), 0);
  const web = bt((o) => o.source === 'shopify'), hand = bt((o) => INSTANT.has(o.source));
  if (m.bottles >= 5 && web / m.bottles < 0.25) out.push([6, 'info', `البيع ماشي إيد بإيد أكتر من الموقع`, `${hand} من ${m.bottles} زجاجة إيد بإيد، والموقع ${web || 'لسه صفر'}. الموقع محتاج زوار أكتر.`]);
  const dp = m.revenue ? m.discount / m.revenue : 0;
  if (dp >= 0.12) out.push([5, 'info', `الخصومات أخدت ${Math.round(dp * 100)}% من البيع`, `يعني ${money(m.discount)} الشهر ده.`]);
  return out.sort((a, b) => b[0] - a[0]).slice(0, 4);
}
const insightCard = (m) => { const L = insights(m); return L.length ? `<div class="card smart"><div class="row nhead"><b>المهم دلوقتي</b></div>${L.map(([, c, t, d, a, id]) => `<div class="sm ${c}"><i></i><div class="grow"><b>${t}</b><p>${d}</p></div>${a === 'fill' ? `<button class="btn sm" data-a="qfill" data-id="${id}">عبّي</button>` : ''}</div>`).join('')}</div>` : ''; };
function vHome() {
  const k = mKey(new Date()), m = monthStats(k);
  const pend = S.orders.filter((o) => o.status === 'sent');
  const total = visible().reduce((a, p) => a + p.have, 0);
  const plan = weekPlan();
  const setup = S.products.length === 0
    ? `<div class="card low"><b>أول خطوة:</b> روح <a href="#" data-a="tab" data-v="settings">الإعدادات</a> ودوس "مزامنة العطور من Shopify".</div>`
    : total === 0 ? `<div class="card low"><b>اكتب الأعداد الحقيقية:</b> من <a href="#" data-a="tab" data-v="stock">المخزون</a> دوس على الرقم واكتب اللي على الرف.</div>` : '';
  // الترتيب: اللي بيتباع (مش مسودة/مخفي/مش على شوبيفاي) الأول، وجواه اللي عليه طلب أكتر،
  // وبعده اللي مش متاح للبيع. اللي عنده صفر مبيعات بيتحسب صفر.
  const sold30 = soldSince(30);
  const onSale = (p) => !isOff(p) && !notForSale(p);
  const need = S.products.filter((p) => !byG(p) && isCounted(p) && project(p).have <= lowAlert())
    .sort((a, b) => (onSale(b) ? 1 : 0) - (onSale(a) ? 1 : 0)
      || (sold30[b.id] || 0) - (sold30[a.id] || 0)
      || project(a).have - project(b).have
      || a.title.localeCompare(b.title));
  const uncounted = S.products.filter((p) => !isCounted(p));
  const nrow = (p) => {
    const h = project(p).have;
    return `<div class="nrow"><span class="n-info"><span class="n-wrap"><bdi class="p-name">${esc(p.title)}</bdi>${ogDash(p)}${nameTag(p)}</span></span><span class="n-num${h <= 0 ? ' zero' : ''}">${h}</span><button class="btn sm n-btn" data-a="qfill" data-id="${p.id}">+ عبّينا</button></div>`;
  };
  const needCard = need.length
    ? `<div class="card need"><div class="row nhead"><b>محتاج تعبئة</b><span class="grow"></span><span class="muted">${need.length} عطر</span></div>
    <div class="list">${need.slice(0, 5).map(nrow).join('')}</div>
    <div class="row nfoot">${need.length > 5 ? `<a href="#" class="muted" data-a="tab" data-v="stock" data-f="need">شوف الكل (${need.length})</a>` : '<span></span>'}<span class="grow"></span>${uncounted.length ? `<a href="#" class="muted" data-a="tab" data-v="stock" data-f="uncounted">${uncounted.length} عطر لسه محتاج تحط كميته</a>` : ''}</div></div>`
    : uncounted.length
      ? `<div class="card need"><div class="row nhead"><b>محتاج تعبئة</b><span class="grow"></span><span class="muted">مفيش ناقص</span></div>
    <div class="row nfoot"><span class="grow"></span><a href="#" class="muted" data-a="tab" data-v="stock" data-f="uncounted">${uncounted.length} لسه محتاج تحط كميته</a></div></div>`
      : '';
  const hold = holderTotals().replace(/<br>$/, '');
  // الفلوس: ٣ أرقام، وكل رقم تحته معناه
  const oilVal = S.products.filter((p) => oilCounted(p) || byG(p)).reduce((a, p) => a + Math.max(0, +p.oil_stock_g || 0) * (+p.oil_price || 0), 0);
  const cash = m.cashIn - m.cashOut, waitVal = S.orders.filter(WAIT).reduce((a, o) => a + orderMoney(o).goods, 0), inv = shelfValue() + oilVal + waitVal, nz = (n) => (n < 0 ? 'neg' : 'pos');
  const mrow = (t, n, d, sub) => `<details class="mny"><summary><span class="mny-t">${t}<small>${d}</small></span><b class="${n < 0 ? 'neg' : ''}">${money(Math.abs(n))}</b></summary><ul>${sub.map(([x, y]) => `<li><span>${x}</span><b class="${y < 0 ? 'neg' : ''}">${money(y)}</b></li>`).join('')}</ul></details>`;
  const moneyCard = `<div class="card mcard"><div class="row nhead"><b>${esc(mfmt.format(mDate(k)))}</b><span class="grow"></span><span class="muted">${m.bottles} زجاجة · ${m.orders} أوردر</span></div>
    ${mrow(m.net < 0 ? 'خسرنا الشهر ده' : 'كسبنا الشهر ده', m.net, 'اللي بعناه، ناقص كل اللي اتصرف عليه', [['بعنا بـ', m.revenue - m.discount], ['تمن اللي بعناه علينا', -m.cogs], ['شحن دفعناه إحنا', -m.freeShip], [m.principal ? 'مصاريف كل شهر (من القسط الفايدة بس)' : 'مصاريف كل شهر', -m.fixed], ['إعلانات', -m.ads], ['مصاريف تانية (تصوير، معرض...)', -m.other]])}
    ${mrow(cash < 0 ? 'الفلوس اللي في إيدنا قلّت' : 'الفلوس اللي في إيدنا زادت', cash, cash < 0 ? 'صرفنا أكتر من اللي دخل، ومنه بضاعة لسه عندنا' : 'دخل أكتر من اللي صرفناه', [['دخل من أوردرات فلوسها اتحصلت', m.cashIn], ['زيت وخامات اشتريناها', -m.buy], ['مصاريف كل شهر وإعلانات وتانية', -(m.fixed + m.ads + m.other)], ...(m.principal ? [['جزء من القرض رجع', -m.principal]] : []), ['شحن دفعناه إحنا', -m.freeShip]])}
    ${mrow('فلوسنا اللي في البضاعة', inv, `${fmt(total)} زجاجة على الرف، بتمنها علينا مش بسعر البيع`, [['زجاجات جاهزة', shelfValue()], ...(waitVal ? [['محجوز لأوردرات لسه هتتشحن', waitVal]] : []), ...(oilVal ? [['زيت لسه ماتعبّاش', oilVal]] : [])])}
    ${hold ? `<div class="mny-h">الزجاجات عند: ${hold}</div>` : ''}${rpHomeLine()}</div>`;
  const quick = `<div class="qbar"><button data-a="qsell">بيعة</button><button data-a="qfill">عبّينا</button><button data-a="qbuy">اشترينا</button><button data-a="qexp">مصروف</button></div>${moveBtn()}`;
  // محتاج منك: الحاجات اللي بتبوّظ الحساب لو اتنست
  const owed = S.orders.filter(OWED), miss = oilMissing(), wait = S.orders.filter(WAIT), onWay = pend.filter((o) => !WAIT(o)), late = onWay.filter((o) => Date.now() - new Date(o.created_at) > 5 * 864e5).length;
  const td = [
    owed.length && [`فلوس لسه ماتحصلتش: <b>${money(owed.reduce((a, o) => a + (+o.total || 0), 0))}</b> · ${owedLine(owed)}`, 'شوف', 'data-a="goowed"'],
    miss.length && [`زيت ناقص له فاتورة: ${miss.slice(0, 3).map((p) => `<bdi>${esc(p.title)}</bdi>`).join('، ')}${miss.length > 3 ? ` و${miss.length - 3} كمان` : ''}`, 'شوف', 'data-a="oilall"'],
    wait.length && [`${wait.length === 1 ? 'أوردر واحد' : wait.length + ' أوردر'} لسه هيتشحن (${money(wait.reduce((a, o) => a + (+o.total || 0), 0))})`, 'شوف', 'data-a="gowait"'],
    onWay.length && [`${onWay.length === 1 ? 'أوردر واحد' : onWay.length + ' أوردر'} في الطريق (${money(onWay.reduce((a, o) => a + (+o.total || 0), 0))})${late ? ` · ${late} متأخر` : ''}`, 'شوف', 'data-a="tab" data-v="orders"'],
  ].filter(Boolean);
  const todo = td.length ? `<div class="card need"><div class="row nhead"><b>محتاج منك</b><span class="grow"></span><span class="muted">${td.length}</span></div><div class="list">${td.map((x) => `<div class="nrow"><span class="n-info td-t">${x[0]}</span><button class="btn sm" ${x[2]}>${x[1]}</button></div>`).join('')}</div></div>` : '';
  const s7 = sumVals(soldSince(7)), made = filledSince(7);
  const top = plan[0];
  const week = `<div class="card week"><div class="row"><b>الأسبوع ده</b><span class="grow"></span><a href="#" class="muted" data-a="tab" data-v="stock">التفاصيل</a></div>
    <p class="week-line">عبّيتوا <b>${made}</b> زجاجة، واتباع <b>${s7}</b>${top ? '' : ' — لسه مفيش بيع نحسب عليه'}.</p>
    ${top ? `<p class="week-line">أهم حاجة: <b><bdi>${esc(top.p.title)}</bdi></b>${og(top.p)} — اعمل <b>${top.make}</b>.</p>` : ''}</div>`;
  const logCard = `<div class="card log compact"><div class="row"><b>آخر التعديلات</b><span class="grow"></span><button class="btn sm" data-a="logall">الكل</button></div>
    <ul>${logList('', 3)}</ul></div>`;
  const orders = S.orders.length
    ? `<h2>آخر الأوردرات</h2><div class="ogrid">${S.orders.slice(0, 4).map(orderCard).join('')}</div>`
    : '';
  return `${setup}${moneyCard}${quick}${insightCard(m)}${todo}${reqCard()}${needCard}${orders}${siteCard()}${sheetTodoCard(false)}${logCard}`;
}

// ---------- طلبات العطور من بوت الموقع ----------
function reqGroups() {
  const g = {};
  for (const r of S.reqs || []) (g[r.kind + '|' + r.wanted] ||= { kind: r.kind, wanted: r.wanted, handle: r.handle, rows: [] }).rows.push(r);
  const back = (x) => x.kind === 'restock' && (S.products.find((p) => p.title === x.wanted)?.have || 0) > 0;
  return Object.values(g).map((x) => ({ ...x, back: back(x) })).sort((a, b) => (b.back ? 1 : 0) - (a.back ? 1 : 0) || b.rows.length - a.rows.length);
}
function reqCard() {
  const g = reqGroups(); if (!g.length) return '';
  return `<div class="card need"><div class="row nhead"><b>عملاء طالبين عطور</b><span class="grow"></span><span class="muted">${S.reqs.length} طلب</span></div>
    <div class="list">${g.slice(0, 4).map((x) => `<div class="nrow"><span class="n-info"><bdi class="p-name">${esc(x.wanted)}</bdi>${x.back ? '<span class="pill ok">رجع متاح</span>' : x.kind === 'special' ? '<span class="pill warn">مش عندنا</span>' : ''}</span><span class="n-num">${x.rows.length}</span></div>`).join('')}</div>
    <div class="row nfoot"><span class="grow"></span><button class="btn sm" data-a="reqs">شوف الأرقام</button></div></div>`;
}
function openReqs() {
  const g = reqGroups();
  openModal(`<div class="row"><h3 class="grow" style="margin:0">عملاء طالبين عطور</h3><button class="btn sm" data-a="close">قفل</button></div>
    <p class="muted">كلّم العميل وبعدها دوس «اتكلمنا» عشان الطلب يتشال من هنا.</p>
    ${g.map((x) => `<div class="card" style="margin-bottom:10px"><div class="row"><b class="grow"><bdi>${esc(x.wanted)}</bdi></b>${x.back ? '<span class="pill ok">رجع متاح</span>' : `<span class="pill warn">${x.kind === 'special' ? 'مش عندنا' : 'خلصان'}</span>`}</div>
      ${x.rows.map((r) => `<div class="nrow"><span class="n-info"><a href="tel:${esc(r.phone)}" dir="ltr">${esc(r.phone)}</a> <span class="muted">${new Date(r.created_at).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })}</span></span><a class="btn sm" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/2${esc(r.phone)}">واتساب</a><button class="btn sm" data-a="reqdone" data-id="${r.id}">اتكلمنا</button></div>`).join('')}</div>`).join('') || '<p>مفيش طلبات دلوقتي.</p>'}`, false);
}

// ---------- عطور واجهة الموقع ----------
// اسم اللينك الحالي على Shopify (اللي متخزن عندنا ممكن يبقى قديم لو اسم العطر اتغيّر)
const siteH = (p) => S.site?.handles?.[p.id];
const siteScents = () => S.products.filter((p) => siteH(p) && !byG(p) && !isOff(p) && !notForSale(p) && p.bottle_variant);
const byHandle = (h) => S.products.find((p) => siteH(p) === h);
// صور الواجهة جاهزة للعطور دي. أي عطر جديد محتاج صورة واجهة قبل ما يظهر في الاختيارات
const HERO_READY = new Set('tornado dominance desert-tonka royal-valley vanilla-addiction white-whisper rose-queen pink-cloud caramel-veil horizon fresh-mode honey-noir green-escape vanguard bare-elegance sand-amber fruit-mirage clean-linen orange-sky sugar-roma maverick loud-luxe cold-suede hibijad don-black ginger-pop lavender-knight addicted-to-you silk-paradox sweet-crime dark-apple soft-cashmere sarai moon-pudding pear-spark tofan sicrocco sugar-palm berry-girl luna-myst azure-island far-lands gilded-oud winners-elixir golden-tale warm-tea legacy obsidian ghaya faros chic nectar'.split(' '));
function siteCard() {
  if (DEMO) return '';
  if (!S.site && !S.siteBusy) {
    S.siteBusy = true;
    API.site({ action: 'get' }).then((d) => { S.site = d; }).catch((e) => { S.site = { err: e.message }; }).finally(() => { S.siteBusy = false; if (S.view === 'home') render(); });
  }
  const names = S.site?.hero?.map((h) => { const p = byHandle(h); return `<bdi>${esc(p?.title || h)}</bdi>${p && p.have <= 0 ? ' <span class="pill bad">خلص</span>' : ''}`; }).join('، ');
  return `<div class="card"><div class="row"><b class="grow">عطور أول الموقع</b><button class="btn sm" data-a="siteedit" ${S.site?.hero ? '' : 'disabled'}>غيّرهم</button></div>
    <p class="muted" style="margin:6px 0 0">${S.site?.err ? 'مش قادر أقراهم دلوقتي: ' + esc(S.site.err) : names || 'بيتحمّل…'}</p></div>`;
}
function openSite() {
  const d = S.siteEdit;
  const opts = (sel, ready, auto) => (auto ? `<option value="">تلقائي</option>` : '') + siteScents().filter((p) => !ready || HERO_READY.has(siteH(p)) || siteH(p) === sel)
    .map((p) => `<option value="${esc(siteH(p))}" ${siteH(p) === sel ? 'selected' : ''}>${esc(p.title)}${p.have <= 0 ? ' (خلص)' : ''}</option>`).join('');
  const slot = (k, i, auto) => `<label style="grid-template-columns:18px 1fr;align-items:center">${i + 1}<select data-site="${k}" data-i="${i}">${opts(d[k][i] || '', k === 'hero', auto)}</select></label>`;
  openModal(`<h3>عطور أول الموقع</h3><form class="form" id="siteform">
    <p class="muted" style="margin:0">اللي تشيله من هنا بينزل لوحده مع باقي العطور، ومفيش عطر بيظهر مرتين في الصفحة الرئيسية. لو عطر خلص، الموقع بيحط غيره مكانه لحد ما يرجع.</p>
    <b>الواجهة، بالترتيب</b>${[0, 1, 2, 3, 4].map((i) => slot('hero', i)).join('')}
    <b>اختياراتنا</b><p class="muted" style="margin:0">«تلقائي» يعني الموقع يختار. على الكمبيوتر بيظهر أول ٤ بس.</p>${[0, 1, 2, 3, 4, 5].map((i) => slot('picks', i, true)).join('')}
    <div class="row"><span class="grow"></span><button type="button" class="btn" data-a="close">إلغاء</button><button class="btn primary">حفظ</button></div></form>`, false);
}
// لو العطر مختار في مكان تاني، الاتنين يبدّلوا مع بعض بدل ما يتكرر
function siteSwap(k, i, v) {
  const d = S.siteEdit, old = d[k][i] || '';
  for (const kk of v ? ['hero', 'picks'] : []) {
    const j = d[kk].findIndex((h, n) => h === v && !(kk === k && n === i));
    if (j < 0) continue;
    if (kk === 'hero' && !HERO_READY.has(old)) { toast('العطر ده في الواجهة. غيّره من فوق الأول.'); openSite(); return; }
    d[kk][j] = old;
  }
  d[k][i] = v; openSite();
}

function holderTotals() {
  const t = {}, vis = new Set(visible().map((p) => p.id));
  for (const [id, hs] of Object.entries(S.hold || {})) if (vis.has(id)) for (const [e, q] of Object.entries(hs)) t[e] = (t[e] || 0) + q;
  const x = Object.entries(t).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]);
  return x.length ? x.map(([e, q]) => `<bdi>${esc(who(e))}</bdi> ${q}`).join(' · ') + '<br>' : '';
}
function planBox(plan, limit = 99) {
  const s7 = sumVals(soldSince(7)), s14 = sumVals(soldSince(14)), prev = s14 - s7, made = filledSince(7);
  const days = set('cover_days', 14);
  const trend = s7 || prev ? ` · الأسبوع اللي فات اتباع <b>${prev}</b>${s7 > prev ? ' ↑' : s7 < prev ? ' ↓' : ''}` : '';
  const head = `<p class="plan-sum">الأسبوع ده: عبّيتوا <b>${made}</b> زجاجة، واتباع <b>${s7}</b>${trend}.</p>`;
  const wk = soldSince(7);
  const need = plan.slice(0, limit).map((x) => {
    const w = wk[x.p.id] || 0;
    const why = w ? `اتباع ${w} الأسبوع ده` : `اتباع ${x.sold} في آخر أسبوعين`;
    const oil = x.short ? `<span class="pill bad">ناقص ${g1(x.short)} جم زيت، اشتري</span>` : (x.p.oil_stock_g > 0 ? '<span class="pill ok">الزيت يكفي</span>' : '');
    return `<li><span><b><bdi>${esc(x.p.title)}</bdi></b>${og(x.p)} ${why}، وعندك ${x.p.have}. اعمل <b>${x.make}</b> عشان يكفي ${days === 14 ? 'أسبوعين' : days + ' يوم'}.</span>${oil}</li>`;
  }).join('');
  const ch = chances(new Set(plan.map((x) => x.p.id))).map((x) =>
    `<li><span><b><bdi>${esc(x.p.title)}</bdi></b>${og(x.p)} بيكسبك <b>${money(x.profit)}</b> في الزجاجة (${x.pct}%)، وعندك ${x.p.have}${x.p.have ? '' : ' (خلص)'}. ليه ما نعملش منه ${lowAlert() + 3}؟</span></li>`).join('');
  const slow = slowOnes().map((p) => `<li><span><b><bdi>${esc(p.title)}</bdi></b>${og(p)} عندك منه ${p.have}، ومااتباعش في آخر 30 يوم. ماتعملش منه دلوقتي.</span></li>`).join('');
  return `<div class="card plan">${head}
    ${need ? `<h3>محتاجين نعمل</h3><ul>${need}</ul>` : `<p class="muted">مفيش عطر محتاج يتعمل على حسب البيع${s14 ? '' : ' (لسه مفيش بيع نحسب عليه)'}.</p>`}
    ${ch ? `<h3>فرص</h3><ul>${ch}</ul>` : ''}
    ${slow ? `<h3>استنى عليهم</h3><ul>${slow}</ul>` : ''}</div>`;
}

// ---------- المخزون ----------
function vStock() {
  const q = S.q.trim().toLowerCase();
  const ms = monthSold(mKey(new Date()));
  // البحث بيدوّر في كل العطور — حتى المسودة والمؤرشف والمخفي واللي اتشال من شوبيفاي
  // الفلترين دول بيبصّوا على كل العطور (حتى المخفي والمسودة) عشان الأرقام تطابق الكارت
  const allList = S.filter === 'need' || S.filter === 'uncounted' || S.filter === 'web';
  let list = q || allList ? S.products.slice() : S.products.filter((p) => S.filter === 'hidden' ? isOff(p) : !isOff(p));
  if (!q) {
    if (S.filter === 'low') list = list.filter((p) => p.have > 0 && p.have <= lowAlert());
    if (S.filter === 'out') list = list.filter((p) => (byG(p) ? muskCan(p, isMusk(p) ? 'tola' : 'bottle') === 0 : p.have === 0));
    if (S.filter === 'main') list = list.filter((p) => p.plan_status === 'أساسي');
    if (S.filter === 'limited') list = list.filter((p) => p.plan_status !== 'أساسي');
    if (S.filter === 'nosale') list = list.filter((p) => notForSale(p));
    if (S.filter === 'need') list = list.filter((p) => !byG(p) && isCounted(p) && project(p).have <= lowAlert());
    if (S.filter === 'uncounted') list = list.filter((p) => !isCounted(p));
    if (S.filter === 'web') list = list.filter((p) => webOff(p));
  }
  if (q) list = list.filter((p) => qMatch(q, p.title + ' ' + (p.original || '') + ' ' + (p.handle || '')));
  // الترتيب: اللي عندنا منه أكتر فوق، واللي خلص تحت (بالرقم المحفوظ، عشان الكارت مايتنقلش وإنت بتدوس)
  const s30 = soldSince(30);
  list = list.slice().sort((a, b) => b.have - a.have || (s30[b.id] || 0) - (s30[a.id] || 0) || a.title.localeCompare(b.title));
  // «محتاج تعبئة»: اللي خلص (0) الأول
  if (S.filter === 'need') list.sort((a, b) => project(a).have - project(b).have || a.title.localeCompare(b.title));
  if (S.filter === 'uncounted') list.sort((a, b) => a.title.localeCompare(b.title));
  if (S.filter === 'web') list.sort((a, b) => webOff(a).o - webOff(b).o || a.title.localeCompare(b.title));
  // شيب الفلتر — ظاهر ودوس عليه يرجّع «الكل»
  const fchip = S.filter === 'need'
    ? `<div class="chips"><button class="chip on fclear" data-a="filter" data-v="all">محتاج تعبئة · ${list.length} عطر (${lowAlert()} أو أقل) ✕</button></div>`
    : S.filter === 'uncounted'
      ? `<div class="chips"><button class="chip on fclear" data-a="filter" data-v="all">لسه محتاج تحط كميته · ${list.length} عطر ✕</button></div>`
      : S.filter === 'web'
        ? `<div class="card"><b>مش متاح على الموقع: ${list.length} عطر</b><p class="muted" style="margin:4px 0 0">${['Sold out على الموقع (متتبع وعندنا صفر)', 'عندنا صفر ولسه مش متتبع: هيقفل أول ما التتبع يشتغل', 'مسودة أو مؤرشف على Shopify', 'مش على Shopify'].map((t, i) => { const n = list.filter((p) => webOff(p)?.o === i).length; return n ? `${t}: <b>${n}</b>` : ''; }).filter(Boolean).join('<br>')}<br>عشان يرجع: زوّد "عندنا" وابعته لـ Shopify.</p></div>`
        : '';
  const chip = (k, t) => `<button class="chip ${S.filter === k ? 'on' : ''}" data-a="filter" data-v="${k}">${t}</button>`;
  const sbar = `<div class="sbar"><div class="row"><input id="q" class="grow" type="search" dir="auto" placeholder="ابحث بالعربي أو الإنجليزي…" value="${esc(S.q)}" autocomplete="off" style="width:auto"><button class="btn primary" data-a="chat" title="اكتب اللي عندك في جملة">✍️ اكتب اللي عندك</button></div>
    <div class="chips">${chip('all', 'الكل')}${chip('who', '👥 عند مين')}${chip('low', 'قرّب يخلص')}${chip('out', 'خلص')}${chip('main', 'أساسي')}${chip('limited', 'ليميتد / لسه')}${chip('nosale', 'مش للبيع')}${chip('hidden', 'مخفي')}${chip('web', 'مش متاح على الموقع <span class="muted">' + S.products.filter(webOff).length + '</span>')}</div></div>`;
  if (S.filter === 'who') return sbar + whoView(q);
  return `${sbar}
  ${fchip}
  <details class="card" ${S.planOpen ? 'open' : ''} id="planDet"><summary><b>نعمل إيه الأسبوع ده</b> <span class="muted">(${planCount()})</span></summary>${planBox(weekPlan())}</details>
  <div class="list" id="slist">${list.length ? list.map((p) => stockCard(p, ms[p.id] || { bottle: 0, tester: 0 })).join('') : '<div class="empty">مفيش عطور هنا</div>'}</div>`;
}
// ---------- المخزون عند مين: كل واحد معاه إيه، واقتراح تقسيم ----------
function whoView(q) {
  const all = visible();
  const tot = {}, kinds = {}, alone = {};
  for (const p of all) {
    const h = holds(p.id);
    for (const [e, n] of h) { tot[e] = (tot[e] || 0) + n; kinds[e] = (kinds[e] || 0) + 1; }
    if (h.length === 1) alone[h[0][0]] = (alone[h[0][0]] || 0) + 1;
  }
  // الأعمدة: كل الناس، اللي معاه أكتر الأول (اللي بيشحن غالبًا)
  const cols = [...new Set([...people(), ...Object.keys(tot)])].sort((a, b) => (tot[b] || 0) - (tot[a] || 0));
  if (!cols.length) return '<div class="empty">لسه مفيش حد متسجل معاه زجاجات</div>';
  const ship = cols[0], sum = Object.values(tot).reduce((a, n) => a + n, 0);
  const sel = S.whoSel || '';
  const nOf = (p, e) => S.hold?.[p.id]?.[e] || 0;
  // كروت الناس
  const cards = cols.map((e) => `<button class="card who-card ${sel === e ? 'on' : ''}" data-a="whosel" data-v="${esc(e)}">
      <b><bdi>${esc(who(e))}</bdi></b>${e === ship && tot[e] ? ' <span class="pill">بيشحن</span>' : ''}
      <div class="who-n">${tot[e] || 0} <small>زجاجة</small></div>
      <div class="p-sub">${kinds[e] || 0} عطر${sum ? ' · ' + Math.round(((tot[e] || 0) / sum) * 100) + '%' : ''}${alone[e] ? ` · ${alone[e]} مش عند حد غيره` : ''}</div></button>`).join('');
  // الجدول
  let rows = all.filter((p) => holds(p.id).length);
  if (q) rows = rows.filter((p) => qMatch(q, p.title + ' ' + (p.original || '') + ' ' + (p.handle || '')));
  if (sel === 'alone') rows = rows.filter((p) => holds(p.id).length === 1);
  else if (sel) rows = rows.filter((p) => nOf(p, sel) > 0);
  rows.sort((a, b) => (sel && sel !== 'alone' ? nOf(b, sel) - nOf(a, sel) : 0) || b.have - a.have || a.title.localeCompare(b.title));
  const cell = (p, e) => { const n = nOf(p, e); return `<td class="num"><button class="chip ${n ? '' : 'zero'}" data-a="holder" data-id="${p.id}" data-v="${esc(e)}">${n || '—'}</button></td>`; };
  const table = rows.length ? `<div class="tbl-wrap who-tbl"><table>
    <thead><tr><th>العطر</th>${cols.map((e) => `<th class="num"><bdi>${esc(who(e))}</bdi></th>`).join('')}<th class="num">الكل</th></tr></thead>
    <tbody>${rows.map((p) => `<tr><td><bdi>${esc(p.title)}</bdi>${origOf(p) ? `<div class="p-sub"><bdi>${esc(origOf(p))}</bdi></div>` : ''}</td>${cols.map((e) => cell(p, e)).join('')}<td class="num"><b>${p.have}</b></td></tr>`).join('')}</tbody>
  </table></div>` : '<div class="empty">مفيش عطور هنا</div>';
  // اقتراح التقسيم: عطر عند اللي معاه أكتر حاجة (يوسف) وفيه حد تاني معندوش منه.
  // الزجاجة تروح لأي حد فيكم، مش فارقة. بس يوسف يفضل معاه واحدة على الأقل.
  const sug = all.filter((p) => nOf(p, ship) >= 2 && cols.slice(1).some((x) => nOf(p, x) === 0))
    .sort((a, b) => nOf(b, ship) - nOf(a, ship) || a.title.localeCompare(b.title));
  const others = (p) => cols.slice(1).map((e) => `<bdi>${esc(who(e))}</bdi> ${nOf(p, e)}`).join(' · ');
  const sugBox = sug.length ? `<details class="card" ${S.whoSugOpen ? 'open' : ''} id="whoSug"><summary><b>اقتراح تقسيم</b> <span class="muted">(${sug.length} عطر)</span></summary>
    <p class="muted" style="margin:6px 0">عطور عند <bdi>${esc(who(ship))}</bdi> وفيه حد فيكم معندوش منها. كل زرار بينقل زجاجة واحدة من عند <bdi>${esc(who(ship))}</bdi> للي تختاره.</p>
    <ul class="who-sug">${sug.map((p) => `<li><span><b><bdi>${esc(p.title)}</bdi></b>${origOf(p) ? ` <bdi class="orig">(${esc(origOf(p))})</bdi>` : ''}
      <div class="p-sub">عند <bdi>${esc(who(ship))}</bdi> ${nOf(p, ship)} · ${others(p)}</div></span>
      <span class="row" style="gap:6px">${cols.slice(1).map((e) => `<button class="btn" data-a="whomove" data-id="${p.id}" data-from="${esc(ship)}" data-v="${esc(e)}">+1 لـ <bdi>${esc(who(e))}</bdi></button>`).join('')}</span></li>`).join('')}</ul></details>` : '';
  const fchip = (k, t) => `<button class="chip ${sel === k ? 'on' : ''}" data-a="whosel" data-v="${esc(k)}">${t}</button>`;
  return `${moveBtn()}<div class="who-grid">${cards}</div>
  ${sugBox}
  <div class="chips" style="padding:0 0 8px">${fchip('', 'كل العطور')}${cols.map((e) => fchip(e, 'اللي مع ' + esc(who(e)))).join('')}${fchip('alone', 'عند واحد بس')}</div>
  ${table}
  <p class="muted">دوس على أي رقم عشان تنقل زجاجات من حد لحد، أو تكتب الجرد الحقيقي اللي معاه.</p>`;
}
// ---------- تحويل / استلمت: أزايز بين الشركاء ----------
const moveBtn = () => (people().filter((e) => e !== myEmail()).length ? '<button class="btn mv-open" data-a="mvopen">تحويل أو استلام أزايز</button>' : '');
const mvOther = () => people().filter((e) => e !== myEmail());
const mvFrom = (x) => (x.dir === 'in' ? x.who : myEmail());
const mvHas = (x, id) => S.hold?.[id]?.[mvFrom(x)] || 0;
const mvTotal = (x) => Object.values(x.lines).reduce((a, n) => a + n, 0);
function mvRow(x, p) {
  const n = x.lines[p.id] || 0, h = mvHas(x, p.id), nw = Math.max(0, n - h), me = x.dir === 'out';
  return `<div class="nrow mv-row${n ? ' on' : ''}"><span class="n-info"><bdi class="p-name">${esc(p.title)}</bdi>
    <div class="p-sub">${h ? `${me ? 'معاك' : 'مع ' + `<bdi>${esc(who(x.who))}</bdi>`} ${h}` : `مش متسجل ${me ? 'عندك' : 'عنده'}`}${nw ? ` · <b class="mv-new">${nw === 1 ? 'واحدة هتتسجل' : nw + ' هيتسجلوا'} دلوقتي</b>` : ''}</div></span>
    ${n ? `<button class="mv-b" data-a="mvadd" data-id="${p.id}" data-d="-1" aria-label="شيل واحدة">−</button><b class="mv-q">${n}</b>` : ''}<button class="mv-b plus" data-a="mvadd" data-id="${p.id}" data-d="1" aria-label="زوّد ${esc(p.title)}">+</button></div>`;
}
function mvList(x) {
  // اللي اخترته بيفضل مكانه عشان الزرار مايتنقلش تحت إيدك، واللي مش ظاهر في البحث بيتحط فوق
  const q = x.q.trim(), all = S.products.filter((p) => !byG(p) && (!isOff(p) || x.lines[p.id] || mvHas(x, p.id) > 0));
  const hit = (p) => (q ? qMatch(q, p.title + ' ' + (p.original || '') + ' ' + (p.handle || '')) : mvHas(x, p.id) > 0);
  const rows = [...all.filter((p) => x.lines[p.id] && !hit(p)), ...all.filter(hit).sort((a, b) => mvHas(x, b.id) - mvHas(x, a.id) || a.title.localeCompare(b.title))];
  return rows.map((p) => mvRow(x, p)).join('') || `<div class="empty">${q ? 'مفيش عطر بالاسم ده' : 'مفيش أزايز متسجلة هنا. اكتب اسم العطر فوق.'}</div>`;
}
function mvPaint() {
  const x = S.mv; if (!x || !$('#mvl')) return;
  $('#mvl').innerHTML = mvList(x);
  const n = mvTotal(x), b = $('#mvsave');
  b.disabled = !n || x.busy;
  b.innerHTML = n ? `${x.dir === 'in' ? 'استلمت' : 'حوّل'} ${n === 1 ? 'زجاجة' : n === 2 ? 'زجاجتين' : n < 11 ? n + ' أزايز' : n + ' زجاجة'} ${x.dir === 'in' ? 'من' : 'لـ'} <bdi>${esc(who(x.who))}</bdi>` : 'دوس + على العطر';
}
function mvOpen() {
  const x = S.mv, seg = (v, t) => `<button type="button" class="${x.dir === v ? 'on pick' : ''}" aria-pressed="${x.dir === v}" data-a="mvdir" data-v="${v}">${t}</button>`;
  openModal(`<div class="row"><h3 class="grow" style="margin:0">أزايز بينك وبين شركائك</h3><button class="btn sm" data-a="close">قفل</button></div>
    <div class="seg kinds" style="margin:10px 0">${seg('out', 'تحويل لـ')}${seg('in', 'استلمت من')}</div>
    <div class="seg kinds">${mvOther().map((e) => `<button type="button" class="${x.who === e ? 'on pick' : ''}" aria-pressed="${x.who === e}" data-a="mvwho" data-v="${esc(e)}"><bdi>${esc(who(e))}</bdi></button>`).join('')}</div>
    <input id="mvq" type="search" dir="auto" placeholder="اسم العطر…" value="${esc(x.q)}" autocomplete="off" aria-label="دوّر على عطر" style="margin-top:10px">
    <div class="list" id="mvl"></div>
    <div class="mv-foot"><button class="btn primary" id="mvsave" data-a="mvsave"></button></div>`, false);
  $('#mvq').oninput = (e) => { x.q = e.target.value; mvPaint(); };
  mvPaint();
}
async function mvSave() {
  const x = S.mv; if (!x || x.busy || !mvTotal(x)) return;
  x.busy = true; mvPaint();
  const from = mvFrom(x), to = x.dir === 'in' ? myEmail() : x.who, n = mvTotal(x);
  const items = Object.entries(x.lines).map(([id, k]) => ({ id, n: k, oil: !!useOilFor(prod(id), Math.max(0, k - mvHas(x, id))) }));
  try {
    const r = await API.rpc('transfer_bottles', { p_from: from, p_to: to, p_items: items });
    S.mv = null; closeModal();
    const made = (r || []).filter((i) => i.made > 0).map((i) => i.id);
    await reload(); queuePush(made);
    toast(`اتنقل ${n} من ${who(from)} لـ ${who(to)} ✓`, () => run(async () => { await API.rpc('transfer_undo', { p_from: from, p_to: to, p_items: r }); await reload(); queuePush(made); toast('رجعنا كل حاجة زي ما كانت ✓'); }));
  } catch (e) { x.busy = false; mvPaint(); toast('ماتسجلش: ' + e.message); }
}
// ---------- البحث: عربي أو إنجليزي، بالنطق (ديزرت = Desert) ----------
function qSkel(t) {
  t = String(t || '').toLowerCase()
    .replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/sh|ch/g, 'X').replace(/ph/g, 'f').replace(/gh/g, 'g').replace(/kh/g, 'k').replace(/th/g, 't').replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/q/g, 'k').replace(/x/g, 'ks');
  const M = { b: 'B', p: 'B', t: 'T', d: 'D', s: 'S', z: 'S', f: 'F', v: 'F', g: 'J', j: 'J', k: 'K', l: 'L', m: 'M', n: 'N', r: 'R', X: 'X',
    'ب': 'B', 'پ': 'B', 'ت': 'T', 'ط': 'T', 'ث': 'S', 'س': 'S', 'ص': 'S', 'ز': 'S', 'ذ': 'S', 'ظ': 'S', 'د': 'D', 'ض': 'D', 'ج': 'J', 'غ': 'J', 'ق': 'K', 'ك': 'K', 'خ': 'K',
    'ف': 'F', 'ڤ': 'F', 'ل': 'L', 'م': 'M', 'ن': 'N', 'ر': 'R', 'ش': 'X', '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9' };
  let o = '';
  for (const ch of t) { const m = M[ch]; if (m && m !== o.slice(-1)) o += m; }
  return o;
}
const qNorm = (t) => String(t || '').toLowerCase().replace(/[إأآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652\u0640]/g, '');
function qMatch(q, hay) {
  const h = qNorm(hay), hs = qSkel(hay);
  return qNorm(q).split(/\s+/).filter(Boolean).every((w) => { const k = qSkel(w); return h.includes(w) || (k.length >= 2 && hs.includes(k)); });
}
const origOf = (p) => (p && p.original && p.original.trim() && p.original.trim() !== (p.title || '').trim()) ? p.original.trim() : '';
const og = (p) => origOf(p) ? ` <bdi class="orig">(${esc(origOf(p))})</bdi>` : '';
// في كارت التعبئة: «الاسم — مستوحى من الأصل» (وبدون شرطة لو مفيش أصل)
const ogDash = (p) => origOf(p) ? `<span class="n-orig">— مستوحى من <bdi>${esc(origOf(p))}</bdi></span>` : '';
const optName = (p) => esc(p.title) + (origOf(p) ? ' — ' + esc(origOf(p)) : '');
// عطر اتعدّ: يا إما له حركة مخزون في السجل، يا إما رقمه أكبر من صفر
// ---------- تكلفة الشحن: اللي بيدفعه البراند، مش العميل ----------
// الزونات: 100 القاهرة الكبرى والدلتا والقناة · 95 إسكندرية · 115 بني سويف/الفيوم/المنيا/أسيوط
// 125 سوهاج · 135 قنا/الأقصر/أسوان · 195 مطروح/البحر الأحمر/سيناء/الوادي الجديد
const SHIP_ZONES = [
  { cost: 100, names: ['cairo','new cairo','fifth settlement','5th settlement','nasr city','maadi','heliopolis','giza','6th of october','october','sheikh zayed','zayed','helwan','qalyubia','qalyubiya','shubra','obour','shorouk','badr','new capital','sharqia','al sharqia','sharkia','zagazig','dakahlia','mansoura','gharbia','tanta','monufia','menoufia','kafr el-sheikh','kafr el sheikh','beheira','damanhour','damietta','port said','ismailia','suez','banha','10th of ramadan','القاهره','الجيزه','القليوبيه','الشرقيه','الدقهليه','الغربيه','المنوفيه','كفر الشيخ','البحيره','دمياط','بورسعيد','بور سعيد','الاسماعيليه','السويس','حلوان','شبرا الخيمه','مدينه نصر','المعادي','اكتوبر','6 اكتوبر','الشيخ زايد','طنطا','المنصوره','الزقازيق','بنها','دمنهور','بلبيس','العاشر من رمضان','القنطره','فايد','العاصمه الاداريه','بدر','15 مايو','المحله','كفر الدوار','ابو حماد','الاسماعيليه'] },
  { cost: 95, names: ['alexandria','alex','smouha','agami','borg el arab','الاسكندريه','اسكندريه','سموحه','العجمي','المنتزه','العامريه','برج العرب','ابو قير','الدخيله'] },
  { cost: 115, names: ['beni suef','faiyum','fayoum','minya','asyut','assiut','بني سويف','بني سويف','الفيوم','المنيا','اسيوط','ببا','سمالوط','مغاغه','بني مزار','ملوي'] },
  { cost: 125, names: ['sohag','سوهاج','طهطا','جرجا','اخميم'] },
  { cost: 135, names: ['qena','luxor','aswan','قنا','الاقصر','اسوان','نجع حمادي','ارمنت','ادفو','كوم امبو'] },
  { cost: 195, names: ['matrouh','marsa matrouh','red sea','hurghada','safaga','marsa alam','south sinai','sharm','dahab','north sinai','arish','new valley','kharga','مطروح','مرسي مطروح','البحر الاحمر','الغردقه','سفاجا','القصير','مرسي علم','جنوب سيناء','شرم الشيخ','دهب','نويبع','طابا','شمال سيناء','العريش','الوادي الجديد','الخارجه','الداخله','حلايب','شلاتين','راس غارب'] },
];
// المحافظات زي ما هي في شوبيفاي (القيمة إنجليزي عشان تطابق أوردرات الموقع)
const GOVS = [
  ['Cairo','القاهرة'],['Giza','الجيزة'],['6th of October','6 أكتوبر'],['Helwan','حلوان'],['Qalyubia','القليوبية'],
  ['Alexandria','الإسكندرية'],['Al Sharqia','الشرقية'],['Dakahlia','الدقهلية'],['Gharbia','الغربية'],['Monufia','المنوفية'],
  ['Kafr el-Sheikh','كفر الشيخ'],['Beheira','البحيرة'],['Damietta','دمياط'],['Port Said','بورسعيد'],['Ismailia','الإسماعيلية'],['Suez','السويس'],
  ['Beni Suef','بني سويف'],['Faiyum','الفيوم'],['Minya','المنيا'],['Asyut','أسيوط'],['Sohag','سوهاج'],['Qena','قنا'],['Luxor','الأقصر'],['Aswan','أسوان'],
  ['Matrouh','مطروح'],['Red Sea','البحر الأحمر'],['North Sinai','شمال سيناء'],['South Sinai','جنوب سيناء'],['New Valley','الوادي الجديد'],
];
const normCity = (s) => String(s || '').toLowerCase().replace(/[أإآا]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/[ةه]/g, 'ه').replace(/\s+/g, ' ').trim();
const zoneCost = (city) => {
  const c = normCity(city);
  if (!c) return null;
  for (const z of SHIP_ZONES) if (z.names.some((n) => { const nn = normCity(n); return c === nn || c.includes(nn) || nn.includes(c); })) return z.cost;
  return null;
};
// تكلفة الشحن المسجلة على الأوردر (null = لسه ماتحددتش، بتتحسب صفر لحد ما تتظبط)
const shipCost = (o) => (o && o.shipping_cost != null ? +o.shipping_cost : 0);
// نوع الشحن المعروض في الكارت: حسب المحافظة / بدون شحن / مبلغ يدوي / لسه
const shipModeOf = (o) => {
  if (!o || o.shipping_cost == null) return 'none';
  const z = zoneCost(o.city);
  if (z != null && +o.shipping_cost === z) return 'zone';
  if (+o.shipping_cost === 0) return 'none';
  return 'manual';
};
const isCounted = (p) => isPack(p) || (isMusk(p) && +p.oil_stock_g > 0) || (S.counted?.has(p.id)) || project(p).have > 0;
// لافتة الكمية: 0 نفدت · 1 آخر قزازة · 2 قرب يخلص
function stockNote(p) {
  const h = project(p).have;
  if (h <= 0) return ' <span class="pill bad">نفدت الكمية</span>';
  if (h === 1) return ' <span class="pill warn">آخر قزازة</span>';
  if (h <= lowAlert()) return ' <span class="pill warn">قرب يخلص</span>';
  return '';
}
// كارت المسك: بالجرام بس. الكتابة هنا، والموقع بيتحدّث لوحده
function muskCard(p, sold) {
  const pack = isPack(p), b = muskCan(p), t = pack ? 0 : muskCan(p, 'tola'), out = pack ? !b : !t, tg = set('tola_g', 6);
  return `<div class="card ${out ? 'out' : ''}">
    <div class="p-head"><div><bdi class="p-name">${esc(p.title)}</bdi>${isDraft(p) ? ' <span class="pill">مشيول من الموقع</span>' : ''}${webPill(p)}</div></div>
    ${pack ? `<div class="hold">يكفي <b>${b}</b> باكدج. بيتحسب لوحده من تولات ${p.pack_from.map((id) => `<bdi>${esc((prod(id)?.title || '').split(' — ').pop())}</bdi>`).join(' و')}.</div>`
    : `<div class="ctrs">
      <div class="ctr"><span>الجرامات</span><div class="n"><b class="tap" data-a="oilfix" data-id="${p.id}" title="دوس واكتب الجرامات اللي عندك">${g1(p.oil_stock_g)}</b></div></div>
      <div class="ctr"><span>يكفي تولة</span><div class="n"><b>${t}</b></div></div>
      <div class="ctr"><span>أو برفان</span><div class="n"><b>${b}</b></div></div></div>
      <div class="oil"><span>التولة ${g1(tg)} جم · البرفان ${g1(p.oil_g || 15)} جم</span></div>
      <div class="row"><button class="btn sm primary" data-a="oilfix" data-id="${p.id}">اكتب الجرامات</button><button class="btn sm" data-a="oilbuy" data-id="${p.id}">اشترينا مسك (مصروف)</button></div>`}
    ${webRow(p)}
    <div class="muted">الشهر ده اتباع: ${pack ? `${sold.bottle} باكدج` : `${sold.tola || 0} تولة و${sold.bottle} برفان`}</div>
  </div>`;
}
function stockCard(p, sold) {
  if (byG(p)) return muskCard(p, sold);
  const g = p.oil_g ?? 15, can = Math.max(0, Math.floor((p.oil_stock_g || 0) / g));
  const cls = p.have === 0 ? 'out' : p.have <= lowAlert() ? 'low' : '';
  const open = S.open === p.id;
  const cb = cost(p, 'bottle'), ct = cost(p, 'tester');
  const pr = project(p), pb = pSold(p.id, 'bottle'), pt = pSold(p.id, 'tester');
  const haveTxt = pr.have !== p.have ? `<s>${p.have}</s> <span class="pend">${pr.have}</span>` : p.have;
  const oilTxt = Math.abs(pr.oil - (+p.oil_stock_g || 0)) > 0.01 ? `<s>${g1(p.oil_stock_g)}</s> <span class="pend">${g1(pr.oil)}</span>` : g1(p.oil_stock_g);
  return `<div class="card ${cls}${pr.changed ? ' pending' : ''}">
    <div class="p-head" data-a="open" data-id="${p.id}">
      <div><bdi class="p-name">${esc(p.title)}</bdi>${p.bottle_price ? ` <bdi class="p-price">${money(p.bottle_price)}</bdi>` : ''} ${badge(p)} ${p.best_seller ? '<span class="pill gold">الأكثر مبيعًا</span>' : ''}${p.shop_status === 'LOCAL' ? ' <span class="pill">لسه مش على شوبيفاي</span>' : ''}${isDraft(p) ? ' <span class="pill">مشيول من الموقع</span>' : isArchived(p) ? ' <span class="pill">مؤرشف · مش للبيع</span>' : ''}${p.shop_status === 'GONE' ? ' <span class="pill">اتشال من شوبيفاي</span>' : ''}${p.hidden ? ' <span class="pill">مخفي من القايمة</span>' : ''}${webPill(p)}${stockNote(p)}
${p.plan_status ? ` <span class="pill">${esc(p.plan_status)}</span>` : ''}
        ${origOf(p) ? `<div class="p-sub">مستوحى من: <bdi>${esc(origOf(p))}</bdi></div>` : ''}${p.tracked ? '<div class="p-sub">متتبع</div>' : ''}</div>
      <span class="muted">${open ? '▴' : '▾'}</span>
    </div>
    <div class="ctrs">
      <div class="ctr"><span>عندنا</span><div class="n">
        <button data-a="have" data-id="${p.id}" data-d="-1" aria-label="ناقص">−</button>
        <b class="tap" data-a="sethave" data-id="${p.id}" title="دوس هنا عشان تزوّد أو تنقّص أكتر من واحدة مرة واحدة">${haveTxt}</b>
        <button class="plus" data-a="have" data-id="${p.id}" data-d="1" aria-label="زيادة">+</button></div></div>
      <div class="ctr"><span>اتباع زجاجة</span><div class="n"><button data-a="unsell" data-id="${p.id}" data-k="bottle" aria-label="ناقص بيعة زجاجة"${pb ? '' : ' class="dim"'}>−</button><b>${sold.bottle}${pb ? ` <span class="pend">+${pb}</span>` : ''}</b><button class="plus" data-a="sell" data-id="${p.id}" data-k="bottle" aria-label="اتباع زجاجة">+</button></div></div>
      <div class="ctr"><span>اتباع تستر</span><div class="n"><button data-a="unsell" data-id="${p.id}" data-k="tester" aria-label="ناقص بيعة تستر"${pt ? '' : ' class="dim"'}>−</button><b>${sold.tester}${pt ? ` <span class="pend">+${pt}</span>` : ''}</b><button class="plus" data-a="sell" data-id="${p.id}" data-k="tester" aria-label="اتباع تستر">+</button></div></div>
    </div>
    ${holds(p.id).length ? `<div class="hold">عند: ${holds(p.id).map(([e, q]) => `<button class="chip" data-a="holder" data-id="${p.id}" data-v="${e}"><bdi>${esc(who(e))}</bdi> <b>${q}</b></button>`).join('')}</div>` : ''}
    <div class="oil" data-a="oil" data-id="${p.id}">${oilCounted(p) ? (+p.oil_stock_g < -0.5 ? `<span class="neg"><b>ناقص فاتورة ${g1(-p.oil_stock_g)} جم زيت</b></span>` : `<span>الزيت: <b>${oilTxt} جم</b> ← يكفي <b>${can}</b> زجاجة</span>`) : '<span>الزيت: <b>لسه مااتوزنش</b></span>'}<span>${g} جم للزجاجة ✎</span></div>
    ${webRow(p)}
    ${open ? `<div class="more">
      <div class="g">
        <label>جرامات الزيت في الزجاجة<input type="number" step="0.5" min="0" data-f="oil_g" data-id="${p.id}" value="${p.oil_g ?? ''}"></label>
        <label>سعر جرام الزيت<input type="number" step="0.1" min="0" data-f="oil_price" data-id="${p.id}" value="${p.oil_price ?? ''}"></label>
      </div>
      <div class="muted">الزجاجة: سعر ${money(p.bottle_price)} · تكلفة ${money(cb)} · ربح ${money(p.bottle_price - cb)}<br>
        التستر: سعر ${money(p.tester_price)} · تكلفة ${money(ct)} · ربح ${money(p.tester_price - ct)}</div>
      <div class="row"><span class="muted grow">الشهر ده: ${sold.bottle} زجاجة و${sold.tester} تستر${p.shop_qty != null ? ' · على Shopify: ' + p.shop_qty : ''}</span>
        <button class="btn sm" data-a="hide" data-id="${p.id}">${p.hidden ? 'إظهار' : 'إخفاء من القايمة'}</button>${/يختف/.test(p.plan_status || '') ? '<span class="muted"> (مخفي من الشيت: غيّر الحالة في الشيت عشان يظهر)</span>' : ''}</div>
    </div>` : ''}
  </div>`;
}

// ---------- الأوردرات ----------
// تليفون العميل: رقم ظاهر + اتصال + واتساب (الرقم المصري 01x بيتحول لـ 201x)
function phoneBits(o) {
  const ph = o.phone, raw = String(ph || '').replace(/[^0-9+]/g, '');
  if (!raw) return ['quick', 'hand', 'cost_out'].includes(o.source) ? '' : ' · <span class="muted">مفيش رقم</span>';
  const wa = raw.replace(/^\+/, '').replace(/^0(?=1)/, '20');
  return ` · <bdi dir="ltr" class="o-phn">${esc(ph)}</bdi> <a class="o-ic" href="tel:${raw}" title="اتصال">📞</a><a class="o-ic" href="https://wa.me/${wa}" target="_blank" rel="noopener" title="واتساب">💬</a>`;
}
// المسك في الأوردر: اتخصم كام جرام، ومن أنهي مسك لو باكدج
function muskLines(o) {
  return o.items.filter((i) => i.kind !== 'tester' && byG(prod(i.product_id)) && i.grams).map((i) => {
    const p = prod(i.product_id), tg = set('tola_g', 6);
    if (!isPack(p)) return `<div class="row o-hold"><span class="muted grow">اتخصم من <bdi>${esc(p.title)}</bdi></span><b>${g1(Object.values(i.grams).reduce((a, x) => a + +x, 0))} جم</b></div>`;
    const [a, b] = p.pack_from, tot = i.qty * (p.pack_tolas || 3), cur = Math.round((+i.grams[a] || 0) / tg);
    const nm = (id) => esc((prod(id)?.title || '').split(' — ').pop());
    return `<div class="row o-hold"><span class="muted grow">الباكدج فيه إيه؟ (شوف ملاحظة العميل)</span>
      <select data-pmix="${i.id}" aria-label="نوع المسك في الباكدج" style="width:auto">${Array.from({ length: tot + 1 }, (_, n) => `<option value="${n}" ${n === cur ? 'selected' : ''}>${[n ? n + ' ' + nm(a) : '', tot - n ? (tot - n) + ' ' + nm(b) : ''].filter(Boolean).join(' + ')}</option>`).join('')}</select></div>${o.note ? `<p class="muted" style="margin:0">ملاحظة العميل: ${esc(o.note)}</p>` : ''}`;
  }).join('');
}
const paidSeg = (yes, a, id = '') => `<div class="seg"><button type="button" class="${yes ? 'on delivered' : ''}" aria-pressed="${yes}" data-a="${a}" data-id="${id}" data-v="1">اتحصلت</button><button type="button" class="${yes ? '' : 'on sent'}" aria-pressed="${!yes}" data-a="${a}" data-id="${id}" data-v="0">لسه ماتحصلتش</button></div>`;
function orderCard(o) {
  const items = o.items.map((i) => { const p = prod(i.product_id); const gift = i.kind === 'tester' && +i.unit_price === 0;
    return `<div class="oi"><span class="oq">${i.qty}×</span><bdi class="on">${esc(p?.title || i.title || '؟')}</bdi>${i.kind !== 'bottle' ? ` <span class="pill">${KIND_AR[i.kind] || i.kind}</span>` : ''}${gift ? ' <span class="pill gold">هدية</span>' : ''}${nameTag(p)}${og(p)}</div>`; }).join('');
  const ps = pStatus(o.id);
  const w = WAIT(o);
  const seg = (o.status === 'sent' ? `<button class="${w ? 'on wait' : ''}" data-a="toship" data-id="${o.id}" data-v="1">لسه هيتشحن</button>` : '') + ['sent', 'delivered', 'refused', 'cancelled'].map((s) => `<button class="${o.status === s && !(w && s === 'sent') ? 'on ' + s : ''}${ps === s ? ' pon' : ''}" data-a="${w && s === 'sent' ? 'toship' : 'status'}" data-id="${o.id}" data-v="${w && s === 'sent' ? '0' : s}">${STATUS[s]}</button>`).join('');
  return `<div class="card${ps ? ' pending' : ''}">
    <div class="o-top"><span><b>${esc(o.number || '#' + o.id)}</b> <span class="pill">${SOURCE[o.source] || esc(o.source)}</span> ${o.free_shipping ? '<span class="pill gold">شحن مجاني</span>' : ''}</span>
      <span class="muted">${dfmt.format(new Date(o.created_at))}${sentAge(o)}</span></div>
    ${/^⚠️/.test(o.note || '') ? `<p class="err" role="alert"><b>${esc(o.note)}</b></p>` : ''}
    <div class="o-items">${items || '<span class="muted">مفيش منتجات</span>'}</div>
    ${muskLines(o)}${o.items.filter((i) => i.kind === 'bottle' && i.product_id && !byG(prod(i.product_id))).map((i) => `<div class="row o-hold"><span class="muted grow">${esc(prod(i.product_id)?.title || i.title)}${nameTag(prod(i.product_id))} ×${i.qty} ${o.status === 'sent' || o.status === 'delivered' ? 'اتسحبت' : 'هتتسحب'} من عند</span>
      <select data-hitem="${i.id}" style="width:auto">${i.holder ? '' : '<option value="">مين؟</option>'}${people().map((e) => `<option value="${e}" ${e === i.holder ? 'selected' : ''}>${esc(who(e))}${S.hold?.[i.product_id]?.[e] ? ' (عنده ' + S.hold[i.product_id][e] + ')' : ''}</option>`).join('')}</select></div>`).join('')}
    <div class="row o-cust"><span class="grow">${([o.customer ? '<b>' + esc(o.customer) + '</b>' : '', esc(o.city || '')].filter(Boolean).join(' · ') + phoneBits(o)).replace(/^ · /, '')}</span><b>${money(o.total)}</b></div>
    <div class="row o-ship"><span class="muted">شحن علينا</span><b>${o.shipping_cost == null ? '—' : money(o.shipping_cost)}</b><span class="muted">${({ zone: 'حسب المحافظة', none: 'بدون شحن', manual: 'مبلغ يدوي' })[shipModeOf(o)]}${o.shipping_cost == null ? ' · لسه ماتحددش' : ''}</span><span class="grow"></span><button class="btn sm" data-a="shipedit" data-id="${o.id}">تعديل</button></div>
    ${o.status === 'delivered' && !ps ? `<div class="row o-paid"><span class="muted grow">الفلوس${OWED(o) ? ' <b class="neg">' + money(o.total) + ' لسه برّه</b>' : ''}</span>${paidSeg(!OWED(o), 'paid', o.id)}</div>` : ''}
    ${profitRows(o)}
    <div class="row"><div class="seg">${seg}</div>${o.status === 'cancelled' && o.source === 'shopify' ? '<span class="pill">اتلغى من Shopify</span>' : ''}
      <span class="grow"></span><button class="btn sm" data-a="editorder" data-id="${o.id}">تعديل الأوردر</button><button class="btn sm danger" data-a="delorder" data-id="${o.id}" title="مسح الأوردر">مسح</button></div>
  </div>`;
}
// الخصم والتكلفة والمكسب في كارت الأوردر
function profitRows(o) {
  if (isCostOut(o)) return '';
  const extra = +o.extra_discount || 0, offer = Math.max(0, (+o.discount || 0) - extra);
  const disc = offer || extra ? `<div class="row o-disc"><span class="muted grow">الخصم: ${[offer ? 'عرض ' + fmt(offer) : '', extra ? '<b class="gold-t">إضافي ' + fmt(extra) + '</b>' : ''].filter(Boolean).join(' + ')}</span><b>−${money(offer + extra)}</b></div>` : '';
  const up = +o.discount < 0 ? `<div class="row o-disc"><span class="muted grow">سعر خاص أعلى من العادي</span><b>+${money(-o.discount)}</b></div>` : '';
  if (o.status === 'cancelled') return disc + '<div class="row o-pr"><span class="muted grow">اتلغى: الزجاجات رجعت، ومفيش مكسب ولا تكلفة</span></div>';
  const m = orderMoney(o);
  if (o.status === 'refused') return disc + `<div class="row o-pr"><span class="muted grow">رفض: الزجاجات رجعت، بس الشحن اتدفع${o.shipping_cost == null ? ' (لسه ماتسجلش)' : ''}</span><b class="neg">${money(m.profit)}</b></div>`;
  const parts = ['بضاعة ' + fmt(m.goods), 'تغليف ' + fmt(m.pack)];
  if (m.ship > 0) parts.push('شحن ' + fmt(m.ship)); else if (m.ship < 0) parts.push('العميل دفع شحن زيادة ' + fmt(-m.ship));
  const pct = m.sales > 0 ? Math.round(m.profit / m.sales * 100) + '%' : '';
  return disc + up + `<div class="o-pr"><div class="row"><span class="muted grow">التكلفة: ${parts.join(' + ')}</span><b>${money(m.cost)}</b></div>
    <div class="row"><span class="grow"><b>المكسب</b>${WAIT(o) ? ' <span class="muted">(مش محسوب لحد ما يتشحن)</span>' : o.status === 'sent' ? ' <span class="muted">(لما يستلم)</span>' : ''}</span><span class="muted">${pct}</span><b class="${m.profit < 0 ? 'neg' : 'pos'}">${money(m.profit)}</b></div></div>`;
}
// أوردر اتبعت: بقاله كام يوم؟ لو عدّى LATE_DAYS ولسه مااستلمش = متأخر
const LATE_DAYS = 5;
const daysOut = (o) => Math.floor((Date.now() - new Date(o.created_at).getTime()) / 86400000);
const sentAge = (o) => {
  if (o.status !== 'sent') return '';
  const d = daysOut(o), t = d === 0 ? 'النهارده' : d === 1 ? 'من يوم' : d === 2 ? 'من يومين' : `من ${d} أيام`;
  if (WAIT(o)) return d >= 2 ? ` · <span class="pill warn">مستني الشحن ${t}</span>` : ` · مستني الشحن ${t}`;
  return d >= LATE_DAYS ? ` · <span class="pill warn">اتبعت ${t} · متأخر</span>` : ` · اتبعت ${t}`;
};
const OWED = (o) => o.status === 'delivered' && o.collected === false; // استلم والفلوس لسه ماتحصلتش
const owedLine = (l) => { const n = [...new Set(l.map((o) => o.customer || o.number || '#' + o.id))]; return n.slice(0, 3).map((x) => `<bdi>${esc(x)}</bdi>`).join('، ') + (n.length > 3 ? ` و${n.length - 3} كمان` : ''); };
const oIs = (o, k) => (k === 'owed' ? OWED(o) : k === 'wait' ? WAIT(o) : k === 'sent' ? o.status === 'sent' && !WAIT(o) : o.status === k);
function vOrders() {
  const months = [...new Set(S.orders.map((o) => mKey(o.created_at)))];
  const inMonth = S.omonth === 'all' ? S.orders : S.orders.filter((o) => mKey(o.created_at) === S.omonth);
  let list = S.ofilter === 'all' ? inMonth : inMonth.filter((o) => oIs(o, S.ofilter));
  if (S.ofilter === 'sent') list = list.slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); // الأقدم فوق عشان تتابعه
  const sm = list.reduce((a, o) => { if (WAIT(o) && S.ofilter !== 'wait') return a; const m = orderMoney(o); a.sales += m.sales; a.cost += m.cost; a.profit += m.profit; return a; }, { sales: 0, cost: 0, profit: 0 });
  const sumCard = sm.sales || sm.cost ? `<div class="metrics o-sum">
    <div class="m"><p>المبيعات</p><b>${money(sm.sales)}</b><small>بعد الخصم</small></div>
    <div class="m"><p>التكلفة</p><b>${money(sm.cost)}</b><small>بضاعة + تغليف + شحن</small></div>
    <div class="m"><p>المكسب</p><b class="${sm.profit < 0 ? 'neg' : 'pos'}">${money(sm.profit)}</b><small>${sm.sales > 0 ? Math.round(sm.profit / sm.sales * 100) + '% من المبيعات' : ''}</small></div>
  </div>` : '';
  const chip = (k, t) => `<button class="chip ${S.ofilter === k ? 'on' : ''}" data-a="ofilter" data-v="${k}">${t} <span class="muted">${k === 'all' ? inMonth.length : inMonth.filter((o) => oIs(o, k)).length}</span></button>`;
  const late = inMonth.filter((o) => o.status === 'sent' && !WAIT(o) && daysOut(o) >= LATE_DAYS).length;
  return `<div class="row"><button class="btn primary" data-a="neworder">+ أوردر من برّه</button><span class="grow"></span>
    <select id="omonth" style="width:auto"><option value="all">كل الشهور</option>${months.map((k) => `<option value="${k}" ${S.omonth === k ? 'selected' : ''}>${mfmt.format(mDate(k))}</option>`).join('')}</select></div>
  <div class="chips" style="margin-bottom:10px">${chip('all', 'الكل')}${chip('wait', 'لسه هيتشحن')}${chip('sent', 'اتبعت')}${chip('delivered', 'استلم')}${chip('refused', 'رفض')}${chip('cancelled', 'اتلغى')}${S.ofilter === 'owed' || inMonth.some(OWED) ? chip('owed', 'فلوسه لسه') : ''}</div>
  ${late && S.ofilter !== 'sent' ? `<div class="card low" style="margin-bottom:10px"><b>${late} أوردر اتبعت من ${LATE_DAYS} أيام أو أكتر ولسه مااستلمش.</b> <a href="#" data-a="ofilter" data-v="sent">شوفهم</a> وكلّم الشحن أو العميل.</div>` : ''}
  ${S.ofilter === 'sent' && list.length ? '<p class="muted" style="margin:0 0 8px">الأقدم فوق. أول ما العميل يستلم دوس "استلم"، ولو رفض دوس "رفض".</p>' : ''}
  ${sumCard}
  ${list.length ? list.map(orderCard).join('') : '<div class="empty">مفيش أوردرات هنا. أوردرات الموقع بتنزل لوحدها، والباقي سجّله بـ "+ أوردر من برّه".</div>'}`;
}
// «إيد بإيد» و«خرج بسعر التكلفة» = مفيش شحن، فالحالة تروح «استلم» على طول (زي البيع السريع)
const INSTANT = new Set(['hand', 'cost_out']);
const handStatus = (source, current, wasInstant) => (INSTANT.has(source) ? 'delivered' : wasInstant ? 'sent' : current);
// المتاح فعلاً دلوقتي: المخزون ناقص اللي اتباع ولسه مااتخصمش من شوبيفاي
const availOf = (p, kind = 'bottle') => (!p ? 0 : byG(p) ? muskCan(p, kind) : Math.max(0, project(p).have));
// اختيار العطر بالكتابة: بيدوّر عربي وإنجليزي، وبيوري اللي مش للبيع بلافتة
function pkLabel(p) {
  const base = esc(p.title) + (origOf(p) ? ' — ' + esc(origOf(p)) : '');
  if (isDraft(p)) return base + ' <span class="pk-tag">(مشيول من الموقع)</span>';
  if (isArchived(p)) return base + ' <span class="pk-tag">(مؤرشف - مش للبيع)</span>';
  if (p.shop_status === 'GONE') return base + ' <span class="pk-tag">(اتشال من شوبيفاي)</span>';
  if (isOff(p)) return base + ' <span class="pk-tag">(مخفي من القايمة)</span>';
  return base;
}
// لافتة حالة العطر جنب اسمه في أي سطر بيع مسجل
function nameTag(p) {
  if (!p) return '';
  if (isDraft(p)) return ' <span class="pill">مشيول من الموقع</span>';
  if (isArchived(p)) return ' <span class="pill">مؤرشف · مش للبيع</span>';
  if (p.shop_status === 'GONE') return ' <span class="pill">اتشال من شوبيفاي</span>';
  if (isOff(p)) return ' <span class="pill">مخفي من القايمة</span>';
  return '';
}
function pkFilter(row, term) {
  const list = row.querySelector('.pk-list'), sel = row.querySelector('[data-i=p]');
  const t = String(term || '').trim().toLowerCase();
  if (!t) { sel.value = ''; list.hidden = true; list.innerHTML = ''; return; }
  const hits = S.products.filter((p) => qMatch(t, p.title + ' ' + (p.original || '') + ' ' + (p.handle || ''))).slice(0, 30);
  list.innerHTML = hits.length
    ? hits.map((p) => { const a = availOf(p, isMusk(p) ? 'tola' : 'bottle'); return `<button type="button" class="pk-item" data-a="pkpick" data-id="${p.id}">${pkLabel(p)} <span class="pk-have">${a > 0 ? (isMusk(p) ? `· ${a} تولة أو ${muskCan(p)} برفان` : '· المتاح ' + a) : '· خلص'}</span></button>`; }).join('')
    : '<div class="pk-empty">مفيش عطر بالاسم ده</div>';
  list.hidden = false;
}
function orderForm(edit = null) {
  const opts = S.products.map((p) => `<option value="${p.id}">${optName(p)}</option>`).join('');
  const row = `<div class="item-row"><div class="pk"><input data-i="pq" type="search" placeholder="اكتب اسم العطر…" autocomplete="off" aria-label="العطر"><div class="pk-list" hidden></div><div class="pk-avail" hidden></div><select data-i="p" class="pk-sel"><option value=""></option>${opts}</select></div>
    <select data-i="k"><option value="bottle">زجاجة</option><option value="tester">تستر</option><option value="tola">تولة 6 مل</option></select>
    <input data-i="q" type="number" min="1" value="1" aria-label="العدد">
    <input data-i="u" type="number" min="0" placeholder="السعر" aria-label="السعر">
    <button type="button" data-a="rmrow" aria-label="شيل">×</button></div>`;
  const govs = GOVS.map(([v, ar]) => `<option value="${v}">${ar} · شحن ${zoneCost(v)} ج</option>`).join('');
  openModal(`<h3>${edit ? 'تعديل أوردر ' + esc(edit.number || '#' + edit.id) : 'أوردر من برّه'}</h3><form class="form" id="oform"${edit ? ` data-id="${edit.id}"` : ''}>
    <label>جه منين<select name="source"><option value="whatsapp">واتساب</option><option value="instagram">إنستجرام</option><option value="facebook">فيسبوك</option><option value="hand">إيد بإيد</option><option value="cost_out">خرج بسعر التكلفة (اللي واخده من الشركاء)</option><option value="other">تاني</option>${edit && edit.source === 'shopify' ? '<option value="shopify">الموقع</option>' : edit && edit.source === 'quick' ? '<option value="quick">بيع سريع</option>' : ''}</select></label>
    <div><div class="muted">المنتجات (السعر بيتملي لوحده)</div><div id="irows">${row}</div>
      <button type="button" class="btn add-row" data-a="addrow">+ زوّد منتج</button></div>
    <div id="offerLine" class="offer-line"></div>
    <div class="extra-disc"><label class="grow">🎁 خصم إضافي (لحبايبنا) <span class="muted">فوق خصم العرض</span><input name="extra" type="number" min="0" step="any" value="0" inputmode="decimal"></label>
      <label>بـ<select name="extra_unit"><option value="egp">جنيه</option><option value="pct">%</option></select></label></div>
    <label id="giftBox" class="gift-box" hidden>🎁 التستر الهدية: اختار الريحة<select name="gift"><option value="">لسه العميل ماختارش</option>${S.products.filter((p) => !isOff(p)).map((p) => `<option value="${p.id}">${optName(p)}</option>`).join('')}</select></label>
    <label>المحافظة<select name="city"><option value="">اختار المحافظة…</option>${govs}</select></label>
    <div class="row"><label class="grow">اسم العميل<input name="customer"></label><label class="grow">التليفون<input name="phone" type="tel" dir="ltr"></label></div>
    <details class="more-opts"><summary>تفاصيل أكتر (الحالة، خصم العرض، ملاحظة)</summary>
      <label>الحالة<select name="status"><option value="wait">لسه هيتشحن</option><option value="sent" selected>اتبعت</option><option value="delivered">استلم</option>${edit ? '<option value="refused">رفض</option><option value="cancelled">اتلغى</option>' : ''}</select></label>
      <label>خصم العرض (ج) <span class="muted">بيتحسب لوحده من سلم العروض</span><input name="discount" type="number" step="any" value="0"></label>
      <label>ملاحظة<input name="note"></label>
    </details>
    <div class="row"><b id="osum" class="grow"></b><button type="button" class="btn" data-a="close">إلغاء</button><button class="btn primary" type="submit">حفظ</button></div>
    <p class="err" id="oerr"></p></form>`);
  S._row = row;
  if (edit) fillOrderForm(edit);
  calcForm();
}
// المحافظة من نص الأوردر (أوردرات الموقع بتيجي "مدينة · محافظة")
function govOf(city) {
  const c = normCity(city); if (!c) return '';
  const hit = GOVS.find(([v, ar]) => c === normCity(v) || c === normCity(ar))
    || GOVS.find(([v, ar]) => c.split(' · ').some((x) => x === normCity(v) || x === normCity(ar)))
    || GOVS.find(([v, ar]) => c.includes(normCity(v)) || c.includes(normCity(ar)));
  return hit ? hit[0] : '';
}
function fillOrderForm(o) {
  const f = $('#oform'), fe = f.elements;
  fe.source.value = o.source; if (INSTANT.has(o.source)) f.dataset.wasHand = '1';
  fe.status.value = WAIT(o) ? 'wait' : o.status;
  fe.customer.value = o.customer || ''; fe.phone.value = o.phone || '';
  const g = govOf(o.city);
  if (!g && o.city) fe.city.insertAdjacentHTML('beforeend', `<option value="${esc(o.city)}">${esc(o.city)}</option>`);
  fe.city.value = g || o.city || '';
  const ex = +o.extra_discount || 0;
  fe.discount.value = (+o.discount || 0) - ex; fe.extra.value = ex; fe.extra_unit.value = 'egp';
  if (ex || +o.discount < 0 || /^سعر خاص/.test(o.note || '')) fe.discount.dataset.touched = '1'; // خصم العرض يفضل زي ما اتسجل
  fe.note.value = o.note || '';
  const rows = $('#irows'); rows.innerHTML = '';
  const giftIt = o.items.find((i) => i.kind === 'tester' && +i.unit_price === 0);
  if (giftIt && giftIt.product_id) fe.gift.value = giftIt.product_id;
  if (o.source === 'shopify') fe.discount.dataset.touched = '1';
  for (const it of o.items) {
    if (it === giftIt) continue;
    rows.insertAdjacentHTML('beforeend', S._row);
    const r = rows.lastElementChild, p = prod(it.product_id);
    r.querySelector('[data-i=p]').value = it.product_id || '';
    r.querySelector('[data-i=pq]').value = p ? p.title : (it.title || '');
    r.querySelector('[data-i=k]').value = it.kind;
    r.querySelector('[data-i=q]').value = it.qty;
    const u = r.querySelector('[data-i=u]'); u.value = +it.unit_price; u.dataset.touched = '1';
  }
  if (!rows.children.length) rows.insertAdjacentHTML('beforeend', S._row);
  if (o.discount || o.note || o.status !== 'sent') f.querySelector('.more-opts').open = true;
}
// الشحن بيتحسب لوحده: العميل بيدفع سعر المحافظة لحد ما الأوردر يوصل للشحن المجاني، وتكلفته علينا = سعر المحافظة. إيد بإيد = مفيش شحن.
// أوردرات الموقع بتفضل على أرقام شوبيفاي، والشحن اللي اتعدّل بإيد بيفضل زي ما هو طول ما المحافظة ماتغيرتش.
// سلم العروض زي شوبيفاي: بيتحسب على زجاجات الـ50 مل بس
// 2 = شحن مجاني (من 1298) · 3 = خصم 10% · 4 = خصم 15% + تستر هدية · 5 وأكتر = خصم 20% + تستر هدية
function offerOf(n) { return n >= 5 ? { pct: 20, gift: true } : n === 4 ? { pct: 15, gift: true } : n === 3 ? { pct: 10, gift: false } : { pct: 0, gift: false }; }
// إيد بإيد مفيش شحن، فالزجاجتين بياخدوا خصم بدل الشحن المجاني (النسبة من الإعدادات)
const handTwo = () => set('hand_two_pct', 5);
const handOffer = (n) => (n === 2 ? { pct: handTwo(), gift: false } : offerOf(n));
const offerAmt = (sub, pct, hand) => (hand ? Math.round(sub * pct / 100) : Math.round(sub * pct) / 100);
const nextOffer = (n) => (n === 1 && handTwo() > 0 ? `زجاجة كمان = خصم ${handTwo()}%` : n < 3 ? (3 - n === 1 ? 'زجاجة' : 'زجاجتين') + ' كمان = خصم 10%' : n === 3 ? 'زجاجة كمان = خصم 15% + تستر هدية' : n === 4 ? 'زجاجة كمان = خصم 20% + تستر هدية' : '');
function formBottles(f) {
  let n = 0, sub = 0; const hand = f.elements.source.value === 'hand';
  f.querySelectorAll('.item-row').forEach((r) => {
    if (!r.querySelector('[data-i=p]').value || r.querySelector('[data-i=k]').value !== 'bottle') return;
    if (hand && isPack(prod(r.querySelector('[data-i=p]').value))) return; // باكدج التولات بره العروض
    const q = +r.querySelector('[data-i=q]').value || 0; n += q; sub += q * (+r.querySelector('[data-i=u]').value || 0);
  });
  return { n, sub };
}
function autoShip(f, sub) {
  const fe = f.elements, src = fe.source.value, city = fe.city.value, disc = +fe.discount.value || 0;
  const old = f.dataset.id ? S.orders.find((x) => x.id === +f.dataset.id) : null;
  if (old && old.source === 'shopify') return { paid: +old.shipping_paid || 0, free: !!old.free_shipping, cost: old.shipping_cost };
  if (INSTANT.has(src)) return { paid: 0, free: false, cost: 0 };
  const z = zoneCost(city), free = sub - disc >= set('free_ship_from', 1298);
  const cost = old && old.city === city && old.shipping_cost != null ? +old.shipping_cost : z;
  return { paid: free || z == null ? 0 : z, free, cost };
}
function calcForm() {
  const f = $('#oform'); if (!f) return;
  const atCost = f.elements.source ? f.elements.source.value === 'cost_out' : false; // خرج بسعر التكلفة: السعر = التكلفة
  let sub = 0;
  f.querySelectorAll('.item-row').forEach((r) => {
    const p = prod(r.querySelector('[data-i=p]').value), ks = r.querySelector('[data-i=k]');
    // التولة للمسكات بس (اللي ليها تولة 6 مل على Shopify)
    const to = ks.querySelector('option[value=tola]'); if (to) { to.hidden = to.disabled = !(p && p.tola_variant); if (to.disabled && ks.value === 'tola') ks.value = 'bottle'; }
    const k = ks.value;
    const u = r.querySelector('[data-i=u]');
    if (p && !u.dataset.touched) u.value = atCost ? Math.round(cost(p, k)) : priceOf(p, k);
    sub += (+u.value || 0) * (+r.querySelector('[data-i=q]').value || 0);
  });
  // العرض: الخصم بيتملي لوحده (لو ماكتبتش رقم بإيدك)، والتستر الهدية من 4 زجاجات
  const b = formBottles(f), hand = f.elements.source.value === 'hand', of = atCost ? offerOf(0) : hand ? handOffer(b.n) : offerOf(b.n), dEl = f.elements.discount;
  if (!dEl.dataset.touched) dEl.value = offerAmt(b.sub, of.pct, hand);
  const ob = $('#offerLine');
  if (ob) {
    const next = hand ? nextOffer(b.n) : b.n < 3 ? (3 - b.n === 1 ? 'زجاجة' : 'زجاجتين') + ' كمان = خصم 10%' : b.n === 3 ? 'زجاجة كمان = خصم 15% + تستر هدية' : b.n === 4 ? 'زجاجة كمان = خصم 20%' : '';
    ob.innerHTML = atCost || !b.n ? '' : of.pct ? `<b>العرض: خصم ${of.pct}%${of.gift ? ' + تستر هدية' : ''}</b> · ${b.n} زجاجة${next ? ' · <span class="muted">' + next + '</span>' : ''}` : `<span class="muted">${b.n} زجاجة · ${next}</span>`;
    $('#giftBox').hidden = !of.gift;
  }
  const sh = autoShip(f, sub);
  const offer = +f.elements.discount.value || 0, extra = extraAmt(f, sub - offer);
  const total = sub - offer - extra + sh.paid;
  // المكسب المتوقع: البيعة − تكلفة البضاعة − التغليف − الشحن اللي علينا
  let goods = 0;
  f.querySelectorAll('.item-row').forEach((r) => { const p = prod(r.querySelector('[data-i=p]').value); if (p) goods += cost(p, r.querySelector('[data-i=k]').value) * (+r.querySelector('[data-i=q]').value || 0); });
  const gp = prod(f.elements.gift?.value); if (gp && !$('#giftBox').hidden) goods += cost(gp, 'tester');
  const profit = sub - offer - extra - goods - set('order_pack', 2) - ((+sh.cost || 0) - sh.paid);
  $('#osum').innerHTML = atCost ? 'قيمة التكلفة (مش بيعة): ' + money(total)
    : 'الإجمالي: ' + money(total) + (INSTANT.has(f.elements.source.value) ? '' : sh.free ? ' (شحن مجاني)' : sh.paid ? ` (منها شحن ${fmt(sh.paid)})` : '')
      + (extra ? ` <span class="muted">· خصم إضافي ${fmt(extra)}</span>` : '')
      + (goods ? `<br><small>التكلفة ${money(goods + set('order_pack', 2) + (+sh.cost || 0) - sh.paid)} · المكسب <span class="${profit < 0 ? 'neg' : 'pos'}">${money(profit)}</span></small>` : '');
}
// الخصم الإضافي بالجنيه (لو بالنسبة: من المبلغ بعد خصم العرض)، ومايعديش المبلغ نفسه
function extraAmt(f, base) {
  const v = +f.elements.extra?.value || 0; if (v <= 0) return 0;
  const n = f.elements.extra_unit?.value === 'pct' ? Math.round(base * Math.min(v, 100) / 100) : v;
  return Math.max(0, Math.min(n, base));
}

// =====================================================================
// تاب البيع: واقف قدام الزبون. الأسعار والعروض قدامك، ومفيش هنا أي تكلفة أو مكسب
// =====================================================================
// رجالي/حريمي زي الموقع. أي عطر مش مكتوب هنا بيظهر في الاتنين
const MEN = new Set(["15504593322135", "15504594665623", "15504594600087", "15504594698391", "15504594731159", "15504609542295", "15504609607831", "15504698212503", "15522796011671", "15522796109975", "15522796503191", "15523303293079", "15573318467735", "15579333165207", "15579427012759", "15579447230615", "15579479343255"]);
const WOMEN = new Set(["15504593453207", "15504593485975", "15504594534551", "15504594567319", "15504595124375", "15504698146967", "15504698179735", "15504698278039", "15504698409111", "15522796044439", "15522796142743"]);
const genderOf = (p) => (byG(p) ? 'musk' : MEN.has(p.id) ? 'm' : WOMEN.has(p.id) ? 'w' : 'u');
const GENDER_AR = { m: 'رجالي', w: 'حريمي', u: 'للجنسين', musk: 'مسك' };
const newSale = () => ({ lines: [], gift: '', extra: '', unit: 'egp', special: '', mode: 'normal', paid: '1', customer: '', phone: '' });
S.sale = newSale(); S.sq = ''; S.sfilter = 'all';
const saleKey = () => 'yafSale:' + myEmail();
function keepSale() { try { if (S.sale.lines.length) localStorage.setItem(saleKey(), JSON.stringify({ at: Date.now(), sale: S.sale })); else localStorage.removeItem(saleKey()); } catch (_) {} }
function loadSale() {
  try { const x = JSON.parse(localStorage.getItem(saleKey()) || 'null'); if (x && Date.now() - x.at < 432e5 && Array.isArray(x.sale?.lines)) S.sale = { ...newSale(), ...x.sale, lines: x.sale.lines.filter((l) => prod(l.id)) }; } catch (_) {}
}
const kindsOf = (p) => (isPack(p) ? ['bottle'] : isMusk(p) ? ['tola', 'bottle'] : ['bottle', 'tester']);
const kindName = (p, k) => (isPack(p) ? 'باكدج' : isMusk(p) && k === 'bottle' ? 'برفان 50 مل' : k === 'tola' ? 'تولة 6 مل' : k === 'tester' ? 'تستر 10 مل' : 'زجاجة 50 مل');
const saleQty = (id, k) => S.sale.lines.find((l) => l.id === id && l.k === k)?.n || 0;
// المخزون يكفي السطور دي؟ بيرجع رسالة لو لأ. التستر بيتعمل وقت الطلب فمالوش حد
function saleShort(lines) {
  const tg = set('tola_g', 6), left = {};
  const g = (id) => (left[id] ??= +prod(id)?.oil_stock_g || 0);
  for (const l of lines) {
    const p = prod(l.id); if (!p) return 'فيه عطر مابقاش موجود';
    if (isMusk(p)) { left[p.id] = g(p.id) - l.n * (l.k === 'tola' ? tg : p.oil_g || 15); if (left[p.id] < 0) return `«${p.title}» الجرامات المتاحة ماتكفيش`; }
  }
  for (const l of lines) {
    const p = prod(l.id); if (!isPack(p)) continue;
    let need = l.n * (p.pack_tolas || 3);
    for (const id of p.pack_from) { const t = Math.min(need, Math.max(0, Math.floor(g(id) / tg))); left[id] -= t * tg; need -= t; }
    if (need > 0) return `«${p.title}» المسك المتاح مايكفيش`;
  }
  return '';
}
// الزجاجة طالعة من عند مين؟ h = متسجلة عنده · n = معمولة ومش متسجلة (بتتسجل عنده وقت البيع) · mix = متقسمة بيننا
const needSrc = (l) => l.k === 'bottle' && !byG(prod(l.id));
function srcOf(l) {
  const has = (e) => S.hold?.[l.id]?.[e] || 0, me = myEmail(), all = [me, ...people().filter((e) => e !== me)], nm = (e) => (e === me ? 'معايا أنا' : 'من عند ' + who(e));
  const reg = all.filter((e) => has(e) >= l.n).map((e) => ({ v: 'h:' + e, e, made: 0, t: `${nm(e)} (${e === me ? 'معايا' : 'عنده'} ${has(e)})` }));
  if (!reg.length && all.reduce((a, e) => a + has(e), 0) >= l.n) reg.push({ v: 'mix', e: '', made: 0, t: 'متقسمة بيننا' });
  const fresh = all.filter((e) => has(e) < l.n).map((e) => ({ v: 'n:' + e, e, made: l.n - has(e), t: `${e === me ? 'أنا عملتها' : who(e) + ' عملها'} · سجّل ${l.n - has(e)} جديدة` }));
  const opts = [...reg, ...fresh], want = l.src || '';
  const cur = opts.find((o) => o.v === want) || (want.startsWith('n:') && reg.find((o) => o.e === want.slice(2))) || (!want && reg.find((o) => o.e === me)) || null;
  return { reg, fresh, cur };
}
function srcPick(l) {
  if (!needSrc(l)) return '';
  const { reg, fresh, cur } = srcOf(l), op = (o) => `<option value="${esc(o.v)}"${cur === o ? ' selected' : ''}>${esc(o.t)}</option>`;
  return `<label class="s-src${cur ? '' : ' ask'}"><span>من عند مين؟</span><select data-ssrc="${l.id}"><option value=""${cur ? ' hidden' : ''}>اختار…</option>${reg.length ? `<optgroup label="متسجلة في المخزون">${reg.map(op).join('')}</optgroup>` : ''}${fresh.length ? `<optgroup label="معمولة ومش متسجلة">${fresh.map(op).join('')}</optgroup>` : ''}</select></label>`;
}
function saleWith(id, k, d) {
  const lines = S.sale.lines.map((l) => ({ ...l })), l = lines.find((x) => x.id === id && x.k === k);
  if (l) l.n += d; else if (d > 0) lines.push({ id, k, n: d });
  return lines.filter((x) => x.n > 0);
}
function saleSum() {
  let n = 0, pieces = 0, bsub = 0, sub = 0;
  for (const l of S.sale.lines) {
    const p = prod(l.id), v = l.n * priceOf(p, l.k); pieces += l.n; sub += v;
    if (l.k === 'bottle' && !isPack(p)) { n += l.n; bsub += v; } // العروض على زجاجات الـ50 مل بس
  }
  const of = handOffer(n), offer = offerAmt(bsub, of.pct, true), base = sub - offer;
  const x = S.sale.mode === 'extra' ? Math.max(0, +S.sale.extra || 0) : 0, extra = Math.min(base, S.sale.unit === 'pct' ? Math.round(base * Math.min(x, 100) / 100) : x);
  // سعر خاص: المبلغ اللي اتقبض فعلاً للبيعة كلها. الفرق عن السعر بعد العرض = خصم إضافي (ولو أعلى من السعر بيتسجل زيادة)
  const sp = S.sale.mode === 'special' ? Math.max(0, +S.sale.special || 0) : 0;
  if (sp) return { n, pieces, sub, of, offer: Math.min(offer, sub - sp), extra: Math.max(0, base - sp), total: sp, special: sp, normal: base };
  return { n, pieces, sub, of, offer, extra, total: base - extra, special: 0, normal: base };
}
const ladder = () => [[2, handTwo(), ''], [3, 10, ''], [4, 15, '+ تستر هدية'], [5, 20, '+ تستر هدية']].filter((x) => x[1] > 0);
function offerStrip() {
  const { n } = saleSum();
  return `<div class="s-offers">${ladder().map(([k, pct, t]) => `<div class="${Math.min(n, 5) === k ? 'on' : ''}"><span>${k === 2 ? 'زجاجتين' : k === 5 ? '5 أو أكتر' : k + ' زجاجات'}</span><b>خصم ${pct}%</b><small>${t || '&nbsp;'}</small></div>`).join('')}</div>`;
}
function sellCard(p) {
  const mus = byG(p), none = kindsOf(p).filter((k) => k !== 'tester').every((k) => availOf(p, k) <= 0);
  const mine = S.hold?.[p.id]?.[myEmail()] || 0, a = availOf(p);
  const stock = isPack(p) ? (a > 0 ? `المتاح ${a}` : 'خلص') : isMusk(p) ? (none ? 'خلص' : `المتاح ${availOf(p, 'tola')} تولة أو ${a} برفان`) : a > 0 ? (mine ? `معاك ${mine}${a > mine ? ` · المتاح كله ${a}` : ''}` : 'عند ' + people().filter((e) => S.hold?.[p.id]?.[e] > 0).map((e) => `${esc(who(e))} ${S.hold[p.id][e]}`).join('، ')) : 'لو بعته دوس + وهيتسجل عند الحساب';
  return `<div class="card s-card${none ? ' s-none' : ''}">
    <div class="row"><div class="grow"><bdi class="p-name">${esc(p.title)}</bdi>${!mus && origOf(p) ? `<div class="p-sub">مستوحى من: <bdi>${esc(origOf(p))}</bdi></div>` : ''}</div><span class="pill">${GENDER_AR[genderOf(p)]}</span></div>
    <div class="s-kinds">${kindsOf(p).map((k) => { const q = saleQty(p.id, k), off = k !== 'tester' && byG(p) && availOf(p, k) <= 0; return `<div class="s-kind${q ? ' on' : ''}"><div class="grow"><span>${kindName(p, k).replace(/ \d+ مل/, '')}</span><b>${money(priceOf(p, k))}</b></div>${q ? `<button data-a="sadd" data-id="${p.id}" data-k="${k}" data-d="-1" aria-label="شيل واحدة">−</button><b class="s-q">${q}</b>` : ''}<button class="plus" data-a="sadd" data-id="${p.id}" data-k="${k}" data-d="1" aria-label="زوّد ${kindName(p, k)}"${off ? ' disabled' : ''}>+</button></div>`; }).join('')}</div>
    <div class="p-sub">${stock}</div></div>`;
}
function sellList() {
  const f = S.sfilter, q = S.sq.trim();
  const ok = (p) => { const g = genderOf(p); return f === 'all' || g === f || (g === 'u' && (f === 'm' || f === 'w')); };
  const grp = (p) => (byG(p) ? 2 : (S.hold?.[p.id]?.[myEmail()] || 0) > 0 && availOf(p) > 0 ? 0 : availOf(p) > 0 ? 1 : 3);
  const list = sellable().filter((p) => (q ? qMatch(q, p.title + ' ' + (p.original || '') + ' ' + (p.handle || '')) : ok(p))).sort((a, b) => a.title.localeCompare(b.title));
  const html = ['معاك', 'عند شركائك', 'المسك', 'مش متسجل في المخزون'].map((t, i) => { const l = list.filter((p) => grp(p) === i); return l.length ? `<div class="s-h">${t} <small>${l.length}</small></div>${l.map(sellCard).join('')}` : ''; }).join('');
  return `<div id="sgrid" class="s-grid">${html || '<div class="empty">مفيش عطر بالاسم ده</div>'}</div>`;
}
function vSell() {
  const chip = (k, t) => `<button class="chip ${S.sfilter === k ? 'on' : ''}" data-a="sfilter" data-v="${k}">${t}</button>`;
  return `${offerStrip()}
  <div class="sbar"><input id="sq" type="search" dir="auto" placeholder="اسم العطر أو المستوحى منه…" value="${esc(S.sq)}" autocomplete="off" aria-label="دوّر على عطر">
    <div class="chips">${chip('all', 'الكل')}${chip('m', 'رجالي')}${chip('w', 'حريمي')}${chip('musk', 'مسك')}</div></div>
  ${sellList()}`;
}
function renderSellBar() {
  const bar = $('#sellbar'); if (!bar) return;
  const on = S.view === 'sell' && S.sale.lines.length > 0;
  bar.hidden = !on; document.body.classList.toggle('has-sell', on);
  if (!on) return;
  const s = saleSum(), nx = nextOffer(s.n);
  bar.innerHTML = `<div class="grow"><b>${money(s.total)}</b>${s.sub > s.total ? ` <s>${money(s.sub)}</s>` : ''}<small>${s.pieces} قطعة${s.special ? ' · سعر خاص' : ''}${s.of.pct ? ` · خصم ${s.of.pct}%${s.of.gift ? ' + تستر هدية' : ''}` : ''}${s.n && nx ? `<br>${nx}` : ''}</small></div><button class="btn primary" data-a="scheck">الحساب</button>`;
}
function saleTotals() {
  const s = saleSum();
  if (s.special) return `<div class="row"><span class="grow">السعر العادي${s.normal < s.sub ? ` بعد خصم ${s.of.pct}%` : ''}</span><s>${money(s.normal)}</s></div>
    ${s.total !== s.normal ? `<div class="row"><span class="grow">${s.total < s.normal ? 'أقل من العادي بـ' : 'أعلى من العادي بـ'}</span><span>${money(Math.abs(s.normal - s.total))}</span></div>` : ''}
    <div class="s-total"><span>المطلوب (سعر خاص)</span><b>${money(s.total)}</b></div>`;
  return `<div class="row"><span class="grow">السعر</span><span>${money(s.sub)}</span></div>
    ${s.offer ? `<div class="row pos"><span class="grow">عرض ${s.n} زجاجات (${s.of.pct}%)</span><span>− ${money(s.offer)}</span></div>` : ''}
    ${s.extra ? `<div class="row pos"><span class="grow">خصم إضافي</span><span>− ${money(s.extra)}</span></div>` : ''}
    <div class="s-total"><span>المطلوب</span><b>${money(s.total)}</b></div>`;
}
const doneTxt = () => 'سجّل البيعة · ' + money(saleSum().total);
function openCheckout() {
  if (!S.sale.lines.length) { closeModal(); return; }
  const x = S.sale, s = saleSum(), nx = nextOffer(s.n);
  openModal(`<h3>الحساب</h3><div class="form" id="scheck">
    <div class="s-h">الأزايز</div>
    <div class="card">${x.lines.map((l) => { const p = prod(l.id); return `<div class="s-line"><div class="grow"><bdi>${esc(p.title)}</bdi><div class="p-sub">${kindName(p, l.k)} · ${money(priceOf(p, l.k))}</div></div><button data-a="sadd" data-id="${l.id}" data-k="${l.k}" data-d="-1" aria-label="شيل واحدة">−</button><b class="s-q">${l.n}</b><button class="plus" data-a="sadd" data-id="${l.id}" data-k="${l.k}" data-d="1" aria-label="زوّد واحدة">+</button>${srcPick(l)}</div>`; }).join('')}</div>
    ${s.n && nx ? `<div class="s-next">${nx}</div>` : ''}
    ${s.of.gift ? `<div class="s-h">الهدية</div><label class="gift-box">🎁 تستر ببلاش: اختار الريحة<select data-sx="gift"><option value="">لسه ماختارش</option>${sellable().filter((p) => !byG(p)).map((p) => `<option value="${p.id}"${x.gift === p.id ? ' selected' : ''}>${optName(p)}</option>`).join('')}</select></label>` : ''}
    <div class="s-h">السعر</div>
    <div class="card s-price"><div class="seg kinds">${[['normal', 'السعر العادي'], ['extra', 'خصم إضافي'], ['special', 'سعر خاص']].map(([k, t]) => `<button type="button" class="${x.mode === k ? 'on pick' : ''}" aria-pressed="${x.mode === k}" data-a="smode" data-v="${k}">${t}</button>`).join('')}</div>
      ${x.mode === 'extra' ? `<div class="s-two"><label class="grow">الخصم<input data-sx="extra" type="number" min="0" step="any" inputmode="decimal" placeholder="0" value="${esc(x.extra)}"></label><label>بـ<select data-sx="unit"><option value="egp">جنيه</option><option value="pct"${x.unit === 'pct' ? ' selected' : ''}>%</option></select></label></div>` : ''}
      ${x.mode === 'special' ? `<label>المبلغ كله للبيعة دي<input data-sx="special" type="number" min="0" step="any" inputmode="decimal" placeholder="مثلاً 4000" value="${esc(x.special)}"></label>` : ''}
      <div id="stot">${saleTotals()}</div></div>
    <div class="s-h">الفلوس</div>
    <div class="s-paid">${paidSeg(x.paid !== '0', 'spaid')}</div>
    ${x.paid === '0' ? `<div class="s-two"><label class="grow">مين عليه الفلوس؟<input data-sx="customer" value="${esc(x.customer)}"></label><label class="grow">التليفون<input data-sx="phone" type="tel" dir="ltr" value="${esc(x.phone)}"></label></div>`
    : `<details class="more-opts"${x.customer || x.phone ? ' open' : ''}><summary>اسم الزبون ورقمه (اختياري)</summary>
      <label>الاسم<input data-sx="customer" value="${esc(x.customer)}"></label><label>التليفون<input data-sx="phone" type="tel" dir="ltr" value="${esc(x.phone)}"></label></details>`}
    <p class="err" id="serr" role="alert"></p>
    <div class="row s-foot"><button class="btn danger" data-a="sclear">فضّي</button><button class="btn" data-a="close">رجوع</button><button class="btn primary grow" id="sdone" data-a="sdone">${doneTxt()}</button></div></div>`, false);
}
async function finishSale() {
  if (S.selling) return;
  const x = S.sale, bad = saleShort(x.lines);
  if (bad) { $('#serr').textContent = bad; return; }
  const ask = x.lines.find((l) => needSrc(l) && !srcOf(l).cur);
  if (ask) { $('#serr').textContent = `اختار «${prod(ask.id).title}» من عند مين الأول.`; $(`#scheck [data-ssrc="${ask.id}"]`)?.focus(); return; }
  if (x.mode === 'special' && !(+x.special > 0)) { $('#serr').textContent = 'اكتب المبلغ في «سعر خاص»، أو ارجع لـ«السعر العادي».'; return; }
  const s = saleSum(), made = [], items = x.lines.map((l) => {
    const i = { product_id: l.id, kind: l.k, qty: l.n, unit_price: priceOf(prod(l.id), l.k) };
    if (needSrc(l)) {
      const c = srcOf(l).cur;
      if (c.e) i.holder = c.e;
      if (c.made) { i.made = c.made; i.made_oil = !!useOilFor(prod(l.id), c.made); made.push({ id: l.id, e: c.e, n: c.made, g: i.made_oil ? (prod(l.id).oil_g ?? 15) * c.made : 0 }); }
    }
    return i;
  });
  if (items.some((i) => !(i.unit_price > 0))) { $('#serr').textContent = 'فيه منتج من غير سعر، راجع سعره الأول.'; return; }
  if (s.of.gift && x.gift) items.push({ product_id: x.gift, kind: 'tester', qty: 1, unit_price: 0 });
  S.selling = true; $('#sdone').disabled = true; $('#sdone').textContent = 'بيتسجل…';
  let r;
  try {
    r = await API.rpc('create_order', { p: { source: 'hand', status: 'delivered', customer: x.customer.trim() || null, phone: x.phone.trim() || null, discount: s.offer + s.extra, extra_discount: s.extra, shipping_paid: 0, free_shipping: false, shipping_cost: 0, note: s.special ? 'سعر خاص' : null, collected: x.paid !== '0', items } });
  } catch (e) {
    const b = $('#sdone'); if (b) { b.disabled = false; b.textContent = doneTxt(); }
    if ($('#serr')) $('#serr').textContent = `مااتأكدش إنها اتسجلت (${e.message}). بص في تاب الأوردرات قبل ما تدوس تاني.`;
    S.selling = false; return;
  }
  S.selling = false; S.sale = newSale(); keepSale(); closeModal(); render();
  queuePush(r.touched);
  toast(`اتسجلت البيعة: ${money(s.total)}${x.paid === '0' ? ' · الفلوس لسه' : ''}`, () => run(async () => { const u = await API.rpc('delete_order', { p_order: r.id });
    for (const m of made) { await API.rpc('adjust_have_by', { p_id: m.id, p_delta: -m.n, p_use_oil: false, p_holder: m.e }); if (m.g) await API.rpc('adjust_oil', { p_id: m.id, p_delta: m.g }); }
    await reload(); queuePush(u.touched); toast('البيعة اتلغت والمخزون رجع زي ما كان'); }));
  reload().catch(() => {});
}
function saleAdd(id, k, d) {
  if (S.selling) return;
  const lines = saleWith(id, k, d);
  if (d > 0) { const bad = saleShort(lines); if (bad) { const m = !$('#modal').hidden && $('#serr'); if (m) m.textContent = bad; else toast(bad); return; } }
  const had = S.sale.special; S.sale.lines = lines; S.sale.special = ''; keepSale(); render();
  if (had && S.sale.mode === 'special' && lines.length) toast('العدد اتغيّر، فاكتب السعر الخاص تاني لو لسه عايزه');
  if (!$('#modal').hidden && $('#scheck')) openCheckout();
}

// ---------- ربح العطور (جوه التقرير): الربح بعد الإعلان والرفض وزيادة الخامات والمصاريف الثابتة ----------
const RP = { refuse: [20, 0, 90, 'نسبة الرفض', '%'], ad: [150, 0, 100000, 'إعلان الأوردر', 'ج'], infl: [10, 0, 1000, 'زيادة الخامات', '%'], orders: [75, 1, 100000, 'أوردرات الشهر', ''] };
const RP_SHIP = 120; // شحن الأوردر المرفوض (رايح جاي) علينا
const RP_NAME = { ok: 'كسبان', warn: 'على الحرف', bad: 'خسران' };
S.rtab = 'month'; S.rp = {}; S.rpKind = 'one'; S.rpFilt = ''; S.rpq = ''; S.rpOpen = new Set();
const rpSaved = (k) => set('rp_' + k, RP[k][0]);
const rpClamp = (k, v) => Math.min(RP[k][2], Math.max(RP[k][1], parseFloat(v) || 0));
const rpNow = () => Object.fromEntries(Object.keys(RP).map((k) => [k, rpClamp(k, S.rp[k] ?? rpSaved(k))]));
const rpDirty = () => Object.keys(RP).some((k) => S.rp[k] != null && rpClamp(k, S.rp[k]) !== +rpSaved(k));
function realProfit(p, x, two) {
  const r = x.refuse / 100, pack = set('order_pack', 2), price = priceOf(p, 'bottle');
  const rev = price * (two ? 1.5 : 1), cogs = cost(p, 'bottle') * (two ? 2 : 1), up = cogs * x.infl / 100;
  const ad = x.ad / (1 - r), ref = r / (1 - r) * (RP_SHIP + pack), fix = fixedTotal() / x.orders;
  const left = rev - cogs - up - pack - ref - fix, net = left - ad;
  return { p, rev, cogs, up, pack, ad, ref, fix, net, max: left * (1 - r), k: net < 0 ? 'bad' : net < 50 ? 'warn' : 'ok' };
}
const rpList = (x, two) => sellable().filter((p) => !isPack(p) && priceOf(p, 'bottle') > 0).map((p) => realProfit(p, x, two));
// سطر اللوحة: بالأرقام المحفوظة بس، ولأوردر زجاجة واحدة
function rpHomeLine() {
  const n = rpList(Object.fromEntries(Object.keys(RP).map((k) => [k, rpClamp(k, rpSaved(k))])), false).filter((x) => x.k === 'bad').length;
  return n ? `<a href="#" class="rp-line" data-a="rploss"><span>عطور خسرانة بعد الإعلان والرفض: <b>${n}</b>${set('rp_saved', 0) ? '' : ' <small>(بأرقام افتراضية)</small>'}</span><span>شوفها</span></a>` : '';
}
function rpOut() {
  const two = S.rpKind === 'two', all = rpList(rpNow(), two), q = S.rpq.trim().toLowerCase();
  const L = all.filter((x) => (!S.rpFilt || x.k === S.rpFilt) && (!q || (x.p.title + ' ' + (origOf(x.p) || '')).toLowerCase().includes(q))).sort((a, b) => a.net - b.net);
  const li = (a, n) => `<li><span>${a}</span><b dir="ltr">${n < 0 ? '−' : ''}${fmt(Math.abs(n))}</b></li>`;
  return `<div class="rp-sum">${Object.keys(RP_NAME).map((k) => `<button class="${k}${S.rpFilt === k ? ' on' : ''}" data-a="rpfilt" data-v="${k}" aria-pressed="${S.rpFilt === k}"><b>${all.filter((x) => x.k === k).length}</b>${RP_NAME[k]}</button>`).join('')}</div>
    <div class="rp-list">${L.map((x) => `<details class="card rp" data-rp="${x.p.id}"${S.rpOpen.has(String(x.p.id)) ? ' open' : ''}><summary><bdi class="rp-n">${esc(x.p.title)}</bdi><b class="rp-v ${x.k}"><span dir="ltr">${x.net < 0 ? '−' : ''}${fmt(Math.abs(x.net))}</span> ج</b>
      <span class="muted">بيع ${fmt(x.rev)} · تكلفة ${fmt(x.cogs)}</span><span class="muted rp-e">${x.max >= 1 ? `أقصى إعلان ${fmt(Math.floor(x.max))} ج` : 'مايستحملش إعلان'}</span></summary>
      <ul>${li('سعر البيع', x.rev)}${li(two ? 'تكلفة الزجاجتين' : 'تكلفة الزجاجة', -x.cogs)}${li('زيادة الخامات', -x.up)}${li('تغليف الشحن', -x.pack)}${li('الإعلان', -x.ad)}${li('خسارة المرفوض', -x.ref)}${li('نصيبه من الثابت', -x.fix)}${li('الربح الحقيقي للأوردر', x.net)}</ul></details>`).join('') || '<p class="muted">مفيش عطر هنا.</p>'}</div>`;
}
const rpFoot = () => rpDirty() ? '<span class="muted grow">أرقام للتجربة، لسه ماتحفظتش.</span><button class="btn" data-a="rpreset">رجّع المحفوظ</button><button class="btn primary" data-a="rpsave">احفظ</button>'
  : set('rp_saved', 0) ? '<span class="muted grow">الأرقام محفوظة ✓</span>' : '<span class="muted grow">أرقام افتراضية. حط أرقامك واحفظها.</span><button class="btn primary" data-a="rpsave">احفظ</button>';
function rpDraw() { if ($('#rpOut')) { $('#rpOut').innerHTML = rpOut(); $('#rpFoot').innerHTML = rpFoot(); } }
function vRealProfit() {
  return `<h2>ربح العطور <small>للأوردر الواحد، بعد كل المصاريف</small></h2>
  <div class="card"><div class="rp-in">${Object.entries(RP).map(([k, c]) => `<label>${c[3]}${c[4] ? ` (${c[4]})` : ''}<input id="rp_${k}" data-rpi="${k}" type="number" inputmode="decimal" step="any" min="${c[1]}" max="${c[2]}" value="${esc(S.rp[k] ?? rpSaved(k))}"></label>`).join('')}</div>
    <div class="row" id="rpFoot" style="margin-top:10px">${rpFoot()}</div></div>
  <div class="seg rp-seg"><button class="${S.rpKind === 'one' ? 'on' : ''}" data-a="rpkind" data-v="one">زجاجة واحدة</button><button class="${S.rpKind === 'two' ? 'on' : ''}" data-a="rpkind" data-v="two">زجاجتين بكود FIRST35</button></div>
  <input id="rpq" type="search" placeholder="دوّر على عطر" aria-label="دوّر على عطر" value="${esc(S.rpq)}" style="margin-top:8px">
  <div id="rpOut">${rpOut()}</div>
  <p class="muted">المرفوض بيضيّع ${RP_SHIP} ج شحن وتغليفه وإعلانه، والخسارة متوزعة على اللي استلم. الثابت (${fmt(fixedTotal())} ج) متقسم على أوردرات الشهر اللي استلمت. العميل دافع شحن اللي بيستلمه. "على الحرف" = فاضل أقل من 50 ج.</p>`;
}
const rTabs = () => `<div class="seg rp-seg"><button class="${S.rtab === 'month' ? 'on' : ''}" data-a="rtab" data-v="month">الشهر</button><button class="${S.rtab === 'scents' ? 'on' : ''}" data-a="rtab" data-v="scents">ربح العطور</button></div>`;

// ---------- التقرير ----------
function vReport() {
  if (S.rtab === 'scents') return rTabs() + vRealProfit();
  const keys = []; const d = new Date(); d.setDate(1);
  for (let i = 0; i < 12; i++) { keys.push(mKey(d)); d.setMonth(d.getMonth() - 1); }
  const firsts = [keys[0]];
  if (S.orders.length) firsts.push(mKey(S.orders[S.orders.length - 1].created_at));
  if (S.purchases?.length) firsts.push(mKey(S.purchases[S.purchases.length - 1].at));
  const first = firsts.sort()[0];
  const rows = keys.filter((k) => k >= first || S.months[k]).map(monthStats);
  const tot = rows.reduce((a, r) => { for (const k of ['pieces', 'revenue', 'discount', 'cogs', 'freeShip', 'sale', 'fixed', 'ads', 'other', 'net', 'buy']) a[k] = (a[k] || 0) + r[k]; return a; }, {});
  const cell = (n) => `<td class="num ${n < 0 ? 'neg' : ''}">${fmt(n)}</td>`;
  const inp = (k, f, v, extra = '') => `<td><input type="number" min="0" data-m="${k}" data-mf="${f}" value="${v}">${extra}</td>`;
  const sel = S.rmonth, ms = monthSold(sel), st = monthStats(sel);
  const ranked = Object.entries(ms).map(([id, x]) => ({ p: prod(id), n: x.bottle + x.tester, x })).filter((r) => r.p).sort((a, b) => b.n - a.n);
  const none = sellable().filter((p) => !ms[p.id]);
  return `${rTabs()}<h2>التقرير الشهري <small>بالجنيه · الأوردرات اللي اترفضت أو اتلغت مش محسوبة</small></h2>
  <div class="tbl-wrap"><table>
    <thead><tr><th>الشهر</th><th class="num">القطع المباعة</th><th class="num">بعنا بكام</th><th class="num">الخصومات</th><th class="num">تمن اللي بعناه علينا</th><th class="num">شحن دفعناه إحنا</th><th class="num">المكسب من البيع</th><th class="num">مصاريف كل شهر</th><th class="num">الإعلانات</th><th class="num">مصاريف تانية</th><th class="num">كسبنا ولا خسرنا</th><th class="num">نسبة الرفض</th><th class="num">اشترينا زيت وخامات بكام</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td><a href="#" data-a="rmonth" data-v="${r.key}">${mfmt.format(mDate(r.key))}</a></td>
      ${cell(r.pieces)}${cell(r.revenue)}${cell(r.discount)}${cell(r.cogs)}${cell(r.freeShip)}${cell(r.sale)}
      ${inp(r.key, 'fixed', Math.round(r.fixed))}${inp(r.key, 'ads', r.ads)}${inp(r.key, 'other', r.otherManual, r.otherAuto ? `<div class="muted" style="font-size:11px">+ ${fmt(r.otherAuto)} من المصروفات</div>` : '')}
      <td class="num ${r.net < 0 ? 'neg' : 'pos'}"><b>${fmt(r.net)}</b></td><td class="num">${r.refuseRate == null ? '—' : Math.round(r.refuseRate * 100) + '%'}</td>
      <td class="num"><a href="#" data-a="expmonth" data-v="${r.key}">${fmt(r.buy)}</a></td></tr>`).join('')}
    <tr class="total"><td>الإجمالي</td>${cell(tot.pieces)}${cell(tot.revenue)}${cell(tot.discount)}${cell(tot.cogs)}${cell(tot.freeShip)}${cell(tot.sale)}${cell(tot.fixed)}${cell(tot.ads)}${cell(tot.other)}${cell(tot.net)}<td></td>${cell(tot.buy)}</tr></tbody>
  </table></div>
  <p class="muted">تمن اللي بعناه علينا = تكلفة كل قطعة (نفس معادلة الشيت) + تغليف كل أوردر (الشنطة والتغليف: ${set('order_pack', 2)} ج للأوردرات الجديدة، والقديمة على سعر يومها). شحن دفعناه إحنا = الرقم المسجل على كل أوردر (حسب محافظة الأوردر أو مبلغ يدوي) ناقص اللي العميل دفعه للشحن، والأوردر اللي اترفض شحنه محسوب عليك لأن العميل مادفعش. الأوردرات القديمة اللي ملهاش قيمة مسجلة بتتحسب صفر لحد ما تتظبط. مصاريف كل شهر والإعلانات ومصاريف تانية بتتكتب في الجدول، وبتتحفظ لوحدها، و"المصروف التاني" اللي بيتسجل في المصروفات بيتجمع عليها.<br>
  <b>ليه الزيت والخامات اللي اشتريناها مش بتتخصم من المكسب؟</b> عشان ماتتخصمش مرتين: تمن الزيت والإزاز والعلبة بيتخصم فعلًا جوه "تمن اللي بعناه علينا" لكل زجاجة بتتباع. مثال: اشتريت زيت بـ 3,000 وعملت منه 10 زجاجات، وبعت 4 بس. الربح بيتخصم منه تكلفة الـ4 دول، والـ6 الباقيين لسه على الرف بفلوسهم (مش خسارة). الفلوس اللي خرجت فعلًا من جيبك تلاقيها في كارت <b>"الفلوس اللي في إيدنا"</b> تحت.</p>
  <h2>${esc(mfmt.format(mDate(sel)))} <small>${st.orders} أوردر · ${st.bottles} زجاجة · ${st.testers} تستر${st.tolas ? ' · ' + st.tolas + ' تولة' : ''} · رفض ${st.refused}${st.refuseRate != null ? ' (' + Math.round(st.refuseRate * 100) + '%)' : ''}</small></h2>
  <div class="card cash"><b>الفلوس اللي في إيدنا: دخل كام وخرج كام؟</b>
    <div class="row" style="margin-top:6px"><span class="grow">دخل (أوردرات فلوسها اتحصلت)</span><b class="pos">${money(st.cashIn)}</b></div>
    <div class="row"><span class="grow">خرج: زيت وخامات ${fmt(st.buy)} + مصاريف كل شهر ${fmt(st.fixed + st.principal)}${st.principal ? ' (بالقسط كله)' : ''} + إعلانات ${fmt(st.ads)} + تانية ${fmt(st.other)} + شحن دفعناه إحنا ${fmt(st.freeShip)}</span><b class="neg">${money(st.cashOut)}</b></div>
    <div class="row" style="border-top:1px solid var(--bd);padding-top:6px"><span class="grow">الفرق</span><b class="${st.cashIn - st.cashOut < 0 ? 'neg' : 'pos'}">${money(st.cashIn - st.cashOut)}</b></div>
    <p class="muted" style="margin:6px 0 0">الفرق ده غير المكسب: لو اشتريت زيت كتير الشهر ده، الفلوس اللي في إيدك هتقل، بس الزيت لسه عندك وهيتباع.</p></div>
  <div class="two">
    <div class="card"><b>الأكتر مبيعًا</b>${ranked.length ? `<div class="plan"><ul>${ranked.slice(0, 8).map((r, i) => `<li><span>${i + 1}. <bdi>${esc(r.p.title)}</bdi>${og(r.p)}${nameTag(r.p)}</span><span>${r.x.bottle} زجاجة${r.x.tester ? ' + ' + r.x.tester + ' تستر' : ''}</span></li>`).join('')}</ul></div>` : '<p class="muted">لسه مفيش بيع الشهر ده</p>'}</div>
    ${noneCard(none)}
  </div>`;
}
// العطور اللي مااتباعش منها ولا زجاجة الشهر ده: متقسمة (عندنا منه / خلصان) وكل عطر في سطر
function noneCard(none) {
  if (!none.length) return '<div class="card"><b>مااتباعش منه حاجة الشهر ده</b><p class="muted" style="margin:6px 0 0">كل العطور اتباع منها ✓</p></div>';
  const have = none.filter((p) => p.have > 0).sort((a, b) => b.have - a.have || a.title.localeCompare(b.title));
  const zero = none.filter((p) => !byG(p) && !(p.have > 0)).sort((a, b) => a.title.localeCompare(b.title));
  const li = (p) => `<li><span><bdi>${esc(p.title)}</bdi>${og(p)}</span>${p.have > 0 ? `<span class="pill">${p.have} عندنا</span>` : ''}</li>`;
  const grp = (t, sub, list, open) => list.length ? `<details ${open ? 'open' : ''}><summary><b>${t}</b> <span class="muted">(${list.length}) ${sub}</span></summary><div class="plan"><ul>${list.map(li).join('')}</ul></div></details>` : '';
  return `<div class="card"><b>مااتباعش منه ولا زجاجة الشهر ده</b> <span class="muted">(${none.length} عطر)</span>
    ${grp('عندنا منه ومستني', '· الأكتر على الرف فوق', have, true)}
    ${grp('خلصان (عندنا صفر)', '· مش هيتباع غير لما يتعبّى', zero, false)}</div>`;
}

// ---------- المصروفات ----------
const KIND = { oil: 'زيت عطر', materials: 'خامات (علب، شنط، قزاز)', other: 'مصروف تاني (تصوير، معرض، مواصلات)' };
const KIND_NOTE = {
  oil: 'بيدخل جوه الزجاجة، فتمنه بيتخصم لما الزجاجة تتباع.',
  materials: 'حاجة بتخرج مع الزجاجة للعميل، زي القزاز والعلب والشنط. تمنها بيتخصم لما الزجاجة تتباع.',
  other: 'فلوس راحت ومش بتخرج مع زجاجة، زي التصوير والأكلاشيهات والمواصلات والكروت. بتتخصم من ربح الشهر على طول.',
};
const MATS = ['قزاز (زجاجة 50 مل)', 'كرتونة (علبة)', 'بخاخ', 'غطا', 'استيكر', 'كحول (لتر)', 'تعبئة وتغليف', 'تغليف شحن (بابلز)', 'قزازة تستر', 'استيكر تستر'];
function vExpenses() {
  const months = [...new Set([mKey(new Date()), ...(S.purchases || []).map((x) => mKey(x.at))])].sort().reverse();
  const k = S.emonth || months[0];
  const list = (S.purchases || []).filter((x) => mKey(x.at) === k);
  const sum = (f) => list.filter(f).reduce((a, x) => a + +x.total, 0);
  const tOil = sum((x) => x.kind === 'oil'), tMat = sum((x) => x.kind === 'materials'), tOther = sum((x) => x.kind === 'other');
  let day = '', rows = '';
  for (const x of list) {
    const d = dayLabel(x.at);
    if (d !== day) { day = d; rows += `<div class="day-h">${d}</div>`; }
    const qty = x.kind === 'other' && +x.qty === 1 ? '' : `${g1(x.qty)}${x.unit ? ' ' + esc(x.unit) : ''} × ${g1(x.unit_price)} ج`;
    rows += `<div class="card row">
      <div class="grow"><b><bdi>${esc(x.item)}</bdi></b> <span class="pill">${KIND[x.kind]}</span>${x.added_g > 0 ? ' <span class="pill ok">اتضاف للمخزون</span>' : ''}
        <div class="p-sub">${qty}${qty ? ' · ' : ''}${esc(who(x.by_email))} · ${tfmt.format(new Date(x.at))}${x.note ? ' · ' + esc(x.note) : ''}</div></div>
      <b>${money(x.total)}</b>
      <button class="btn sm danger" data-a="delpurchase" data-id="${x.id}" aria-label="مسح">مسح</button></div>`;
  }
  return `<div class="row"><button class="btn primary" data-a="newexp">+ مصروف</button><span class="grow"></span>
    <select id="emonth" style="width:auto">${months.map((m) => `<option value="${m}" ${m === k ? 'selected' : ''}>${mfmt.format(mDate(m))}</option>`).join('')}</select></div>
  ${monthCostCard(k)}
  ${sheetTodoCard(false)}
  ${fixedCard(k)}
  <h2 style="margin-top:14px">اللي سجلته بإيدك <small>${list.length ? list.length + ' مصروف' : 'لسه ماسجلتش حاجة الشهر ده'}</small></h2>
  <div class="metrics">
    <div class="m"><p>إجمالي المسجل</p><b>${money(tOil + tMat + tOther)}</b><small>${list.length} مصروف</small></div>
    <div class="m"><p>زيت</p><b>${money(tOil)}</b></div>
    <div class="m"><p>خامات</p><b>${money(tMat)}</b></div>
    <div class="m"><p>مصروف تاني</p><b>${money(tOther)}</b><small>بيتخصم من الربح</small></div>
  </div>
  ${profitCard(k)}
  ${shelfCard()}
  <p class="muted">الزيت والخامات بتدخل في تكلفة الزجاجة لما تتباع، فمش بتتخصم من الربح مرتين. المصروف التاني (مواصلات، شحن خامات...) بيتجمع على "مصاريف تانية" في التقرير.</p>
  ${rows || '<div class="empty">لسه مفيش مصروفات الشهر ده. دوس "+ مصروف".</div>'}`;
}
// مصروفات الشهر الحقيقية: بتتحسب لوحدها من الأوردرات والإعدادات، من غير ما حد يسجل حاجة
function monthCostCard(k) {
  const st = monthStats(k), fixAds = st.fixed + st.ads;
  const total = st.cogs + st.freeShip + fixAds + st.other;
  return `<h2 style="margin-top:12px">مصروفات ${esc(mfmt.format(mDate(k)))} <small>بتتحسب لوحدها</small></h2>
  <div class="metrics">
    <div class="m"><p>إجمالي المصروفات</p><b>${money(total)}</b><small>كل اللي تحت</small></div>
    <div class="m"><p>تمن اللي بعناه علينا</p><b>${money(st.cogs)}</b><small>${st.bottles} زجاجة${st.testers ? ' + ' + st.testers + ' تستر' : ''}${st.tolas ? ' + ' + st.tolas + ' تولة' : ''} + تغليف</small></div>
    <div class="m"><p>شحن دفعناه إحنا</p><b>${money(st.freeShip)}</b><small>${st.refusedShip ? 'منها ' + fmt(st.refusedShip) + ' أوردرات رفض' : 'بعد اللي العميل دفعه'}</small></div>
    <div class="m"><p>مصاريف كل شهر + إعلانات</p><b>${money(fixAds)}</b><small>كل شهر ${fmt(st.fixed)} · إعلانات ${fmt(st.ads)}</small></div>
    <div class="m"><p>مصاريف تانية</p><b>${money(st.other)}</b><small>من التقرير + المسجلة</small></div>
  </div>
  <p class="muted" style="margin:4px 0 0">مصاريف كل شهر = ${st.fixedOwn ? 'رقم مكتوب للشهر ده بإيد في التقرير' : fixedLine() || 'مفيش بنود'}. الإعلانات بتتكتب كل شهر في <a href="#" data-a="tab" data-v="report">التقرير</a>.</p>`;
}
// المصاريف الثابتة بند بند: بتتعدّل من هنا، والمجموع بيدخل في كل شهر
function fixedCard(k) {
  if (!S.fixed) return '';
  const own = (S.months[k] || {}).fixed;
  const ownNote = own != null ? `<p class="muted" style="margin:6px 0 0">الشهر ده مكتوب له رقم ثابت بإيد في التقرير (${fmt(own)})، فالبنود مش بتأثر عليه.</p>` : '';
  if (!S.fxEdit) {
    const rows = S.fixed.map((f) => `<li><span><bdi>${esc(f.name)}</bdi>${prin(f) ? `<br><span class="muted" style="font-size:12px">${fmt(f.amount - prin(f))} فايدة بتتخصم من الربح، و${fmt(prin(f))} بيرجّعوا أصل القرض</span>` : ''}</span><b style="white-space:nowrap">${money(f.amount)}</b></li>`).join('');
    return `<div class="card"><div class="row"><b class="grow">مصاريف كل شهر</b><b>${money(fixedCash())}</b><button class="btn sm" data-a="fxedit">تعديل</button></div>
      ${rows ? `<div class="plan"><ul>${rows}</ul></div>` : '<p class="muted">مفيش بنود.</p>'}
      <p class="muted" style="margin:6px 0 0">من غير إعلانات (الإعلانات بتتكتب كل شهر في التقرير). عشان تغيّر رقم أو تضيف بند، دوس "تعديل".</p>${ownNote}</div>`;
  }
  const rows = S.fixed.map((f) => `<div class="row fx-row" data-fxrow="${f.id}"><input class="grow" style="min-width:0;width:auto" data-fxn value="${esc(f.name)}" aria-label="البند">
      <input type="number" min="0" step="any" data-fxa value="${+f.amount}" style="width:84px;flex:none" aria-label="المبلغ">
      <label style="white-space:nowrap;flex:none;font-size:13px;display:flex;align-items:center;gap:4px"><input type="checkbox" data-fxd style="width:18px;height:18px;margin:0"> شيل</label></div>`).join('');
  return `<div class="card" id="fxCard"><div class="row"><b class="grow">تعديل مصاريف كل شهر</b></div>
    <p class="muted" style="margin:4px 0 8px">غيّر اللي عايزه، ومفيش حاجة هتتحفظ غير لما تدوس "احفظ".</p>
    ${rows}
    <div class="row fx-row"><input class="grow" style="min-width:0;width:auto" data-fxnew-n placeholder="بند جديد (مثلًا: إيجار)"><input data-fxnew-a type="number" min="0" step="any" placeholder="المبلغ" style="width:84px;flex:none"></div>
    <div class="row" style="margin-top:8px"><button class="btn primary" data-a="fxsave">احفظ</button><button class="btn" data-a="fxcancel">إلغاء</button></div>
    <p class="muted" style="margin:6px 0 0">الشهور اللي فاتت بتفضل على الرقم القديم، والتغيير بيبدأ من الشهر ده.</p>${ownNote}</div>`;
}
// ربح الشهر: بيتحسب لوحده من الأوردرات، حتى لو مفيش مصروفات متسجلة
function profitCard(k) {
  const st = monthStats(k);
  if (!st.orders) return '<div class="card"><b>ربح الشهر</b><p class="muted" style="margin:6px 0 0">لسه مفيش بيع الشهر ده. أول ما أوردر يتسجل، الربح بيتحسب لوحده.</p></div>';
  return `<div class="card profit"><div class="row"><b class="grow">ربح الشهر</b><button class="btn sm" data-tab="report">التفاصيل في التقرير</button></div>
    <div class="row"><span class="grow">بعت ${st.bottles} زجاجة${st.testers - st.gifts ? ' و' + (st.testers - st.gifts) + ' تستر' : ''}${st.tolas ? ' و' + st.tolas + ' تولة' : ''} بسعر البيع${st.discount ? ' بعد الخصم' : ''}${st.gifts ? ' <span class="muted">(+ ' + st.gifts + ' تستر هدية ببلاش)</span>' : ''}</span><b>${money(st.revenue - st.discount)}</b></div>${st.pending ? '<p class="muted" style="margin:0">منهم ' + st.pending + ' أوردر لسه "اتبعت" ومااستلمش، ومحسوبين كأنهم اتباعوا. لو رفضوا، اعملهم رفض.</p>' : ''}
    <div class="row"><span class="grow">− تمن اللي بعناه علينا (زيت + كحول + إزاز وعلبة، والتستر الهدية، والتغليف ${fmt(st.pack)} ج)</span><b>${money(st.cogs)}</b></div>
    <div class="row"><span class="grow">− شحن دفعناه إحنا</span><b>${money(st.freeShip)}</b></div>
    <div class="row sep"><span class="grow">المكسب من البيع</span><b class="${st.sale < 0 ? 'neg' : 'pos'}">${money(st.sale)}</b></div>
    <div class="row"><span class="grow">− مصاريف كل شهر ${fmt(st.fixed)} + إعلانات ${fmt(st.ads)} + تانية ${fmt(st.other)}${!st.fixedOwn && fixedItems().length ? '<br><span class="muted" style="font-size:12px">مصاريف كل شهر: ' + fixedLine() + '</span>' : ''}</span><b>${money(st.fixed + st.ads + st.other)}</b></div>
    <div class="row sep"><span class="grow"><b>${st.net < 0 ? 'خسرنا' : 'كسبنا'} الشهر ده</b></span><b class="net ${st.net < 0 ? 'neg' : 'pos'}">${money(Math.abs(st.net))}</b></div>
    <p class="muted" style="margin:6px 0 0">تكلفة الزجاجة بتتحسب لوحدها من سعر الزيت والجرامات، فالربح بيطلع صح حتى لو ماسجلتش مصروفات. الزيت والخامات اللي بتسجلها هنا بتوريك الفلوس اللي خرجت بس.</p></div>`;
}
// قيمة البضاعة اللي على الرف، متقسمة زي معادلة الشيت (للمعلومة بس، مش مصروف)
function shelfCard() {
  const ps = visible().filter((p) => p.have > 0);
  const ml = set('bottle_ml', 50);
  let oil = 0, alc = 0, parts = 0, man = 0, n = 0;
  for (const p of ps) {
    const g = p.oil_g ?? 15;
    n += p.have;
    if (p.cost_manual != null && p.cost_manual !== '') { man += p.have * +p.cost_manual; continue; }
    oil += p.have * (p.oil_price ?? 0) * g;
    alc += p.have * Math.ceil((ml - g) * set('alcohol_l', 222) / 1000);
    parts += p.have * set('parts', 138);
  }
  if (!n) return '';
  const top = ps.map((p) => ({ p, v: p.have * cost(p, 'bottle') })).sort((a, b) => b.v - a.v).slice(0, 5)
    .map((x) => `<li><span><b><bdi>${esc(x.p.title)}</bdi></b>${og(x.p)} <span class="muted">${x.p.have} × ${money(cost(x.p, 'bottle'))}</span></span><b>${money(x.v)}</b></li>`).join('');
  return `<div class="card shelf"><div class="row"><div class="grow"><p class="muted" style="margin:0">بضاعة على الرف (للمعلومة، مش مصروف)</p>
      <b class="big">${fmt(n)} زجاجة ≈ ${money(oil + alc + parts + man)}</b></div></div>
    <div class="split"><span>زيت <b>${money(oil)}</b></span><span>كحول <b>${money(alc)}</b></span><span>إزاز وعلبة وباقي الخامات <b>${money(parts)}</b></span>${man ? `<span>تكلفة مكتوبة بإيد <b>${money(man)}</b></span>` : ''}</div>
    <ul>${top}</ul>
    <p class="muted" style="margin:6px 0 0">بنفس معادلة الشيت. لما زجاجة تتباع، تكلفتها بتدخل في التقرير كتكلفة بضاعة.</p></div>`;
}
// زرار "+": الأربع حاجات اللي بتتعمل كل يوم
function openQuick() {
  const b = (a, t, d) => `<button class="qb" data-a="${a}"><b>${t}</b><span>${d}</span></button>`;
  openModal(`<h3>هتسجل إيه؟</h3><div class="qgrid">${b('qsell', 'بيعة', 'الربح بيتحسب لوحده')}${b('qfill', 'عبّينا زجاجات', 'والزيت بيتحسب لوحده')}${b('qbuy', 'اشترينا زيت أو خامات', 'بيتحسب لما الزجاجة تتباع')}${b('qexp', 'مصروف راح', 'بيتخصم من ربح الشهر على طول')}</div>
    <div class="row" style="margin-top:12px"><button class="btn" data-a="oilall">وزن الزيت (اختياري)</button><span class="grow"></span><button class="btn" data-a="close">قفل</button></div>`, false);
}
// عدد الزجاجات × جرامات العطر = الزيت اللي اتستخدم. لو الزيت جديد، بيتسجل شراء لوحده من غير فاتورة
function openFill(id = '') {
  const L = sellable().filter((p) => !byG(p)).sort((a, b) => a.title.localeCompare(b.title));
  openModal(`<h3>عبّينا زجاجات</h3><form class="form" id="fillform"><label>العطر<select name="p" required><option value="">اختار…</option>${L.map((p) => `<option value="${p.id}" ${p.id === id ? 'selected' : ''}>${optName(p)} (عندنا ${p.have})</option>`).join('')}</select></label>
    <div class="row"><label class="grow">كام زجاجة<input name="n" type="number" min="1" step="1" inputmode="numeric" required></label><label class="grow">عند مين${holderSelect('h', myEmail())}</label></div>
    <div class="fill-oil"><b>الزيت ده منين؟</b>
      <label class="chk"><input type="radio" name="src" value="new" checked> زيت جديد اشتريناه (هيتسجل شراء لوحده)</label>
      <label class="chk"><input type="radio" name="src" value="old"> من زيت قديم أو متسجل قبل كده</label></div>
    <label id="fillpr">سعر الجرام<input name="pr" type="number" min="0" step="any" inputmode="decimal"></label>
    <p id="fillwarn" class="fill-note w" hidden></p><p id="fillnote" class="fill-note" hidden></p>
    <div class="row"><button type="button" class="btn" data-a="close">إلغاء</button><span class="grow"></span><button class="btn" name="more" value="1">احفظ وضيف تاني</button><button class="btn primary">حفظ</button></div></form>`, false);
  const f = $('#fillform');
  const calc = () => { const p = prod(f.p.value), n = Math.round(+f.n.value || 0), nw = f.src.value === 'new', el = $('#fillnote');
    $('#fillpr').hidden = !nw; if (!p || !(n > 0)) { el.hidden = true; return; }
    const g = p.oil_g ?? 15, need = n * g, left = (+p.oil_stock_g || 0) - need; el.hidden = false;
    el.innerHTML = nw ? `${n} زجاجة × ${g1(g)} جم = <b>${g1(need)} جم زيت</b>${+f.pr.value > 0 ? ` × ${g1(f.pr.value)} ج = <b>${money(need * +f.pr.value)}</b>` : ''}<br><small>هيتسجل "اشترينا زيت" لوحده.</small>`
      : !oilCounted(p) && +p.oil_stock_g < need ? `اتستخدم ${g1(need)} جم زيت. مش هيتسجل شراء.` : left < -0.5 ? `<span class="neg">محتاجين ${g1(need)} جم والمتسجل ${g1(p.oil_stock_g)}. ناقص فاتورة بـ${g1(-left)} جم.</span>` : `هيتخصم ${g1(need)} جم، ويفضل ${g1(left)} جم.`; };
  const calm = () => { const p = prod(f.p.value), R = sellRate(), n = Math.round(+f.n.value || 0), w = $('#fillwarn'); const s = p && R ? (R.m[p.id] || 0) / R.days * 30 : 0;
    const t = p && R && n > 0 && p.have >= 8 && (!s || (p.have + n) / s > 4) ? `خد بالك: عندك منه ${p.have}، و${s ? `بيتباع منه حوالي ${Math.max(1, Math.round(s))} في الشهر` : `مااتباعش منه حاجة في آخر ${R.days} يوم`}.` : ''; w.hidden = !t; w.textContent = t; };
  const price = () => { f.pr.value = prod(f.p.value)?.oil_price ?? ''; };
  f.oninput = (e) => { if (e.target.name === 'p') price(); calc(); calm(); };
  if (id) { price(); setTimeout(() => f.n.focus(), 50); }
  f.onsubmit = (e) => { e.preventDefault(); const p = prod(f.p.value), n = Math.round(+f.n.value), h = f.h.value, nw = f.src.value === 'new', pr = +f.pr.value || 0, more = e.submitter?.name === 'more'; if (!p || !(n > 0)) return;
    if (nw && !(pr > 0)) { toast('اكتب سعر الجرام'); return; }
    S.counted?.add(p.id); closeModal();
    run(async () => {
      const need = n * (p.oil_g ?? 15);
      if (nw) await API.rpc('add_purchase', { p: { kind: 'oil', product_id: p.id, qty: need, unit_price: pr, unit: 'جم', add_to_stock: true, update_price: false, note: `محسوب لوحده من تعبئة ${n} زجاجة` } });
      replaceProduct(await API.rpc('adjust_have_by', { p_id: p.id, p_delta: n, p_use_oil: nw || useOilFor(p, n), p_holder: h }));
      await reload(); queuePush([p.id]); toast(`${p.title}: زوّدت ${n}، بقى ${prod(p.id).have} ✓${nw ? ` · اتسجل زيت بـ${money(need * pr)}` : ''}`); if (more) openFill();
    }); };
}
// وزن الزيت كله من شاشة واحدة: اكتب اللي وزنته بس، والفاضي مابيتغيرش
function openOilCount() {
  const L = oilList().sort((a, b) => (oilCounted(a) ? 1 : 0) - (oilCounted(b) ? 1 : 0) || a.title.localeCompare(b.title));
  openModal(`<h3>وزن الزيت</h3><p class="muted" style="margin-top:0">اكتب الجرامات الصافية من غير وزن الإزازة. سيب أي عطر ماوزنتوش فاضي، ومش هيتغيّر.</p>
    <input id="oq" type="search" placeholder="دوّر على عطر" aria-label="دوّر على عطر">
    <form id="oilform"><div class="oil-list">${L.map((p) => `<label class="nrow" data-n="${esc((p.title + ' ' + (origOf(p) || '')).toLowerCase())}"><span class="n-info"><bdi class="p-name">${esc(p.title)}</bdi>${ogDash(p)}<small class="muted oil-now">${oilCounted(p) ? (+p.oil_stock_g < -0.5 ? `<span class="neg">ناقص فاتورة ${g1(-p.oil_stock_g)} جم</span>` : `المفروض ${g1(p.oil_stock_g)} جم`) : 'لسه مااتوزنش'}</small></span><input name="${p.id}" type="number" min="0" step="any" inputmode="decimal" placeholder="جم" aria-label="جرامات ${esc(p.title)}"></label>`).join('')}</div>
    <div class="row oil-foot"><b class="grow" id="oiln">0 عطر</b><button type="button" class="btn" data-a="close">إلغاء</button><button class="btn primary">حفظ</button></div></form>`, false);
  const f = $('#oilform'), vals = () => [...f.querySelectorAll('input')].filter((i) => i.value !== '' && +i.value >= 0);
  f.oninput = () => { $('#oiln').textContent = vals().length + ' عطر'; };
  $('#oq').oninput = (e) => { const q = e.target.value.trim().toLowerCase(); f.querySelectorAll('.nrow').forEach((r) => { r.hidden = !!q && !r.dataset.n.includes(q); }); };
  f.onsubmit = (e) => { e.preventDefault(); const v = vals().map((i) => [i.name, +i.value]); if (!v.length) { toast('اكتب وزن عطر واحد على الأقل'); return; }
    closeModal(); run(async () => { let n = 0; try { for (const [id, g] of v) { await API.rpc('set_oil_count', { p_id: id, p_value: g }); n++; } } finally { await reload(); } toast(`اتسجل وزن ${n} عطر ✓`); }); };
}
function expenseForm(kind = 'oil', productId = '') {
  const opts = S.products.filter((p) => p.shop_status !== 'GONE').map((p) => `<option value="${p.id}" ${p.id === productId ? 'selected' : ''}>${optName(p)}</option>`).join('');
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  openModal(`<h3>صرفنا على إيه؟</h3><form class="form" id="eform">
    <div class="seg kinds">${Object.entries(KIND).map(([k, t]) => `<button type="button" class="${k === kind ? 'on delivered' : ''}" data-a="ekind" data-v="${k}">${t}</button>`).join('')}</div>
    <p class="muted ekind-note">${KIND_NOTE[kind]}</p>
    <input type="hidden" name="kind" value="${kind}">
    ${kind === 'oil' ? `
      <label>العطر<select name="product_id" required><option value="">اختار…</option>${opts}</select></label>
      <div class="row"><label class="grow">الكمية (جرام)<input name="qty" type="number" step="any" min="0" required inputmode="decimal"></label>
        <label class="grow">سعر الجرام<input name="unit_price" type="number" step="any" min="0" required inputmode="decimal"></label></div>
      <label class="chk"><input name="add_to_stock" type="checkbox" checked> ضيف الجرامات على رصيد الزيت في المخزون</label>
      <label class="chk" id="updPrice" hidden><input name="update_price" type="checkbox"> حدّث سعر الجرام للعطر ده (للتكلفة بعد كده)</label>`
    : kind === 'materials' ? `
      <label>الحاجة<input name="item" list="mats" required placeholder="قزاز، علب، بخاخ…"><datalist id="mats">${MATS.map((m) => `<option value="${m}">`).join('')}</datalist></label>
      <div class="row"><label class="grow">العدد<input name="qty" type="number" step="any" min="0" value="1" required inputmode="decimal"></label>
        <label class="grow">سعر الواحدة<input name="unit_price" type="number" step="any" min="0" required inputmode="decimal"></label></div>`
    : `
      <label>المصروف<input name="item" required placeholder="مواصلات، شحن خامات…"></label>
      <label>المبلغ (ج)<input name="unit_price" type="number" step="any" min="0" required inputmode="decimal"></label>
      <input type="hidden" name="qty" value="1">`}
    <div class="row"><label class="grow">التاريخ<input name="at" type="date" value="${today}"></label><label class="grow">ملاحظة<input name="note" placeholder="المورد، أو أي حاجة"></label></div>
    <div class="row"><b id="esum" class="grow"></b><button type="button" class="btn" data-a="close">إلغاء</button><button class="btn primary">حفظ</button></div>
    <p class="err" id="eerr"></p></form>`);
  if (kind === 'oil' && productId) fillOilPrice();
  calcExp();
}
function fillOilPrice() {
  const f = $('#eform'); if (!f || !f.product_id) return;
  const p = prod(f.product_id.value);
  if (p && !f.unit_price.dataset.touched) f.unit_price.value = p.oil_price ?? '';
}
function calcExp() {
  const f = $('#eform'); if (!f) return;
  const q = +f.qty.value || 0, u = +f.unit_price.value || 0;
  $('#esum').textContent = 'الإجمالي: ' + money(q * u);
  if (f.product_id) {
    const p = prod(f.product_id.value);
    $('#updPrice').hidden = !(p && f.unit_price.value !== '' && +f.unit_price.value !== +(p.oil_price ?? -1));
  }
}

// ---------- رفع شيت التسعير ----------
const nrm = (s) => String(s || '').toLowerCase()
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[\u064B-\u0652\u0640]/g, '')
  .replace(/[^a-z0-9\u0621-\u064A]/g, '');
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// نفس الاسم، أو فرق حرفين بالكتير (عشان أخطاء الكتابة زي Vanillia / Vannila)
const near = (a, b) => !!a && !!b && (a === b || (Math.min(a.length, b.length) >= 5 && lev(a, b) <= 2));
async function loadXLSX() {
  if (window.XLSX) return;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = res; s.onerror = () => rej(new Error('مقدرتش أحمّل قارئ الإكسيل. اتأكد من النت.'));
    document.head.appendChild(s);
  });
}
function readPlan(wb) {
  const rows = (name) => {
    const key = Object.keys(wb.Sheets).find((n) => n.trim() === name);
    return key ? XLSX.utils.sheet_to_json(wb.Sheets[key], { header: 1, raw: true, defval: null }) : null;
  };
  const R = rows('العطور');
  if (!R) throw new Error('مالقيتش صفحة "العطور" في الشيت');
  const hi = R.findIndex((r) => r && r.some((c) => String(c ?? '').trim() === 'العطر') && r.some((c) => /سعر جرام الزيت/.test(String(c ?? ''))));
  if (hi < 0) throw new Error('مالقيتش عنوان جدول العطور (العطر / سعر جرام الزيت)');
  const H = R[hi].map((c) => String(c ?? '').trim());
  const col = (re) => H.findIndex((h) => re.test(h));
  const cN = col(/^العطر$/), cP = col(/سعر جرام الزيت/), cG = col(/جرامات الزيت/), cS = col(/^الحالة$/), cB = col(/الأكثر مبيع/), cY = col(/اسم البراند/);
  let cQ = col(/تكلفة التصنيع|^التكلفة|تكلفة الزجاجة/); let qFallback = false;
  if (cQ < 0) { cQ = 16; qFallback = true; } // مفيش عنوان واضح للعمود: نقرا عمود Q زي الأول
  const list = [];
  for (let i = hi + 1; i < R.length; i++) {
    const r = R[i]; if (!r) continue;
    const name = r[cN];
    const hasOil = typeof r[cP] === 'number' && typeof r[cG] === 'number', hasQ = typeof r[cQ] === 'number';
    // صف فاضي أو صف إجماليات: نتخطاه ونكمّل، مش نوقف قراية الشيت
    if (!name || typeof name === 'number' || /^(إجمالي|اجمالي|المجموع|مجموع|total)/i.test(String(name).trim())) continue;
    if (!hasOil && !hasQ) continue;
    const s = String(name).trim();
    let orig = s, yaf = cY >= 0 && r[cY] ? String(r[cY]).trim() : '';
    const m = s.match(/^(.*?)\s*\(([^)]*)\)?\s*$/);
    if (m) { orig = m[1].trim(); if (!yaf && s.includes(')')) yaf = m[2].trim(); }
    if (!yaf) yaf = orig;
    list.push({ sheet: s, yaf, original: orig, oil_price: hasOil ? +r[cP] : null, oil_g: hasOil ? +r[cG] : null,
      cost_manual: hasOil ? null : Math.round(+r[cQ] * 100) / 100,
      plan_status: cS >= 0 && r[cS] ? String(r[cS]).trim() : null,
      best_seller: cB >= 0 && r[cB] != null && String(r[cB]).trim() !== '' });
  }
  if (!list.length) throw new Error('جدول العطور فاضي');
  // الأرقام العامة
  const lab = (sheet, re) => { const r = (sheet || []).find((x) => x && typeof x[1] === 'number' && re.test(String(x[0] ?? ''))); return r ? r[1] : null; }; // لازم جنبه رقم: سطور الشرح فيها نفس الكلام
  const A = rows('افتراضات'), T = rows('التسترات');
  const sum = (vals) => (vals.every((v) => typeof v === 'number') ? Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100 : null);
  const st = {};
  const put = (k, v) => { if (typeof v === 'number' && isFinite(v)) st[k] = v; };
  put('alcohol_l', lab(A, /سعر لتر الكحول/));
  put('bottle_ml', lab(A, /حجم الزجاجة/));
  put('parts', sum([/^استيكر/, /^بخاخ/, /^قزاز/, /^كرتونة/, /^غطا/, /^تعبئة وتغليف/].map((re) => lab(A, re))) ?? lab(A, /مجموع المكونات/));
  put('order_pack', lab(A, /تغليف الشحن/));
  const fx = sum([/قسط القرض/, /اشتراك Claude/i, /الديزاينر/, /الدومين/, /^Shopify/].map((re) => lab(A, re))) ?? lab(A, /إجمالي مصاريف الشهر/);
  // المصاريف الثابتة بقت بتتعدّل من الإدارة بند بند، فالشيت مابقاش بيغيّرها
  void fx;
  put('tester_parts', sum([/قزازة التستر/, /استيكر التستر/, /تعبئة.*التستر/].map((re) => lab(T, re))));
  return { list, settings: st, qFallback };
}
// عطر جديد جاي من الشيت: صف في products بكمية صفر ومعلّم LOCAL (لسه مش على شوبيفاي)
function localProduct(x) {
  const stamp = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  return {
    id: 'local-' + stamp, handle: 'local-' + stamp,
    title: x.yaf, original: x.original || null,
    oil_price: x.oil_price ?? null, oil_g: x.oil_g ?? null,
    cost_manual: x.cost_manual ?? null,
    plan_status: x.plan_status || null, best_seller: !!x.best_seller,
    bottle_price: 0, tester_price: 0, have: 0, oil_stock_g: 0,
    shop_status: 'LOCAL', tracked: false, hidden: false,
  };
}
async function planDiff(plan) {
  const prods = S.products.filter((p) => p.shop_status !== 'GONE');
  const used = new Set(), match = new Map();
  for (const p of prods) {           // 1) بالاسم الأصلي
    if (!p.original) continue;
    const i = plan.list.findIndex((x, k) => !used.has(k) && near(nrm(x.original), nrm(p.original)));
    if (i >= 0) { used.add(i); match.set(p.id, i); }
  }
  for (const p of prods) {           // 2) باسم YAF
    if (match.has(p.id)) continue;
    const i = plan.list.findIndex((x, k) => !used.has(k) && (near(nrm(x.yaf), nrm(p.title)) || near(nrm(x.yaf), nrm(p.handle))));
    if (i >= 0) { used.add(i); match.set(p.id, i); }
  }
  const upd = [], lines = [];
  const f = (v) => (v == null ? '—' : g1(v));
  for (const [id, i] of match) {
    const p = prod(id), x = plan.list[i], ch = {}, txt = [];
    if (x.oil_price != null && +x.oil_price !== +p.oil_price) { ch.oil_price = x.oil_price; txt.push(`سعر الجرام ${f(p.oil_price)} ← ${f(x.oil_price)}`); }
    if (x.oil_g != null && +x.oil_g !== +p.oil_g) { ch.oil_g = x.oil_g; txt.push(`الجرامات ${f(p.oil_g)} ← ${f(x.oil_g)}`); }
    const cmOld = p.cost_manual == null || p.cost_manual === '' ? null : +p.cost_manual;
    if (x.cost_manual !== cmOld) { ch.cost_manual = x.cost_manual; txt.push(x.cost_manual != null ? `التكلفة: ${f(x.cost_manual)} (مكتوبة بإيد)` : 'التكلفة رجعت تتحسب بالمعادلة'); }
    if (x.plan_status && x.plan_status !== p.plan_status) { ch.plan_status = x.plan_status; txt.push(`${p.plan_status || '—'} ← ${x.plan_status}`); }
    if (x.best_seller !== !!p.best_seller) { ch.best_seller = x.best_seller; txt.push(x.best_seller ? 'بقى الأكثر مبيعًا' : 'اتشال من الأكثر مبيعًا'); }
    if (!p.original && x.original) { ch.original = x.original; txt.push(`الأصلي: ${x.original}`); }
    if (txt.length) { upd.push({ id, ...ch }); lines.push({ t: p.title, d: txt.join(' · ') }); }
  }
  // عطر في الشيت ومش على Shopify: بيتضاف للمخزون على طول بكمية صفر، ومعلّم إنه لسه مش مربوط
  const usedKeys = new Set([...match.values()].map((i) => nrm(plan.list[i].yaf)).filter(Boolean));
  const add = [], rec = [], fresh = [], dup = [];
  plan.list.forEach((x, i) => {
    if (used.has(i)) return;
    const key = nrm(x.yaf);
    if (key && usedKeys.has(key)) { dup.push(x.sheet); return; }
    if (key) usedKeys.add(key);
    add.push(localProduct(x));
    // لو إضافة العطر على products فشلت (صلاحيات قاعدة البيانات)، بيرجع يتخزن في recipes زي الأول
    rec.push({ yaf_name: x.yaf, original: x.original, oil_price: x.oil_price, oil_g: x.oil_g, plan_status: x.plan_status, best_seller: x.best_seller, cost_manual: x.cost_manual });
    fresh.push(x.sheet);
  });
  const sets = {}, setLines = [];
  for (const [k, v] of Object.entries(plan.settings)) {
    if (+S.settings[k] !== +v) {
      sets[k] = v;
      const label = (S.settingsRows || []).find((s) => s.key === k)?.label || k;
      setLines.push(`${label}: ${g1(S.settings[k])} ← ${g1(v)}`);
    }
  }
  const missing = prods.filter((p) => !match.has(p.id)).map((p) => p.title);
  return { upd, lines, add, rec, fresh, dup, sets, setLines, missing, total: plan.list.length, qFallback: !!plan.qFallback };
}
async function importSheet(file) {
  try {
    toast('بقرا الشيت…');
    await loadXLSX();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const plan = readPlan(wb);
    const d = await planDiff(plan);
    // تحذير لو الملف أقدم من آخر نسخة اترفعت
    const modified = wb.Props?.ModifiedDate ? new Date(wb.Props.ModifiedDate) : null;
    const L = (S.sheets || [])[0];
    const stale = modified && L && modified < new Date(L.at);
    const summary = [d.lines.length && `${d.lines.length} عطر`, d.setLines.length && `${d.setLines.length} إعداد`, d.add.length && `${d.add.length} عطر جديد`].filter(Boolean).join('، ') || 'من غير تغيير في الأرقام';
    const li = (a) => a.map((x) => `<li>${typeof x === 'string' ? `<bdi>${esc(x)}</bdi>` : `<b><bdi>${esc(x.t)}</bdi></b>: ${bidi(esc(x.d))}`}</li>`).join('');
    const nothing = !d.upd.length && !d.add.length && !Object.keys(d.sets).length;
    openModal(`<h3>شيت التسعير: <bdi>${esc(file.name)}</bdi></h3>
      ${stale ? `<div class="card out" style="font-size:14px"><b>خلي بالك:</b> الملف ده آخر تعديل فيه كان ${esc(dayLabel(modified))} ${tfmt.format(modified)}، قبل آخر نسخة اترفعت على الموقع (رفعها <b>${esc(who(L.by_email))}</b> ${esc(dayLabel(L.at))} ${tfmt.format(new Date(L.at))}). لو ده مش قصدك، الغي ونزّل آخر نسخة الأول.</div>` : ''}
      <p class="muted" style="margin-top:0">اتقرا ${d.total} عطر من الشيت. ده اللي هيتغيّر بس:</p>
      <div class="imp">
      ${d.lines.length ? `<b>عطور هتتحدّث (${d.lines.length})</b><ul>${li(d.lines)}</ul>` : ''}
      ${d.setLines.length ? `<b>الأرقام العامة (${d.setLines.length})</b><ul>${li(d.setLines)}</ul>` : ''}
      ${d.add.length ? `<b>عطور جديدة هتتضاف للمخزون (${d.add.length})</b><p class="muted">هتنزل في تاب المخزون بكمية صفر ومعلّمة «لسه مش على شوبيفاي»، وتحدّد الكمية بعدها. ولما تضيفها على Shopify وتعمل مزامنة هتتربط لوحدها.</p><ul>${li(d.add.map((r) => r.title + ' · ' + (r.oil_price != null ? r.oil_price + ' × ' + r.oil_g : 'تكلفة مكتوبة بإيد: ' + (r.cost_manual ?? '—'))))}</ul>` : ''}
      ${d.qFallback ? '<p class="err">مالقيتش عمود «تكلفة التصنيع» في الشيت، فقريت عمود Q زي الأول. راجع أسماء الأعمدة لو ده مش قصدك.</p>' : ''}
      ${d.missing.length ? `<details><summary>عطور على Shopify ومش لاقيها في الشيت (${d.missing.length})</summary><p class="muted">مش هيتغيّر فيها حاجة. لو موجودة في الشيت باسم تاني، اكتب اسمها في عمود "اسم البراند".</p><ul>${li(d.missing)}</ul></details>` : ''}
      ${d.dup.length ? `<details><summary>اتسابوا عشان الاسم متكرر (${d.dup.length})</summary><ul>${li(d.dup)}</ul></details>` : ''}
      </div>
      <p class="muted">أسعار البيع بتيجي من Shopify، والأوردرات القديمة بتفضل بتكلفتها وقت البيع.${d.sets.fixed_default != null ? ' الشهور اللي فاتت هتفضل بمصاريفها القديمة.' : ''}</p>
      ${nothing ? '<p class="muted">مفيش أي تغيير في الأرقام. الموقع ماشي على نفس أرقام الشيت. تقدر تحفظ الملف كآخر نسخة برضه (لو عدّلت حاجة تانية فيه زي العروض).</p>' : ''}
      <div class="row"><span class="grow"></span><button class="btn" data-a="close">إلغاء</button><button class="btn primary" id="impOk">${nothing ? 'احفظها كآخر نسخة' : 'طبّق واحفظها كآخر نسخة'}</button></div>`);
    $('#impOk').onclick = () => run(async () => {
      $('#impOk').disabled = true;
      let added = 0, addErr = null;
      if (d.add.length) {
        try { await API.addProducts(d.add); added = d.add.length; }
        catch (e) { addErr = e.message; }
      }
      const rec = addErr ? d.rec : []; // لو الإضافة فشلت، العطور الجديدة تتحفظ في قايمة الشيت زي الأول
      let r = null;
      if (!nothing || rec.length) r = await API.rpc('import_sheet', { p: { file: file.name, products: d.upd, recipes: rec, settings: d.sets } });
      await API.saveSheet(file, { modified: modified ? modified.toISOString() : null, changes: summary });
      closeModal(); await reload();
      const parts = [];
      if (r) { parts.push(`${r.products} عطر اتحدّث`); if (r.settings) parts.push(`${r.settings} إعداد`); }
      if (added) parts.push(`${added} عطر جديد نزل المخزون`);
      if (addErr) parts.push(`مقدرتش أضيف ${d.add.length} عطر على المخزون (${addErr})، فاتحفظوا في قايمة الشيت زي الأول`);
      toast(parts.length ? parts.join('، ') + '. والملف اتحفظ كآخر نسخة.' : 'الملف اتحفظ كآخر نسخة.');
      if (r || added) setTimeout(() => autoCosts(), 2500);
    });
  } catch (e) { toast('مشكلة في الشيت: ' + e.message); }
}

// ---------- الإعدادات ----------
// ---------- محتاج يتعدّل في الشيت ----------
// أي حاجة اتغيّرت في الإدارة بعد آخر شيت اترفع، والشيت كمان فيه نفس الرقم: لازم تتغيّر هناك عشان مايحصلش تضارب.
// القايمة بتتمسح لوحدها أول ما شيت جديد يترفع.
const SHEET_SETTINGS = { 'سعر لتر الكحول': 'افتراضات ← سعر لتر الكحول', 'حجم الزجاجة': 'افتراضات ← حجم الزجاجة (مل)', 'مكونات الزجاجة': 'افتراضات ← مكونات الزجاجة (استيكر، بخاخ، قزاز، كرتونة، غطا، تعبئة)', 'تغليف الشحن': 'افتراضات ← تغليف الشحن', 'مكونات التستر': 'التسترات ← مدخلات التستر' };
function sheetTodo() {
  const L = (S.sheets || [])[0]; if (!L) return [];
  const since = new Date(L.at).getTime(), out = [];
  for (const l of S.log || []) {
    if (new Date(l.at).getTime() <= since) continue;
    const note = String(l.note || '');
    if (l.what === 'product' && /سعر جرام الزيت|جرامات الزيت/.test(note)) {
      const p = prod(l.product_id), name = p ? (origOf(p) || p.title) : 'عطر';
      const where = [/سعر جرام الزيت/.test(note) ? 'عمود C (سعر جرام الزيت)' : '', /جرامات الزيت/.test(note) ? 'عمود D (التركيز %: الجرامات = التركيز × 50 ÷ 100)' : ''].filter(Boolean).join(' و');
      out.push({ l, t: `<bdi>${esc(p?.title || name)}</bdi>: ${esc(note.split(' · ').filter((x) => /الزيت/.test(x)).join(' · '))}`, where: `العطور ← صف <bdi>${esc(name)}</bdi> ← ${where}` });
    } else if (l.what === 'setting' && /^(مصروف ثابت|اتشال مصروف ثابت)/.test(note)) {
      out.push({ l, t: esc(note), where: 'افتراضات ← مصاريف الشهر (وتأكد إن الإجمالي = إجمالي الإدارة)' });
    } else if (l.what === 'setting') {
      const k = Object.keys(SHEET_SETTINGS).find((x) => note.startsWith(x));
      if (k) out.push({ l, t: esc(note), where: SHEET_SETTINGS[k] });
    }
  }
  return out;
}
function sheetTodoCard(full) {
  const td = sheetTodo(); if (!td.length) return '';
  if (!full) return `<div class="card low"><b>⚠️ فيه ${td.length} تعديل في الإدارة لسه ماتعملش في الشيت.</b> غيّره في الإكسيل عشان الشيت والإدارة يفضلوا زي بعض. <a href="#" data-a="tab" data-v="settings">شوف إيه هو</a></div>`;
  return `<div class="card low"><b>⚠️ محتاج يتعدّل في الشيت (${td.length})</b>
    <p class="muted" style="margin:4px 0 8px">اتغيّروا في الإدارة بعد آخر شيت اترفع. غيّرهم في الإكسيل وارفعه، والقايمة دي هتختفي لوحدها.</p>
    <ul class="vers">${td.map((x) => `<li>${x.t}<div class="p-sub">في الشيت: ${x.where} · ${esc(who(x.l.by_email))} · ${dayLabel(x.l.at)}</div></li>`).join('')}</ul></div>`;
}
function vSettings() {
  const rows = (S.settingsRows || []).filter((s) => !(s.key === 'fixed_default' && S.fixed) && !s.key.startsWith('rp_') && s.key !== 'costs_dirty').map((s) => `<label>${esc(s.label || s.key)}<input type="number" step="any" data-s="${s.key}" value="${S.settings[s.key]}"></label>`).join('');
  const L = (S.sheets || [])[0];
  const when = (d) => `${dayLabel(d)} ${tfmt.format(new Date(d))}`;
  return `<h2>شيت التسعير</h2>
  ${sheetTodoCard(true)}
  <div class="card form">
    ${L ? `<div class="row"><div class="grow"><b>آخر نسخة:</b> <bdi>${esc(L.name)}</bdi><div class="p-sub">رفعها ${esc(who(L.by_email))} · ${when(L.at)}${L.changes ? ' · ' + esc(L.changes) : ''}</div></div>
      <button class="btn" data-a="sheetdl" data-id="${L.id}">نزّل آخر نسخة</button></div>`
    : '<p class="muted" style="margin:0">لسه مفيش نسخة محفوظة على الموقع.</p>'}
    <p class="muted" style="margin:0">عشان تعدّل: نزّل آخر نسخة، وعدّل فيها في الإكسيل، وبعدين ارفعها هنا. هتشوف اللي هيتغيّر قبل ما يتطبّق، والملف هيتحفظ كآخر نسخة.</p>
    <label class="btn primary" style="text-align:center;cursor:pointer">رفع شيت التسعير (xlsx)<input id="sheetFile" type="file" accept=".xlsx,.xls" hidden></label>
    ${(S.sheets || []).length > 1 ? `<details><summary class="muted">النسخ اللي فاتت (${S.sheets.length - 1})</summary><ul class="vers">${S.sheets.slice(1).map((f) => `<li><a href="#" data-a="sheetdl" data-id="${f.id}"><bdi>${esc(f.name)}</bdi></a> <span class="muted">· ${esc(who(f.by_email))} · ${when(f.at)}</span></li>`).join('')}</ul></details>` : ''}
  </div>
  <h2>Shopify</h2>
  <div class="card form">
    <div class="row"><button class="btn" data-a="shop" data-v="test">اختبار الاتصال</button><button class="btn primary" data-a="shop" data-v="sync">مزامنة العطور من Shopify</button></div>
    <div class="row"><button class="btn" data-a="shop" data-v="webhooks">تجهيز نزول الأوردرات (مرة واحدة)</button><button class="btn" data-a="shop" data-v="push">ابعت كل الأعداد لـ Shopify</button></div>
    <div class="row"><button class="btn" data-a="shop" data-v="costs">حدّث التكلفة في Shopify</button></div>
    <p class="muted" style="margin:0">التكلفة (Cost per item) بتتحدّث لوحدها بعد رفع الشيت أو تعديل الزيت. الزرار ده لو عايز تحدّثها بإيدك.</p>
    <div class="row"><button class="btn danger" data-a="shop" data-v="track">شغّل تتبع المخزون على Shopify</button></div>
    <p class="muted" style="margin:0">قبل "شغّل التتبع": اكتب الأعداد الحقيقية في المخزون. بعده، أي عطر يوصل 0 بيبقى Out of Stock على الموقع لوحده. التستر مش متتبع.</p>
    <p id="shopOut" class="muted" style="margin:0;white-space:pre-wrap">${esc(S.syncMsg || '')}</p>
  </div>
  <h2>الأرقام</h2><div class="card form">${rows}</div>
  <h2>آخر التعديلات</h2><div class="card log"><ul>${logList('', 15)}</ul><div class="row" style="margin-top:8px"><span class="grow"></span><button class="btn sm" data-a="logall">كل التعديلات</button></div></div>
  <h2>حسابي</h2><form class="card form" id="pwform"><span class="muted">داخل بـ ${esc(S.user?.email || '')}</span>
    <label>باسورد جديد (8 حروف على الأقل)<input name="pw" type="password" minlength="8" autocomplete="new-password" dir="ltr" required></label>
    <div class="row"><span class="grow"></span><button class="btn">غيّر الباسورد</button></div></form>`;
}

// =====================================================================
// Modal / toast
// =====================================================================
function openModal(html, focus = true) {
  const keep = $('#modal').hidden ? 0 : $('#sheet').scrollTop;
  $('#sheet').innerHTML = html; $('#modal').hidden = false; $('#sheet').scrollTop = keep;
  if (focus) setTimeout(() => $('#sheet input, #sheet select')?.focus(), 50);
}
function closeModal() { $('#modal').hidden = true; $('#sheet').innerHTML = ''; S.rvIds = null; }
let toastT;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button id="undo">تراجع</button>' : ''}`;
  t.hidden = false;
  if (undo) $('#undo').onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), undo ? 6000 : 3000);
}
function ask(title, body, label, cb, danger) {
  openModal(`<h3>${esc(title)}</h3><p>${body}</p><div class="row"><span class="grow"></span><button class="btn" data-a="close">لأ</button><button class="btn ${danger ? 'danger' : 'primary'}" id="askOk">${esc(label)}</button></div>`);
  $('#askOk').onclick = () => { closeModal(); cb(); };
}
function numberBox(title, hint, value, cb, step = 1) {
  openModal(`<h3>${esc(title)}</h3><form class="form" id="nform"><p class="muted" style="margin:0">${hint}</p>
    <input id="nval" type="number" step="${step}" inputmode="decimal" value="${value}">
    <div class="row"><span class="grow"></span><button type="button" class="btn" data-a="close">إلغاء</button><button class="btn primary">حفظ</button></div></form>`);
  $('#nval').select();
  $('#nform').onsubmit = (e) => { e.preventDefault(); const v = parseFloat($('#nval').value); if (isNaN(v)) return; closeModal(); cb(v); };
}

// =====================================================================
// Actions
// =====================================================================
const run = async (fn) => { try { await fn(); } catch (e) { toast('حصلت مشكلة: ' + e.message); softReload(); } };
const replaceProduct = (p) => { if (!p) return; const i = S.products.findIndex((x) => x.id === p.id); if (i >= 0) S.products[i] = p; };

// =====================================================================
// التعديلات المستنية: مفيش حاجة بتتحفظ غير بعد المراجعة والتأكيد
// ops: {t:'have', id, d} | {t:'set', id, v} | {t:'sell', id, k, n} | {t:'status', oid, to}
// =====================================================================
S.pending = [];
function addPending(op) {
  if (S.saving) { toast('استنى لحد ما الحفظ يخلص'); return; }
  const P = S.pending;
  if (op.t === 'have') {
    const s = P.find((x) => x.t === 'set' && x.id === op.id);
    if (s) s.v = Math.max(0, s.v + op.d);
    else {
      const h = P.find((x) => x.t === 'have' && x.id === op.id);
      if (h) h.d += op.d; else P.push({ ...op });
    }
  } else if (op.t === 'set') {
    S.pending = P.filter((x) => !(x.id === op.id && (x.t === 'have' || x.t === 'set')));
    S.pending.push({ ...op });
  } else if (op.t === 'sell') {
    const s = P.find((x) => x.t === 'sell' && x.id === op.id && x.k === op.k);
    if (s) s.n += op.n; else P.push({ ...op });
  } else if (op.t === 'status') {
    S.pending = P.filter((x) => !(x.t === 'status' && x.oid == op.oid));
    const o = S.orders.find((x) => x.id == op.oid);
    if (o && o.status !== op.to) S.pending.push({ ...op });
  }
  S.pending = S.pending.filter((x) => !(x.t === 'have' && x.d === 0) && !(x.t === 'sell' && x.n <= 0));
  render();
}
const pOps = (id) => S.pending.filter((x) => x.id === id);
const pSold = (id, k) => S.pending.filter((x) => x.t === 'sell' && x.id === id && x.k === k).reduce((a, x) => a + x.n, 0);
const pStatus = (oid) => S.pending.find((x) => x.t === 'status' && x.oid == oid)?.to;
// الأرقام بعد الحفظ (عشان تبان قبل ما تتحفظ)
function project(p) {
  const ops = pOps(p.id), g = p.oil_g ?? 15;
  const s = ops.find((x) => x.t === 'set'), h = ops.find((x) => x.t === 'have');
  let have = s ? s.v : p.have, oil = +p.oil_stock_g || 0, oilUsed = 0;
  if (h) {
    const useOil = useOilFor(p, h.d);
    have = Math.max(0, have + h.d);
    if (useOil) { oilUsed = oilCounted(p) ? g * h.d : Math.min(oil, g * h.d); oil -= oilUsed; }
  }
  have = Math.max(0, have - pSold(p.id, 'bottle'));
  oil -= pSold(p.id, 'tester') * g * set('tester_ml', 10) / set('bottle_ml', 50); if (!oilCounted(p)) oil = Math.max(0, oil);
  return { have, oil, changed: ops.length > 0 };
}
const opCount = () => S.pending.reduce((a, x) => a + (x.t === 'have' ? Math.abs(x.d) : x.t === 'sell' ? x.n : 1), 0);

// ---------- شريط تحت الشاشة: مستني الحفظ / تراجع عن آخر حفظ ----------
function renderPbar() {
  const bar = $('#pbar'); if (!bar) return;
  const L = S.lastBatch && S.lastBatch.until > Date.now() ? S.lastBatch : null;
  if (S.saving) {
    bar.className = 'pbar';
    bar.innerHTML = '<span class="grow">⏳ بيحفظ… استنى ثانية ومتقفلش الصفحة</span>';
  } else if (S.pending.length) {
    bar.className = 'pbar';
    bar.innerHTML = `<span class="grow">عندك <b>${opCount()}</b> تعديل لسه ماتحفظش</span>
      <button class="btn sm" data-a="pclear">إلغاء الكل</button><button class="btn sm primary" data-a="review">راجع واحفظ</button>`;
  } else if (L) {
    const m = Math.ceil((L.until - Date.now()) / 60000);
    bar.className = 'pbar done';
    bar.innerHTML = `<span class="grow">${batchLine('اتحفظ', L.summary).replace('اتحفظ</b> حفظ', 'اتحفظ</b>')} <span class="muted">· التراجع متاح ${m} دقيقة</span></span>
      <button class="btn sm" data-a="undo">تراجع</button>`;
  } else { bar.className = 'pbar'; bar.innerHTML = ''; }
  bar.hidden = !bar.innerHTML;
  document.body.classList.toggle('has-pbar', !bar.hidden);
}
setInterval(renderPbar, 30000);
window.addEventListener('beforeunload', (e) => { if (S.pending.length) { e.preventDefault(); e.returnValue = ''; } });

// ---------- شاشة المراجعة ----------
function openReview() {
  if (!S.pending.length || S.saving) return;
  // العطور اللي كانت ظاهرة تفضل ظاهرة، حتى لو رقمها رجع زي ما كان
  const ids = [...new Set([...(S.rvIds || []), ...S.pending.filter((x) => x.id).map((x) => x.id)])];
  S.rvIds = ids;
  const rows = ids.map((id) => {
    const p = prod(id); if (!p) return '';
    const pr = project(p), lines = [];
    // أزرار + و− جوه المراجعة نفسها
    const step = (label, val, a, k = '') => `<div class="rv-step"><span class="grow">${label}</span>
      <button class="sbtn" data-a="${a}" data-id="${id}" data-k="${k}" data-d="-1" aria-label="ناقص">−</button><b class="rv-val"><bdi>${val}</bdi></b>
      <button class="sbtn plus" data-a="${a}" data-id="${id}" data-k="${k}" data-d="1" aria-label="زيادة">+</button></div>`;
    lines.push(step(`عندنا <span class="muted">(كان <bdi>${p.have}</bdi>)</span>`, pr.have, 'rvhave'));
    if (Math.abs(pr.oil - (+p.oil_stock_g || 0)) > 0.01) lines.push(`الزيت: <bdi>${g1(p.oil_stock_g)}</bdi> جم ← <b><bdi>${g1(pr.oil)}</bdi></b> جم`);
    const sb = pSold(id, 'bottle'), st = pSold(id, 'tester');
    if (sb) lines.push(step(`اتباع زجاجة <span class="muted">· ${money(sb * p.bottle_price)}</span>`, sb, 'rvsell', 'bottle'));
    if (st) lines.push(step(`اتباع تستر <span class="muted">· ${money(st * p.tester_price)}</span>`, st, 'rvsell', 'tester'));
    if (!lines.length) lines.push('<span class="muted">مفيش تغيير فعلي</span>');
    return `<div class="rv-item"><div class="row"><b class="grow"><bdi>${esc(p.title)}</bdi></b><button class="x" data-a="pdrop" data-id="${id}" aria-label="شيل">×</button></div>${lines.map((l) => `<div class="rv-line">${l}</div>`).join('')}</div>`;
  }).join('');
  const st = S.pending.filter((x) => x.t === 'status').map((x) => {
    const o = S.orders.find((y) => y.id == x.oid); if (!o) return '';
    const back = OUT(o.status) && !OUT(x.to), out = !OUT(o.status) && OUT(x.to);
    const n = o.items.filter((i) => i.kind === 'bottle').reduce((a, i) => a + i.qty, 0);
    const extra = back && n ? ` · ${n} زجاجة هترجع للمخزون` : out && n ? ` · ${n} زجاجة هتتخصم من المخزون` : '';
    return `<div class="rv-item"><div class="row"><b class="grow"><bdi>${esc(o.number || '#' + o.id)}</bdi> ${esc(o.customer || '')}</b><button class="x" data-a="sdrop" data-id="${o.id}" aria-label="شيل">×</button></div>
      <div class="rv-line">الحالة: ${STATUS[o.status]} ← <b>${STATUS[x.to]}</b>${extra}</div></div>`;
  }).join('');
  openModal(`<h3>راجع قبل الحفظ</h3>
    <p class="muted" style="margin-top:0">ده كل اللي هيتحفظ. عدّل الأرقام بـ + و−، أو دوس × عشان تشيل العطر كله.</p>
    <div class="rv">${rows}${st}</div>
    <label class="muted" style="display:grid;gap:4px;margin-top:10px">ليه؟ (اختياري)<input id="rvReason" value="${esc(S.rvReason || '')}" placeholder="جرد، بيعة لأحمد، زجاجة اتكسرت…"></label>
    <div class="row" style="margin-top:12px"><span class="grow"></span><button class="btn" data-a="close">رجوع أعدّل</button><button class="btn primary" id="rvSave">تمام، احفظ (${opCount()})</button></div>`, false);
  $('#rvReason').oninput = (e) => { S.rvReason = e.target.value; };
  $('#rvSave').onclick = () => { const r = $('#rvReason').value.trim(); S.rvReason = ''; closeModal(); run(() => savePending(r)); };
}

// ---------- الحفظ ----------
// سطر الحفظ: كل عطر في مربع لوحده بالعدد بتاعه
function batchLine(n, raw, verb = 'حفظ') {
  let [body, reason] = String(raw || '').split(' · السبب: ');
  const items = body.split('، ').filter(Boolean);
  let plus = 0;
  const cells = items.map((x) => {
    const m = x.match(/^(.*) ([+−])(\d+)(?: = (\d+))?$/);
    if (!m) return `<span class="bi"><bdi>${esc(x)}</bdi></span>`;
    if (m[2] === '+') plus += +m[3];
    return `<span class="bi ${m[2] === '+' ? 'up' : 'dn'}"><bdi>${esc(m[1])}</bdi> <b dir="ltr">${m[2]}${m[3]}</b>${m[4] != null ? ` <span class="muted">← بقى ${m[4]}</span>` : ''}</span>`;
  }).join('');
  return `<b>${n}</b> ${verb}${plus ? ` <b>${plus}</b> زجاجة` : ''}${items.length > 1 ? ` في ${items.length} عطر` : ''}${reason ? ` · <span class="muted">${esc(reason)}</span>` : ''}<div class="bgrid">${cells}</div>`;
}
function summarize(ops, after = {}) {
  const parts = [];
  for (const x of ops) {
    if (x.t === 'status') { const o = S.orders.find((y) => y.id == x.oid); parts.push(`${o?.number || '#' + x.oid}: ${STATUS[x.to]}`); continue; }
    const t = prod(x.id)?.title || '؟';
    if (x.t === 'set') parts.push(`${t} عندنا = ${x.v}`);
    if (x.t === 'have') parts.push(`${t} ${x.d > 0 ? '+' : '−'}${Math.abs(x.d)}${after[x.id] != null ? ' = ' + after[x.id] : ''}`);
    if (x.t === 'sell') parts.push(`اتباع ${x.n} ${x.k === 'tester' ? 'تستر' : 'زجاجة'} ${t}`);
  }
  return parts.join('، ');
}
async function savePending(reason) {
  if (S.saving) return;
  S.saving = true; renderPbar();
  try { await doSave(reason); } finally { S.saving = false; renderPbar(); }
}
async function doSave(reason) {
  const ops = [...S.pending];
  const batch = { orders: [], statuses: [], prods: {}, done: [] };
  const touched = new Set();
  setSync('busy');
  try {
    const ids = [...new Set(ops.filter((x) => x.id).map((x) => x.id))];
    for (const id of ids) {
      const p = prod(id), mine = ops.filter((x) => x.id === id);
      const snapHave = p.have, snapOil = +p.oil_stock_g || 0;
      let r = null;
      const s = mine.find((x) => x.t === 'set'), h = mine.find((x) => x.t === 'have');
      if (s) { r = await API.rpc('set_have', { p_id: id, p_value: s.v }); batch.done.push(s); }
      if (h) {
        const cur = r || p;
        const useOil = useOilFor(cur, h.d);
        r = await API.rpc('adjust_have', { p_id: id, p_delta: h.d, p_use_oil: useOil }); batch.done.push(h);
      }
      if (r) { batch.prods[id] = { haveDelta: r.have - snapHave, after: r.have, oilUsed: Math.max(0, snapOil - (+r.oil_stock_g || 0)) }; touched.add(id); }
      for (const x of mine.filter((y) => y.t === 'sell')) {
        const o = await API.rpc('create_order', { p: { source: 'quick', status: 'delivered', note: reason || null, items: [{ product_id: id, kind: x.k, qty: x.n }] } });
        batch.orders.push({ id: o.id, label: `اتباع ${x.n} ${x.k === 'tester' ? 'تستر' : 'زجاجة'} ${p.title}` }); (o.touched || []).forEach((t) => touched.add(t)); batch.done.push(x);
      }
    }
    for (const x of ops.filter((y) => y.t === 'status')) {
      const o = S.orders.find((y) => y.id == x.oid);
      const r = await API.rpc('set_order_status', { p_order: x.oid, p_status: x.to });
      batch.statuses.push({ oid: x.oid, from: o.status }); (r.touched || []).forEach((t) => touched.add(t)); batch.done.push(x);
    }
  } catch (e) {
    toast('اتحفظ جزء بس، والباقي لسه مستني: ' + e.message);
  }
  S.pending = ops.filter((x) => !batch.done.includes(x));
  if (batch.done.length) {
    const summary = summarize(batch.done, Object.fromEntries(Object.entries(batch.prods).map(([k, v]) => [k, v.after])));
    await API.logNote('batch', `${summary}${reason ? ' · السبب: ' + reason : ''}`).catch(() => {});
    S.lastBatch = { ...batch, summary, until: Date.now() + 10 * 60000, who: S.user?.email };
    try { localStorage.setItem('yafLastBatch', JSON.stringify(S.lastBatch)); } catch (_) {}
    if (!S.pending.length) toast('اتحفظ ✓');
  }
  await reload(); queuePush([...touched]);
}
// التراجع: تختار حاجة حاجة، أو ترجّع الكل
function batchUnits(b) {
  const u = [];
  for (const [id, x] of Object.entries(b.prods || {})) if (x.haveDelta || x.oilUsed > 0)
    u.push({ k: 'p', id, label: `${prod(id)?.title || '؟'} ${x.haveDelta >= 0 ? '+' : '−'}${Math.abs(x.haveDelta)}${x.after != null ? ' = ' + x.after : ''}` });
  (b.orders || []).forEach((o, i) => u.push({ k: 'o', i, label: typeof o === 'object' ? o.label : 'بيعة سريعة' }));
  (b.statuses || []).forEach((st, i) => { const o = S.orders.find((y) => y.id == st.oid); u.push({ k: 's', i, label: `${o?.number || '#' + st.oid}: يرجع ${STATUS[st.from] || st.from}` }); });
  return u;
}
async function undoUnits(b, units) {
  const touched = new Set(), gone = { o: new Set(), s: new Set() };
  for (const u of units) {
    if (u.k === 'p') {
      const x = b.prods[u.id];
      if (x.haveDelta) await API.rpc('adjust_have', { p_id: u.id, p_delta: -x.haveDelta, p_use_oil: false });
      if (x.oilUsed > 0) await API.rpc('adjust_oil', { p_id: u.id, p_delta: x.oilUsed });
      delete b.prods[u.id]; touched.add(u.id);
    } else if (u.k === 'o') {
      const o = b.orders[u.i], oid = typeof o === 'object' ? o.id : o;
      const r = await API.rpc('delete_order', { p_order: oid }).catch(() => null); (r?.touched || []).forEach((t) => touched.add(t)); gone.o.add(u.i);
    } else {
      const st = b.statuses[u.i];
      const r = await API.rpc('set_order_status', { p_order: st.oid, p_status: st.from }).catch(() => null); (r?.touched || []).forEach((t) => touched.add(t)); gone.s.add(u.i);
    }
  }
  b.orders = b.orders.filter((_, i) => !gone.o.has(i));
  b.statuses = b.statuses.filter((_, i) => !gone.s.has(i));
  await API.logNote('undo', units.map((u) => u.label).join('، ')).catch(() => {});
  const left = batchUnits(b);
  if (left.length) { b.summary = left.map((u) => u.label).join('، '); S.lastBatch = b; try { localStorage.setItem('yafLastBatch', JSON.stringify(b)); } catch (_) {} }
  else { S.lastBatch = null; try { localStorage.removeItem('yafLastBatch'); } catch (_) {} }
  await reload(); queuePush([...touched]);
  return left.length;
}
function undoBatch() {
  const b = S.lastBatch; if (!b || b.until < Date.now()) { renderPbar(); return; }
  const units = batchUnits(b);
  if (!units.length) { S.lastBatch = null; renderPbar(); return; }
  const m = Math.ceil((b.until - Date.now()) / 60000);
  openModal(`<h3>تراجع عن إيه؟</h3>
    <p class="muted" style="margin:0 0 8px">دوس «تراجع» جنب الحاجة اللي عايز ترجّعها بس، أو رجّع الكل. (متاح ${m} دقيقة)</p>
    <div class="ulist">${units.map((u, j) => `<div class="row urow"><span class="grow">${((h) => h.slice(h.indexOf('<div class="bgrid">')))(batchLine('', u.label, ''))}</span><button class="btn sm" data-u="${j}">تراجع</button></div>`).join('')}</div>
    <div class="row" style="margin-top:12px"><button class="btn" data-a="close">قفل</button><span class="grow"></span>${units.length > 1 ? '<button class="btn primary" id="uall">تراجع عن الكل</button>' : ''}</div>`);
  document.querySelectorAll('[data-u]').forEach((el) => el.onclick = () => {
    const u = units[+el.dataset.u]; closeModal();
    run(async () => { const left = await undoUnits(b, [u]); toast(`رجّعنا: ${u.label}`); if (left) undoBatch(); });
  });
  const all = $('#uall'); if (all) all.onclick = () => { closeModal(); run(async () => { await undoUnits(b, units); toast('رجعنا كل حاجة زي ما كانت'); }); };
}
// =====================================================================
// قول أو اكتب: "عندي 5 تورنادو و10 دومينانس، وبعت 2 فانيليا"
// =====================================================================
const AR_NAMES = {
  'Addicted to You': ['اديكتد تو يو', 'اديكتد'], 'Azure Island': ['ازور ايلاند', 'ازور'], 'Bare Elegance': ['بير اليجانس', 'بير اليجنس', 'اليجانس'],
  'Berry Girl': ['بيري جيرل', 'بيري جرل', 'بيري'], 'Caramel Veil': ['كراميل فيل', 'كاراميل فيل', 'كراميل', 'كاراميل'], 'Citrus Pulse': ['سيترس بالس', 'سيتروس بالس', 'سيترس'],
  'Clean Linen': ['كلين لينن', 'كلين لينين', 'كلين'], 'Cold Suede': ['كولد سويد', 'كولد'], 'Dark Apple': ['دارك ابل', 'دارك'], 'Desert Tonka': ['ديزرت تونكا', 'تونكا'],
  'Dominance': ['دومينانس', 'دومنانس', 'دومينانز', 'ديسيجن'], 'Don Black': ['دون بلاك'], 'Far Lands': ['فار لاندز', 'فار لاند', 'فارلاندز'],
  'Fire Grenade': ['فاير جرينيد', 'فاير جرنيد', 'فاير', 'سبايس بومب'], 'Fresh Mode': ['فريش مود'], 'Fruit Mirage': ['فروت ميراج', 'ميراج'],
  'Gilded Oud': ['جيلدد عود', 'جيلديد عود', 'جيلدد'], 'Ginger Pop': ['جينجر بوب', 'جنجر بوب'], 'Green Escape': ['جرين اسكيب', 'جرين'],
  'Honey Noir': ['هني نوار', 'هاني نوار', 'هني'], 'Horizon': ['هورايزن', 'هوريزون', 'هورايزون'], 'Iron Roman': ['ايرون رومان', 'ايرون'],
  'Lavender Knight': ['لافندر نايت', 'لافندر'], 'Loud Luxe': ['لاود لوكس', 'لاود'], 'Luna Myst': ['لونا ميست', 'لونا'],
  'Majestic Bukur': ['ماجستيك بخور', 'ماجيستك بخور', 'ماجستيك', 'بخور'], 'Mate Woods': ['ميت وودز', 'ماتي وودز', 'مات وودز'], 'Maverick': ['مافريك', 'ميفريك', 'مافيريك'],
  'Moon Pudding': ['مون بودينج', 'مون بودنج', 'مون'], 'Night Toast': ['نايت توست'], 'Orange Sky': ['اورنج سكاي', 'اورانج سكاي', 'اورنج'],
  'Pear Spark': ['بير سبارك', 'سبارك'], 'Pink Cloud': ['بينك كلاود', 'بينك', 'يارا'], 'Rose Queen': ['روز كوين', 'روز', 'ديلينا'],
  'Royal Valley': ['رويال فالي', 'رويال'], 'Ruby Tea': ['روبي تي', 'روبي'], 'Sand Amber': ['ساند امبر', 'ساند'], 'Sarai': ['سراي', 'ساراي'],
  'Sicrocco': ['سيروكو', 'سيكروكو', 'سكروكو', 'سيروكّو'], 'Silk Paradox': ['سيلك بارادوكس', 'سيلك'], 'Soft Cashmere': ['سوفت كشمير', 'كشمير'],
  'Spice Praline': ['سبايس برالين', 'برالين'], 'Sugar Palm': ['شوجر بالم', 'شوجار بالم', 'سوجر بالم'], 'Sugar Roma': ['شوجر روما', 'شوجار روما', 'سوجر روما'],
  'Sweet Crime': ['سويت كرايم', 'سكاندال'], 'Tofan': ['طوفان', 'توفان', 'بحار'], 'Tornado': ['تورنادو', 'تورنيدو', 'تورناضو'], 'Vanguard': ['فانجارد', 'فانجرد'],
  'Vanilla Addiction': ['فانيليا اديكشن', 'فانيلا اديكشن', 'فانيليا', 'فانيلا'], 'Velour': ['فيلور'], 'White Whisper': ['وايت ويسبر', 'وايت'],
};
// الأسامي الأصلية بالعربي، زي ما الصوت ممكن يكتبها
const AR_ORIG = {
  'Addicted to You': ['سترونجر ويذ يو', 'سترونجر وذ يو', 'سترونجر'], 'Azure Island': ['مارتينيك', 'عثمانطوس'], 'Bare Elegance': ['روز اميره', 'روز اميرا'],
  'Berry Girl': ['بربري هير', 'بيربري هير'], 'Caramel Veil': ['كايالي', 'فانيليا تمانيه وعشرين'], 'Citrus Pulse': ['سيترس وود', 'ستروس وود'],
  'Clean Linen': ['روسيندو ماتيو', 'روزيندو ماتيو', 'روسيندو'], 'Cold Suede': ['جانيميد', 'جانيميدي'], 'Dark Apple': ['لايتون', 'ليتون'],
  'Desert Tonka': ['اريبيانز تونكا', 'عربيانز تونكا'], 'Dominance': ['ديسيجن', 'ديسيشن', 'ديسيجين'], 'Don Black': ['ايل بادرينو', 'بادرينو'],
  'Far Lands': ['اوتلاندز', 'اوت لاندز'], 'Fire Grenade': ['سبايس بومب'], 'Fresh Mode': ['باسيفيك تشيل', 'باسيفيك'], 'Fruit Mirage': ['اربا بورا', 'ايربا بورا'],
  'Gilded Oud': ['نوستوس'], 'Ginger Pop': ['انجينيوس جينجر', 'انجينيس جنجر'], 'Green Escape': ['بارادايس جاردن', 'باراديس جاردن'],
  'Honey Noir': ['لومال الكسير', 'لو مال اليكسير', 'لومال اليكسير'], 'Horizon': ['اماجينيشن', 'امجنيشن', 'ايماجينيشن'], 'Iron Roman': ['بورن ان روما اومو', 'روما اومو'],
  'Lavender Knight': ['لومال لو بارفان', 'لو مال بارفان', 'لومال بارفيوم'], 'Loud Luxe': ['فاكينج فابيولس', 'فابيولس', 'فابيولوس'], 'Luna Myst': ['لالونا', 'لا لونا'],
  'Majestic Bukur': ['لادور بخور', 'لادور'], 'Mate Woods': ['ماتسوكيتا', 'ماتسوكتا'], 'Maverick': ['بلو تاليزمان', 'بلو تيلزمان', 'بلو تالزمان', 'بلو'],
  'Moon Pudding': ['انجلز شير', 'انجلز شير', 'انجلز'], 'Night Toast': ['سترونجر ابسوليوتلي', 'ابسوليوتلي'], 'Orange Sky': ['ستيلار تايمز', 'ستيلر تايمز'],
  'Pear Spark': ['لا بيل', 'لابيل'], 'Pink Cloud': ['يارا بينك'], 'Rose Queen': ['ديلينا', 'دلينا'], 'Royal Valley': ['امبريال فالي', 'امبيريال فالي'],
  'Ruby Tea': ['هيبيسكس مهاجد', 'هيبيسكس', 'مهاجد'], 'Sand Amber': ['بلوند امبر', 'بلوند'], 'Sarai': ['جايدنس', 'جيدانس', 'جايدانس'],
  'Sicrocco': ['صحاري', 'صحرا', 'سهارا'], 'Silk Paradox': ['برادا بارادوكس', 'بارادوكس'], 'Soft Cashmere': ['بربري بودي', 'بيربري بودي'],
  'Spice Praline': ['الطاير', 'التاير', 'الثاير'], 'Sugar Palm': ['فيري سكسي ناو', 'فيري سكسي'], 'Sugar Roma': ['بورن ان روما', 'بورن ان روما اكسترادوز'],
  'Sweet Crime': ['سكاندال'], 'Tofan': ['بحار'], 'Tornado': ['بوا امبريال', 'بوا امبيريال'], 'Vanguard': ['بربري هيرو', 'هيرو'],
  'Vanilla Addiction': ['فانيليا باودر', 'فانيلا باودر'], 'Velour': ['نبراس'], 'White Whisper': ['فالايا', 'فالاية'],
};
// "الحروف الساكنة": الصوت بيلخبط في الحروف المتحركة، بس الباقي بيفضل قريب (بلوتة لازما ≈ بلو تاليزمان)
const SKMAP = { ث: 'ت', ط: 'ت', ذ: 'ز', ظ: 'ز', ص: 'س', ض: 'د', ق: 'ك', غ: 'ج', v: 'f', w: '', y: '' };
const skel = (s) => arNorm(s).replace(/[^\p{L}\p{N}]/gu, '').replace(/[اويىهءعaeiou]/g, '')
  .replace(/./g, (c) => (c in SKMAP ? SKMAP[c] : c)).replace(/(.)\1+/g, '$1');
const arNorm = (s) => String(s || '').toLowerCase()
  .replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const NUMW = { واحد: 1, واحده: 1, وحده: 1, اتنين: 2, اثنين: 2, تنين: 2, اتنان: 2, تلاته: 3, ثلاثه: 3, تلات: 3, ثلاث: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5,
  سته: 6, سبعه: 7, سبع: 7, تمانيه: 8, ثمانيه: 8, تمن: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, حداشر: 11, اتناشر: 12, تلتاشر: 13, اربعتاشر: 14, خمستاشر: 15,
  ستاشر: 16, سبعتاشر: 17, تمنتاشر: 18, تسعتاشر: 19, عشرين: 20, تلاتين: 30, اربعين: 40, خمسين: 50, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const TWO = /^(زجاجتين|ازازتين|قزازتين|تسترين)$/;
const UNIT = /^(زجاجه|زجاجات|ازازه|ازايز|قزازه|قزايز|حته|حتت|bottle|bottles)$/;
const VERB = [
  ['set', /^(عندي|عندنا|عندك|فيه|موجود|موجوده|موجودين|جرد|الجرد|الرف|بقوا|بقي|فاضل|فاضلين|have)$/],
  ['add', /^(زود|زودت|زودنا|ضيف|ضفت|ضفنا|عبيت|عبينا|عبي|عملت|عملنا|جهزت|جهزنا|add|added)$/],
  ['sub', /^(نقص|نقصت|نقصنا|شيل|شلت|اتكسر|اتكسرت|اتكسروا|باظ|باظت|ضاع|ضاعت|تالف|remove)$/],
  ['sell', /^(بعت|بعنا|بيعت|اتباع|اتباعت|اتباعوا|باع|باعو|باعت|بيعه|sold|sell)$/],
];
const TESTER = /^(تستر|تيستر|تسترات|tester|testers)$/;
const STOP = new Set(['من', 'في', 'و', 'كمان', 'تاني', 'بتاع', 'بتاعه', 'بتوع', 'و', 'يا', 'انا', 'احنا', 'الحمد', 'لله', 'كده', 'بس', 'خلاص', 'النهارده', 'امبارح', 'دول', 'ده', 'دي', 'منهم', 'منه', 'منها', 'كل', 'واحد', 'and', 'of']);
function aliasTable() {
  const T = [];
  for (const p of S.products.filter((x) => x.shop_status !== 'GONE' && !notForSale(x))) {
    const names = [p.title, p.original, ...(AR_NAMES[p.title] || []), ...(AR_ORIG[p.title] || [])].filter(Boolean);
    for (const n of names) T.push({ id: p.id, key: arNorm(n).replace(/[^\p{L}\p{N}]/gu, ''), sk: skel(n), words: arNorm(n).split(/\s+/).length });
  }
  return T;
}
function matchName(T, s) {
  const k = s.replace(/[^\p{L}\p{N}]/gu, ''); if (k.length < 2) return null;
  const ex = T.filter((a) => a.key === k);
  if (ex.length) return [...new Set(ex.map((a) => a.id))].length === 1 ? { id: ex[0].id } : null;
  if (k.length < 4) return null;
  const pick = (c) => {
    if (!c.length) return null;
    const best = c.filter((x) => x.d === c[0].d), ids = [...new Set(best.map((x) => x.id))];
    return ids.length === 1 ? { id: ids[0], fuzzy: true } : { amb: ids };
  };
  // 1) فرق حرف أو اتنين في الكتابة
  const tol = k.length >= 7 ? 2 : 1;
  const r1 = pick(T.map((a) => ({ id: a.id, d: lev(a.key, k) })).filter((x) => x.d <= tol).sort((a, b) => a.d - b.d));
  if (r1) return r1;
  // 2) بالحروف الساكنة (للي الصوت كتبه غلط)
  const sk = skel(k); if (sk.length < 3) return null;
  const stol = sk.length >= 5 ? 1 : 0;
  return pick(T.filter((a) => a.sk.length >= 3).map((a) => ({ id: a.id, d: lev(a.sk, sk) })).filter((x) => x.d <= stol).sort((a, b) => a.d - b.d));
}
function suggest(T, s) {
  const k = s.replace(/[^\p{L}\p{N}]/gu, '');
  const best = {};
  for (const a of T) { const d = lev(a.key, k) / Math.max(a.key.length, k.length); if (best[a.id] == null || d < best[a.id]) best[a.id] = d; }
  return Object.entries(best).sort((a, b) => a[1] - b[1]).slice(0, 3).filter((x) => x[1] < 0.6).map((x) => x[0]);
}
function parseSpeech(text) {
  const T = aliasTable();
  const W = arNorm(text).replace(/[،,.؛;:!؟?\n]+/g, ' ، ').replace(/(\d+)/g, ' $1 ').split(/\s+/).filter(Boolean);
  const out = [], unknown = [];
  let verb = 'set', num = null, unit = false, kind = 'bottle';
  const numOf = (w) => (/^\d+$/.test(w) ? +w : NUMW[w] ?? (TWO.test(w) ? 2 : null));
  for (let i = 0; i < W.length; i++) {
    let w = W[i];
    if (w === '،') continue;
    const variants = [w]; if (w.length > 2 && w.startsWith('و')) variants.push(w.slice(1));
    let done = false;
    for (const v of variants) {
      const vb = VERB.find((x) => x[1].test(v)); if (vb) { verb = vb[0]; done = true; break; }
      if (TESTER.test(v)) { kind = 'tester'; done = true; break; }
      const n = numOf(v); if (n != null) { num = n; if (TWO.test(v)) unit = true; done = true; break; }
      if (UNIT.test(v)) { unit = true; done = true; break; }
    }
    if (done) continue;
    // اسم عطر: جرّب 3 كلمات، وبعدين 2، وبعدين 1
    // الأول بالاسم المظبوط (3 كلمات، 2، 1)، وبعدين بالتقريب
    let hit = null, used = 0;
    for (const exactOnly of [true, false]) {
      for (let n = 3; n >= 1 && !hit; n--) {
        if (i + n > W.length) continue;
        const seg = W.slice(i, i + n);
        if (seg.includes('،') || seg.slice(1).some((x) => STOP.has(x) || numOf(x) != null || VERB.some((v) => v[1].test(x)))) continue;
        for (const first of [seg[0], seg[0].startsWith('و') && seg[0].length > 2 ? seg[0].slice(1) : null].filter(Boolean)) {
          const m = matchName(T, [first, ...seg.slice(1)].join(''));
          if (exactOnly && m && m.fuzzy) continue;
          if (m && m.id) { hit = m; used = n; break; }
          if (!exactOnly && m && m.amb && n === 1) { hit = m; used = 1; break; }
        }
      }
      if (hit) break;
    }
    if (hit && hit.id) {
      let q = num;
      if (q == null && i + used < W.length) { const nx = numOf(W[i + used]); if (nx != null) { q = nx; used++; } }
      if (q == null && (unit || verb !== 'set')) q = 1;
      out.push({ verb, kind, id: hit.id, qty: q, fuzzy: hit.fuzzy });
      num = null; unit = false; kind = 'bottle'; i += used - 1;
    } else if (hit && hit.amb) {
      unknown.push({ word: W[i], verb, kind, qty: num ?? (verb !== 'set' ? 1 : null), ids: hit.amb });
      num = null; unit = false; kind = 'bottle';
    } else if (!STOP.has(w) && w.length >= 3) {
      if (num != null || unit) { unknown.push({ word: w, verb, kind, qty: num ?? 1, ids: suggest(T, w) }); num = null; unit = false; kind = 'bottle'; }
    }
  }
  return { out, unknown };
}
const VERB_AR = { set: 'عندنا =', add: 'زوّد', sub: 'نقّص', sell: 'اتباع' };
function chatLine(x) {
  const pp = prod(x.id);
  const t = esc(pp?.title || '؟') + (pp?.original ? ` <span class="muted">(${esc(pp.original)})</span>` : '');
  if (x.qty == null) return `<bdi>${t}</bdi>: <span class="neg">مش فاهم العدد</span>`;
  if (x.verb === 'sell') return `<bdi>${t}</bdi>: اتباع ${x.qty} ${x.kind === 'tester' ? 'تستر' : 'زجاجة'}`;
  if (x.verb === 'set') return `<bdi>${t}</bdi>: عندنا = <b>${x.qty}</b>`;
  return `<bdi>${t}</bdi>: ${x.verb === 'add' ? 'زوّد' : 'نقّص'} <b>${x.qty}</b>`;
}
function openChat() {
  openModal(`<h3>اكتب اللي عندك</h3>
    <p class="muted" style="margin-top:0">مثال: "عندي 5 Tornado و10 Dominance، وبعت 2 Vanilla Addiction، وبعت تستر White Whisper". الأسامي بالإنجليزي أو بالعربي.</p>
    <textarea id="chatText" rows="3" placeholder="اكتب هنا…"></textarea>
    <div class="row" style="margin-top:8px"><span class="grow"></span><button class="btn primary" id="chatGo">افهم</button></div>
    <div id="chatOut"></div>`);
  $('#chatGo').onclick = () => {
    const txt = $('#chatText').value.trim(); if (!txt) return;
    const r = parseSpeech(txt);
    S._chat = r;
    const bad = r.out.filter((x) => x.qty == null);
    $('#chatOut').innerHTML = `<div class="chat-res">
      ${r.out.length ? `<b>فهمت كده:</b><ul>${r.out.map((x, i) => `<li>${chatLine(x)}${x.fuzzy ? ' <span class="pill">تقريبًا</span>' : ''} <button class="x" data-a="cdrop" data-i="${i}">×</button></li>`).join('')}</ul>` : '<p class="muted">مافهمتش أي عطر. جرّب تكتب الاسم بالإنجليزي أو بالعربي.</p>'}
      ${r.unknown.map((u, j) => `<p class="unk">مافهمتش "<bdi>${esc(u.word)}</bdi>"${u.ids.length ? '، قصدك:' : ''} ${u.ids.map((id) => `<button class="btn sm" data-a="cpick" data-j="${j}" data-id="${id}"><bdi>${esc(prod(id)?.title || '')}</bdi></button>`).join(' ')}</p>`).join('')}
      ${bad.length ? '<p class="err">فيه عطور من غير عدد. اكتب العدد قبل الاسم، مثلًا "عندي 5 تورنادو".</p>' : ''}
      ${r.out.length ? `<div class="row"><span class="grow"></span><button class="btn primary" data-a="cadd">ضيفهم وراجع</button></div>` : ''}</div>`;
  };
}
function chatToPending() {
  const r = S._chat; if (!r) return;
  for (const x of r.out) {
    if (x.qty == null) continue;
    if (x.verb === 'set') addPending({ t: 'set', id: x.id, v: x.qty });
    else if (x.verb === 'add') addPending({ t: 'have', id: x.id, d: x.qty });
    else if (x.verb === 'sub') addPending({ t: 'have', id: x.id, d: -x.qty });
    else addPending({ t: 'sell', id: x.id, k: x.kind, n: x.qty });
  }
  S._chat = null; closeModal(); openReview();
}
function costMsg(r) {
  let m = r.updated ? `التكلفة اتحدّثت في Shopify لـ ${r.updated} منتج (${r.variants} سعر).` : 'التكلفة في Shopify مظبوطة، مفيش حاجة اتغيرت.';
  if (r.skipped?.length) m += `\nمالهمش سعر زيت: ${r.skipped.join('، ')}`;
  if (r.errors?.length) m += '\nفيه غلط:\n' + r.errors.join('\n');
  return m;
}
// بعد رفع الشيت أو تعديل الزيت: التكلفة في Shopify تتحدّث لوحدها (من غير ما توقف الشغل)
const COST_KEYS = new Set(['alcohol_l', 'bottle_ml', 'parts', 'tester_ml', 'tester_parts', 'tola_g', 'tola_parts']);
async function autoCosts(ids) {
  if (DEMO) return;
  try {
    const r = await API.shop('costs', ids);
    if (r.updated || r.errors?.length) toast(costMsg(r).split('\n')[0] + (r.errors?.length ? ` · ${r.errors.length} غلط (شوف السجل)` : ''));
  } catch (e) { toast('مقدرتش أحدّث التكلفة في Shopify: ' + e.message); }
}
async function shopAction(v) {
  const labels = { test: 'اختبار الاتصال', sync: 'المزامنة', webhooks: 'تجهيز الأوردرات', push: 'بعت الأعداد', track: 'تشغيل التتبع', costs: 'تحديث التكلفة' };
  const go = async () => {
    setSync('busy'); const out = $('#shopOut'); if (out) out.textContent = labels[v] + '...';
    try {
      const r = await API.shop(v, v === 'push' || v === 'track' ? S.products.filter((p) => !byG(p) && (p.web_mode || 'auto') === 'auto' && p.shop_status !== 'LOCAL' && p.shop_status !== 'GONE').map((p) => p.id) : undefined);
      let msg = '';
      if (v === 'test') msg = 'متوصل بـ ' + r.shop.name + ' (' + r.shop.myshopifyDomain + ')';
      if (v === 'sync') msg = `اتجاب ${r.products} عطر، و${r.matched} اتربط ببيانات الزيت من الشيت${r.gone ? `، و${r.gone} اتشال من Shopify` : ''}.`;
      if (v === 'webhooks') msg = r.webhooks.join('\n');
      if (v === 'push') msg = `اتبعت ${r.pushed} عطر.` + (r.errors.length ? '\n' + r.errors.join('\n') : '');
      if (v === 'costs') msg = costMsg(r);
      if (v === 'track') msg = `التتبع اشتغل على ${r.tracked} عطر.` + (r.errors.length ? '\n' + r.errors.join('\n') : '');
      setSync(r.errors?.length ? 'err' : 'ok', msg);
      if (v === 'sync' || v === 'track') await reload(); else render();
    } catch (e) { setSync('err', e.message); render(); }
  };
  if (v === 'track') {
    const total = sellable().reduce((a, p) => a + p.have, 0);
    ask('تشغيل تتبع المخزون على Shopify', `ده هيبعت الأعداد اللي هنا (${fmt(total)} زجاجة) لـ Shopify، ويخلّي أي عطر عدده 0 يبقى Out of Stock على الموقع.<br><b>اتأكد إنك كتبت الأعداد الحقيقية الأول.</b>`, 'شغّل', go, true);
  } else await go();
}

// ---------- events ----------
document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { S.view = tab.dataset.tab; S.rtab = 'month'; render(); syncUrl(); scrollTo(0, 0); return; }
  if (e.target.id === 'modal') { closeModal(); return; }
  if (!e.target.closest('.pk')) document.querySelectorAll('.pk-list').forEach((l) => { l.hidden = true; });
  const el = e.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a, id = el.dataset.id, v = el.dataset.v;
  if (el.tagName === 'A') e.preventDefault();
  switch (a) {
    case 'tab': S.view = v; S.rtab = 'month'; if (el.dataset.f) S.filter = el.dataset.f; render(); syncUrl(); break;
    case 'pkpick': {
      const row = el.closest('.item-row'), p = prod(id);
      row.querySelector('[data-i=p]').value = id;
      row.querySelector('[data-i=pq]').value = p ? p.title + (origOf(p) ? ' — ' + origOf(p) : '') : '';
      row.querySelector('.pk-list').hidden = true;
      const a = isMusk(p) ? Math.max(availOf(p), availOf(p, 'tola')) : availOf(p), av = row.querySelector('.pk-avail');
      av.hidden = false; av.className = 'pk-avail' + (a > 0 ? '' : ' out');
      av.textContent = a > 0 ? (isMusk(p) ? `المتاح: ${availOf(p, 'tola')} تولة أو ${availOf(p)} برفان (${g1(p.oil_stock_g)} جم)` : `المتاح: ${a}`) : 'المتاح: 0 — خلص من المخزون';
      const q = row.querySelector('[data-i=q]'); q.max = String(a); if (+q.value > a) q.value = a > 0 ? a : 1;
      const u = row.querySelector('[data-i=u]'); delete u.dataset.touched;
      calcForm(); break;
    }
    case 'hardrefresh': hardRefresh(); break;
    case 'logout': run(API.logout).then(() => location.reload()); break;
    case 'shipedit': {
      const o = S.orders.find((x) => String(x.id) === String(id));
      numberBox('تكلفة الشحن علينا', `المحافظة: ${esc(o?.city || 'مش مكتوبة')} · زون المحافظة: ${zoneCost(o?.city) == null ? 'مش معروف' : money(zoneCost(o?.city))}. اكتب الرقم اللي البراند دفعه.`, o?.shipping_cost ?? 0, (n) => run(async () => { await API.update('orders', id, { shipping_cost: Math.max(0, n) }); await reload(); render(); toast('تسجلت تكلفة الشحن'); }), 5);
      break;
    }
    case 'sadd': saleAdd(id, el.dataset.k, +el.dataset.d); break;
    case 'sfilter': S.sfilter = v; S.sq = ''; render(); break;
    case 'scheck': openCheckout(); break;
    case 'sclear': if (!S.selling) { S.sale = newSale(); keepSale(); closeModal(); render(); } break;
    case 'sdone': finishSale(); break;
    case 'filter': S.filter = v; render(); syncUrl(); break;
    case 'mvopen': S.mv = { dir: 'out', who: mvOther()[0], q: '', lines: {} }; mvOpen(); break;
    case 'mvdir': if (S.mv && !S.mv.busy && S.mv.dir !== v) { S.mv.dir = v; mvOpen(); } break;
    case 'mvwho': if (S.mv && !S.mv.busy) { S.mv.who = v; mvOpen(); } break;
    case 'mvadd': { const x = S.mv; if (!x || x.busy) break; const n = Math.max(0, (x.lines[id] || 0) + +el.dataset.d); if (n) x.lines[id] = n; else delete x.lines[id]; mvPaint(); break; }
    case 'mvsave': mvSave(); break;
    case 'whosel': S.whoSel = S.whoSel === v ? '' : v; render(); break;
    case 'whomove': { const p = prod(id), from = el.dataset.from; if (!p || !from) break; S.whoSugOpen = true; run(async () => { await API.rpc('move_holding', { p_id: id, p_from: from, p_to: v, p_n: 1 }); await reload(); toast(`اتنقلت زجاجة ${p.title} من ${who(from)} لـ ${who(v)} ✓`); }); break; }
    case 'goowed': S.view = 'orders'; S.omonth = 'all'; S.ofilter = 'owed'; render(); scrollTo(0, 0); break;
    case 'paid': { const o = S.orders.find((x) => x.id === +id); if (!o || OWED(o) === (v === '0')) break; run(async () => { await API.rpc('set_collected', { p_order: +id, p_yes: v === '1' }); await reload(); toast(v === '1' ? 'الفلوس اتحصلت ✓' : 'اتسجل إن الفلوس لسه ماتحصلتش'); }); break; }
    case 'smode': S.sale.mode = v; keepSale(); openCheckout(); renderSellBar(); $('#scheck [data-sx="' + v + '"]')?.focus(); break;
    case 'spaid': S.sale.paid = v; keepSale(); openCheckout(); break;
    case 'ofilter': S.ofilter = v; render(); break;
    case 'rmonth': S.rmonth = v; render(); break;
    case 'open': S.open = S.open === id ? null : id; render(); break;
    case 'have': { S.counted?.add(id); const p = prod(id); if (+el.dataset.d < 0 && project(p).have <= 0) break; addPending({ t: 'have', id, d: +el.dataset.d }); break; }
    case 'review': openReview(); break;
    case 'pclear': ask('إلغاء كل التعديلات؟', `${opCount()} تعديل لسه ماتحفظش هيتشالوا.`, 'إلغاء الكل', () => { S.pending = []; render(); }, true); break;
    case 'pdrop': S.pending = S.pending.filter((x) => x.id !== id); S.rvIds = (S.rvIds || []).filter((x) => x !== id); render(); if (S.pending.length) openReview(); else closeModal(); break;
    case 'sdrop': S.pending = S.pending.filter((x) => !(x.t === 'status' && x.oid == id)); render(); if (S.pending.length) openReview(); else closeModal(); break;
    case 'undo': undoBatch(); break;
    case 'chat': openChat(); break;
    case 'cdrop': S._chat.out.splice(+el.dataset.i, 1); el.closest('li').remove(); break;
    case 'cpick': { const u = S._chat.unknown[+el.dataset.j]; S._chat.out.push({ verb: u.verb, kind: u.kind, id, qty: u.qty }); el.closest('.unk').innerHTML = '✓ ' + chatLine(S._chat.out[S._chat.out.length - 1]); break; }
    case 'cadd': chatToPending(); break;
    case 'unsell': {
      if (pSold(id, el.dataset.k) <= 0) { toast('مفيش بيعة لسه ماتحفظتش هنا. عشان تلغي بيعة اتحفظت، امسح الأوردر بتاعها من الأوردرات.'); break; }
      addPending({ t: 'sell', id, k: el.dataset.k, n: -1 }); break;
    }
    case 'rvhave': {
      const d = +el.dataset.d;
      if (d < 0 && project(prod(id)).have <= 0) break;
      addPending({ t: 'have', id, d });
      S.pending.length ? openReview() : closeModal(); break;
    }
    case 'rvsell': {
      const d = +el.dataset.d, k = el.dataset.k;
      if (d > 0 && k === 'bottle' && project(prod(id)).have <= 0) { toast('مفيش زجاجات كفاية في "عندنا"'); break; }
      addPending({ t: 'sell', id, k, n: d });
      S.pending.length ? openReview() : closeModal(); break;
    }
    case 'sethave': {
      const p = prod(id), now = p.have;
      if (S.pending.some((x) => x.id === id)) { toast('فيه تعديلات على العطر ده مستنية الحفظ. احفظها الأول.'); break; }
      openModal(`<h3>${esc(p.title)}</h3><form class="form" id="nform"><p class="muted" style="margin:0">عندنا دلوقتي <b>${now}</b>${holds(id).length ? ` (${holdTxt(id)})` : ''}. اكتب عدد الزجاجات اللي عبّيتوها أو اللي هتنقصها بس (مش العدد كله).</p>
        <input id="nval" type="number" min="1" step="1" inputmode="numeric" placeholder="مثلاً 20">
        <div class="row" style="gap:6px">${[5, 10, 20, 50].map((n) => `<button type="button" class="chip" data-n="${n}">${n}</button>`).join('')}</div>
        <label class="row" style="align-items:center">عند مين؟ ${holderSelect('h', myEmail())}</label>
        <div class="row"><button type="button" class="btn" data-a="close">إلغاء</button><span class="grow"></span><button type="button" class="btn" id="nminus">− نقّص</button><button class="btn primary">+ زوّد</button></div>
        <a href="#" class="muted" data-a="setcount" data-id="${id}" style="font-size:13px">ولا عايز تكتب العدد كله (جرد)؟</a></form>`);
      $('#nval').focus();
      $('#nform').querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => { $('#nval').value = b.dataset.n; $('#nval').focus(); }; });
      const go = (sign) => {
        const n = Math.round(parseFloat($('#nval').value)), h = $('#nform').h.value, hq = S.hold?.[id]?.[h] || 0;
        if (!(n > 0)) { toast('اكتب رقم الأول'); return; }
        if (sign < 0 && n > hq) { toast(`${who(h)} عنده ${hq} بس`); return; }
        const d = sign * n;
        S.counted?.add(id);
        closeModal();
        run(async () => {
          const useOil = useOilFor(p, d);
          replaceProduct(await API.rpc('adjust_have_by', { p_id: id, p_delta: d, p_use_oil: useOil, p_holder: h }));
          await reload(); queuePush([id]);
          toast(`كان عندنا ${now} — ${d > 0 ? 'زوّدت' : 'نقّصت'} ${n} ${d > 0 ? 'عند' : 'من عند'} ${who(h)} — بقى ${prod(id).have} ✓`);
        });
      };
      $('#nform').onsubmit = (e) => { e.preventDefault(); go(1); };
      $('#nminus').onclick = () => go(-1);
      break;
    }
    case 'holder': {
      const p = prod(id), e0 = v, q0 = S.hold?.[id]?.[e0] || 0;
      openModal(`<h3>${esc(p.title)} عند <bdi>${esc(who(e0))}</bdi>: ${q0}</h3>
        <form class="form" id="mvform"><b>نقل زجاجات لحد تاني</b>
          <div class="row"><input name="n" type="number" min="1" max="${q0}" step="1" inputmode="numeric" placeholder="كام" style="width:90px"> لـ ${holderSelect('to', people().find((x) => x !== e0))}<button class="btn primary">انقل</button></div></form>
        <form class="form" id="cform"><b>جرد: اكتب اللي عند <bdi>${esc(who(e0))}</bdi> فعلًا</b>
          <div class="row"><input name="n" type="number" min="0" step="1" inputmode="numeric" value="${q0}" style="width:90px"><button class="btn">حفظ الجرد</button></div></form>
        <div class="row"><span class="grow"></span><button class="btn" data-a="close">قفل</button></div>`);
      $('#mvform').onsubmit = (ev) => { ev.preventDefault(); const f = ev.target, n = Math.round(+f.n.value);
        if (!(n > 0) || n > q0) { toast(`اكتب رقم من 1 لـ ${q0}`); return; }
        closeModal(); run(async () => { await API.rpc('move_holding', { p_id: id, p_from: e0, p_to: f.to.value, p_n: n }); await reload(); toast(`اتنقل ${n} من ${who(e0)} لـ ${who(f.to.value)} ✓`); }); };
      $('#cform').onsubmit = (ev) => { ev.preventDefault(); const n = Math.round(+ev.target.n.value); if (!(n >= 0)) return;
        closeModal(); run(async () => { replaceProduct(await API.rpc('set_holding', { p_id: id, p_holder: e0, p_value: n })); await reload(); queuePush([id]); toast(`جرد ${who(e0)}: بقى ${n} ✓`); }); };
      break;
    }
    case 'webmode': {
      const p = prod(id); if ((p.web_mode || 'auto') === v) break;
      const go = () => run(async () => { replaceProduct(await API.rpc('set_web_mode', { p_id: id, p_mode: v })); render(); toast(`${p.title}: ${WEB[v]} ✓ الموقع بيتحدّث خلال دقايق`); });
      if (v === 'hidden') ask('تشيله من الموقع؟', `<bdi>${esc(p.title)}</bdi> هيختفي من الموقع خالص، ولينكه مش هيفتح. الكمية هنا زي ما هي، وتقدر ترجّعه في أي وقت.`, 'شيله', go, true); else go();
      break;
    }
    case 'setcount': { S.counted?.add(id); const p = prod(id); numberBox(`جرد ${p.title}`, 'اكتب عدد الزجاجات الجاهزة اللي على الرف كله. الزيت مش هيتخصم.', p.have, (n) => run(async () => { replaceProduct(await API.rpc('set_have', { p_id: id, p_value: Math.round(n) })); render(); queuePush([id]); })); break; }
    case 'oil': {
      const p = prod(id);
      openModal(`<h3>زيت ${esc(p.title)}</h3><p class="muted">${!oilCounted(p) ? 'لسه مااتوزنش. اوزنه مرة، وبعدها الموقع يحسبه لوحده.' : +p.oil_stock_g < -0.5 ? `عبّيت بزيت أكتر من المتسجل بـ<b>${g1(-p.oil_stock_g)} جم</b>. يبقى فيه فاتورة ماتسجلتش، أو الوزنة اللي فاتت كانت غلط.` : `المفروض عندك <b>${g1(p.oil_stock_g)} جم</b>، يكفي ${Math.floor((p.oil_stock_g || 0) / (p.oil_g || 15))} زجاجة.`}</p>
        <div class="form"><button class="btn primary" data-a="oilbuy" data-id="${id}">اشترينا زيت (بيتسجل مصروف)</button>
        <button class="btn" data-a="oilfix" data-id="${id}">اوزن واكتب اللي عندك (من غير مصروف)</button>
        <button class="btn" data-a="close">إلغاء</button></div>`);
      break;
    }
    case 'gowait': S.view = 'orders'; S.ofilter = 'wait'; S.omonth = 'all'; render(); scrollTo(0, 0); break;
    case 'toship': run(async () => { await API.rpc('set_to_ship', { p_order: +id, p_wait: v === '1' }); await reload(); toast(v === '1' ? 'رجع «لسه هيتشحن»' : 'اتشحن ✓ دلوقتي محسوب في البيع'); }); break;
    case 'quick': openQuick(); break;
    case 'qsell': closeModal(); S.view = 'sell'; render(); scrollTo(0, 0); break;
    case 'qfill': openFill(id); break;
    case 'qbuy': expenseForm('oil'); break;
    case 'qexp': expenseForm('other'); break;
    case 'oilall': openOilCount(); break;
    case 'oilbuy': expenseForm('oil', id); break;
    case 'oilfix': { const p = prod(id); numberBox(`${isMusk(p) ? 'مسك' : 'جرد زيت'} ${p.title} (جرام)`, `اكتب الجرامات اللي عندك فعلًا. ده مش بيتسجل كمصروف.`, g1(Math.max(0, p.oil_stock_g || 0)).replace(/,/g, ''), (n) => run(async () => { replaceProduct(await (byG(p) ? API.rpc('adjust_oil', { p_id: id, p_delta: n - (p.oil_stock_g || 0) }) : API.rpc('set_oil_count', { p_id: id, p_value: Math.max(0, n) }))); render(); }), 'any'); break; }
    case 'newexp': expenseForm(); break;
    case 'ekind': { const f = $('#eform'); const pid = f?.product_id?.value || ''; expenseForm(v, pid); break; }
    case 'delpurchase': {
      const x = S.purchases.find((y) => y.id == id);
      ask('مسح المصروف؟', `${esc(x.item)} · ${money(x.total)}${x.added_g > 0 ? `<br>الـ${g1(x.added_g)} جم هيتشالوا من رصيد الزيت.` : ''}`, 'امسح', () => run(async () => { await API.rpc('delete_purchase', { p_id: +id }); await reload(); toast('المصروف اتمسح'); }), true);
      break;
    }
    case 'rtab': S.rtab = v; render(); break;
    case 'rploss': S.view = 'report'; S.rtab = 'scents'; S.rp = {}; S.rpKind = 'one'; S.rpFilt = 'bad'; S.rpq = ''; render(); syncUrl(); scrollTo(0, 0); break;
    case 'rpkind': S.rpKind = v; render(); break;
    case 'rpfilt': S.rpFilt = S.rpFilt === v ? '' : v; rpDraw(); break;
    case 'rpreset': S.rp = {}; render(); break;
    case 'rpsave': el.disabled = true; run(async () => {
      try {
        const x = rpNow();
        for (const k of Object.keys(RP)) if (x[k] !== +rpSaved(k)) { await API.saveSetting('rp_' + k, x[k]); S.settings['rp_' + k] = x[k]; }
        if (!set('rp_saved', 0)) { await API.saveSetting('rp_saved', 1); S.settings.rp_saved = 1; }
        S.rp = {}; render(); toast('الأرقام اتحفظت ✓');
      } finally { el.disabled = false; }
    }); break;
    case 'expmonth': S.emonth = v; S.view = 'expenses'; render(); break;
    case 'sell': {
      const p = prod(id);
      if (el.dataset.k === 'bottle' && project(p).have <= 0) { toast('مفيش زجاجات من ' + p.title + '. زوّد "عندنا" الأول.'); break; }
      addPending({ t: 'sell', id, k: el.dataset.k, n: 1 }); break;
    }
    case 'fxedit': S.fxEdit = true; render(); break;
    case 'fxcancel': S.fxEdit = false; render(); break;
    case 'fxsave': {
      const card = $('#fxCard'); if (!card) break;
      const ch = []; let bad = '';
      card.querySelectorAll('[data-fxrow]').forEach((r) => {
        const f = S.fixed.find((x) => x.id == r.dataset.fxrow); if (!f) return;
        const name = r.querySelector('[data-fxn]').value.trim(), amount = +r.querySelector('[data-fxa]').value || 0;
        if (r.querySelector('[data-fxd]').checked) ch.push({ del: f, line: `هيتشال: ${esc(f.name)} (${fmt(f.amount)})` });
        else if (!name) bad = 'فيه بند من غير اسم';
        else if (name !== f.name || amount !== +f.amount) ch.push({ row: { ...f, name, amount }, line: `${esc(f.name)}: ${fmt(f.amount)} ← ${name !== f.name ? esc(name) + ' ' : ''}${fmt(amount)}` });
      });
      const nn = card.querySelector('[data-fxnew-n]').value.trim(), na = +card.querySelector('[data-fxnew-a]').value || 0;
      if (nn) ch.push({ row: { name: nn, amount: na, sort: 99 }, line: `بند جديد: ${esc(nn)} ${fmt(na)}` });
      else if (na) bad = 'اكتب اسم البند الجديد';
      if (bad) { toast(bad); break; }
      if (!ch.length) { S.fxEdit = false; render(); toast('مفيش تغيير'); break; }
      const after = fixedCash() + ch.reduce((a, c) => a + (c.del ? -(+c.del.amount || 0) : (+c.row.amount || 0) - (c.row.id ? +S.fixed.find((x) => x.id === c.row.id).amount || 0 : 0)), 0);
      ask('تحفظ التعديلات دي؟', ch.map((c) => c.line).join('<br>') + `<br><br>المجموع: ${fmt(fixedCash())} ← <b>${fmt(after)}</b> في الشهر. الشهور اللي فاتت بتفضل على القديم.`, 'احفظ', () => run(async () => {
        await pinPastMonths();
        for (const c of ch) { if (c.del) await API.delFixed(c.del.id); else await API.saveFixed(c.row); }
        S.fxEdit = false; await reload();
        openModal('<h3>اتحفظ ✓</h3><p>غيّر نفس الرقم في الشيت كمان عشان مايحصلش تضارب:<br><b>افتراضات ← مصاريف الشهر</b></p><p class="muted">لحد ما تعمل كده، هيفضل ظاهر في "محتاج يتعدّل في الشيت" في الإعدادات.</p><div class="row"><span class="grow"></span><button class="btn primary" data-a="close">تمام</button></div>');
      }));
      break;
    }
    case 'hide': run(async () => { replaceProduct(await API.update('products', id, { hidden: !prod(id).hidden })); render(); }); break;
    case 'status': addPending({ t: 'status', oid: +id, to: v }); break;
    case 'delorder': ask('مسح الأوردر؟', 'استخدمه بس لو الأوردر اتسجل غلط. لو العميل رفض، دوس "رفض" بدل المسح. المخزون هيرجع زي ما كان.', 'امسح', () => run(async () => { const r = await API.rpc('delete_order', { p_order: +id }); await reload(); queuePush(r.touched); }), true); break;
    case 'neworder': orderForm(); break;
    case 'editorder': { const o = S.orders.find((x) => String(x.id) === String(id)); if (o) orderForm(o); break; }
    case 'addrow': $('#irows').insertAdjacentHTML('beforeend', S._row); break;
    case 'rmrow': if (document.querySelectorAll('.item-row').length > 1) { el.closest('.item-row').remove(); calcForm(); } break;
    case 'close': closeModal(); break;
    case 'shop': shopAction(v); break;
    case 'logall': openLog(); break;
    case 'reqs': openReqs(); break;
    case 'reqdone': run(async () => { await API.reqDone([+id]); S.reqs = S.reqs.filter((r) => r.id !== +id); render(); openReqs(); toast('تمام'); }); break;
    case 'siteedit': S.siteEdit = { hero: [0, 1, 2, 3, 4].map((i) => S.site.hero[i] || ''), picks: [0, 1, 2, 3, 4, 5].map((i) => S.site.picks?.[i] || '') }; openSite(); break;
    case 'sheetdl': run(async () => {
      const f = S.sheets.find((x) => x.id == id);
      const url = await API.sheetUrl(f);
      const a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
    }); break;
    case 'logwho': S.logWho = v || ''; openLog(); break;
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'sq') { S.sq = t.value; $('#sgrid').outerHTML = sellList(); return; }
  if (t.dataset.ssrc) { const l = S.sale.lines.find((x) => x.id === t.dataset.ssrc && x.k === 'bottle'); if (l) { l.src = t.value; keepSale(); t.closest('.s-src').classList.toggle('ask', !srcOf(l).cur); $('#serr').textContent = ''; } return; }
  if (t.dataset.sx) { S.sale[t.dataset.sx] = t.value; keepSale(); $('#stot').innerHTML = saleTotals(); $('#sdone').textContent = doneTxt(); renderSellBar(); return; }
  if (t.dataset.rpi) { S.rp[t.dataset.rpi] = t.value; rpDraw(); return; }
  if (t.id === 'rpq') { S.rpq = t.value; rpDraw(); return; }
  if (t.id === 'q') { S.q = t.value; const box = $('#slist'); if (S.view === 'stock' && box) { const tmp = document.createElement('div'); tmp.innerHTML = vStock(); box.replaceWith(tmp.querySelector('#slist')); } else render(); return; }
  if (t.closest('#eform')) { if (t.name === 'unit_price') t.dataset.touched = '1'; if (t.name === 'product_id') { delete t.form.unit_price.dataset.touched; fillOilPrice(); } calcExp(); return; }
  if (t.dataset.i === 'pq') { pkFilter(t.closest('.item-row'), t.value); return; }
  if (t.dataset.i === 'q') {
    const r = t.closest('.item-row'), pr = prod(r.querySelector('[data-i=p]').value);
    const kd = r.querySelector('[data-i=k]').value;
    if (pr && (kd === 'bottle' || kd === 'tola')) { const a = availOf(pr, kd); if (+t.value > a) t.value = Math.max(a, 1); }
  }
  if (t.closest('#oform')) { if (t.dataset.i === 'u' || t.name === 'discount') t.dataset.touched = '1'; if (t.dataset.i === 'k' || t.dataset.i === 'p') { const u = t.closest('.item-row').querySelector('[data-i=u]'); delete u.dataset.touched; } calcForm(); }
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.site) { siteSwap(e.target.dataset.site, +e.target.dataset.i, e.target.value); return; }
  const t = e.target;
  if (t.form?.id === 'oform' && t.name === 'source') {
    const f = t.form, sel = f.elements.status, was = f.dataset.wasHand === '1';
    if (sel) sel.value = handStatus(t.value, sel.value, was);
    f.dataset.wasHand = INSTANT.has(t.value) ? '1' : '';
    f.querySelectorAll('[data-i=u]').forEach((u) => delete u.dataset.touched); // السعر يتملي من جديد حسب نوع الحركة
    calcForm();
  }
  if (t.dataset.pmix) { run(async () => { try { await API.rpc('set_pack_mix', { p_item: +t.dataset.pmix, p_first: +t.value }); toast('اتعدّل والجرامات اتظبطت ✓'); } finally { await reload(); } }); return; }
  if (t.dataset.hitem && t.value) { run(async () => { await API.rpc('set_item_holder', { p_item: +t.dataset.hitem, p_holder: t.value }); await reload(); toast(`اتسجل إنها من عند ${who(t.value)} ✓`); }); return; }
  if (t.id === 'omonth') { S.omonth = t.value; render(); }
  if (t.id === 'emonth') { S.emonth = t.value; render(); }
  if (t.id === 'sheetFile' && t.files?.[0]) { const f = t.files[0]; t.value = ''; importSheet(f); }
  if (t.closest('#eform') && t.name === 'product_id') { delete t.form.unit_price.dataset.touched; fillOilPrice(); calcExp(); }
  if (t.dataset.f) run(async () => { const v = t.value === '' ? null : +t.value; replaceProduct(await API.update('products', t.dataset.id, { [t.dataset.f]: v })); await reload(); toast(/oil_(g|price)/.test(t.dataset.f) ? 'اتحفظ · غيّره في الشيت كمان (صفحة العطور)' : 'اتحفظ'); if (/oil_(g|price)|cost_manual/.test(t.dataset.f)) setTimeout(() => autoCosts([t.dataset.id]), 2500); });
  if (t.dataset.s) run(async () => { await API.saveSetting(t.dataset.s, +t.value); S.settings[t.dataset.s] = +t.value; toast('اتحفظ'); if (COST_KEYS.has(t.dataset.s)) autoCosts(); });
  if (t.dataset.m) run(async () => {
    const k = t.dataset.m, f = t.dataset.mf, cur = S.months[k] || { month: k + '-01', ads: 0, other: 0 };
    const row = { month: k + '-01', fixed: cur.fixed ?? null, ads: +cur.ads || 0, other: +cur.other || 0, [f]: t.value === '' ? null : +t.value };
    await API.saveMonth(row); S.months[k] = row; render(); toast('اتحفظ');
  });
});
document.addEventListener('toggle', (e) => { const rid = e.target.dataset?.rp; if (rid) S.rpOpen[e.target.open ? 'add' : 'delete'](rid); if (e.target.id === 'planDet') S.planOpen = e.target.open; if (e.target.id === 'whoSug') S.whoSugOpen = e.target.open; }, true);
document.addEventListener('submit', (e) => {
  if (e.target.id === 'siteform') {
    e.preventDefault(); const b = e.target.querySelector('.primary'); if (b.disabled) return; b.disabled = true; b.textContent = 'بيتحفظ…';
    API.site({ action: 'save', hero: S.siteEdit.hero, picks: S.siteEdit.picks.filter(Boolean) })
      .then((d) => { S.site = { ...S.site, ...d }; closeModal(); render(); toast('اتحفظ. هيظهر على الموقع خلال دقايق.'); })
      .catch((er) => { b.disabled = false; b.textContent = 'حفظ'; toast(er.message); });
    return;
  }
  if (e.target.id === 'eform') {
    e.preventDefault();
    const f = e.target, kind = f.kind.value;
    const p = { kind, qty: +f.qty.value || 0, unit_price: +f.unit_price.value || 0, note: f.note.value || null };
    if (f.at.value && f.at.value !== new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)) p.at = new Date(f.at.value + 'T12:00:00').toISOString();
    if (kind === 'oil') { p.product_id = f.product_id.value; p.add_to_stock = f.add_to_stock.checked; p.update_price = !!f.update_price?.checked && !$('#updPrice').hidden; p.unit = 'جم'; }
    else { p.item = f.item.value.trim(); if (kind === 'materials') p.unit = /لتر/.test(p.item) ? 'لتر' : 'قطعة'; }
    if (kind === 'oil' && !p.product_id) { $('#eerr').textContent = 'اختار العطر'; return; }
    if (!p.qty || (!p.unit_price && kind !== 'other')) { $('#eerr').textContent = 'اكتب الكمية والسعر'; return; }
    run(async () => { await API.rpc('add_purchase', { p }); closeModal(); await reload(); toast('المصروف اتسجل: ' + money(p.qty * p.unit_price)); });
    return;
  }
  if (e.target.id === 'pwform') { e.preventDefault(); run(async () => { await API.setPassword(e.target.pw.value); e.target.reset(); toast('الباسورد اتغيّر'); }); return; }
  if (e.target.id !== 'oform') return;
  e.preventDefault();
  const f = e.target, items = [];
  f.querySelectorAll('.item-row').forEach((r) => {
    const pid = r.querySelector('[data-i=p]').value; if (!pid) return;
    items.push({ product_id: pid, kind: r.querySelector('[data-i=k]').value, qty: +r.querySelector('[data-i=q]').value || 1, unit_price: +r.querySelector('[data-i=u]').value || 0 });
  });
  if (!items.length) { $('#oerr').textContent = 'اختار عطر واحد على الأقل'; return; }
  if (!$('#giftBox').hidden && f.elements.gift.value) items.push({ product_id: f.elements.gift.value, kind: 'tester', qty: 1, unit_price: 0 });
  // الحالة لافتة بس — كل العطور بتتباع عادي. القيد الوحيد هو المتاح في المخزون.
  const need = {};
  items.forEach((i) => { if (i.kind === 'bottle' && !byG(prod(i.product_id))) need[i.product_id] = (need[i.product_id] || 0) + i.qty; });
  let stockErr = '';
  const editId = f.dataset.id ? +f.dataset.id : null, old = editId ? S.orders.find((x) => x.id === editId) : null;
  const back = {}; // اللي هيرجع للمخزون لما الأوردر القديم يتشال
  if (old && OUT(old.status)) old.items.forEach((i) => { if (i.kind === 'bottle' && i.product_id && !byG(prod(i.product_id))) back[i.product_id] = (back[i.product_id] || 0) + i.qty; });
  const waitSel = f.elements.status.value === 'wait', willOut = waitSel || OUT(f.elements.status.value);
  for (const [pid, n] of Object.entries(need)) {
    if (!willOut) break;
    const pr = prod(pid); if (!pr) continue;
    const a = availOf(pr) + (back[pid] || 0);
    if (a <= 0) { stockErr = `«${pr.title}» المتاح منه 0 — مش هينفع يتسجل بيع. سجّل الكمية من تاب المخزون الأول.`; break; }
    if (n > a) { stockErr = `«${pr.title}» المتاح منه ${a} بس، وانت كاتب ${n}. قلّل العدد.`; break; }
  }
  // المسك: نجمع الجرامات المطلوبة (تولة + برفان من نفس الرصيد)
  if (willOut && !stockErr) {
    const tg = set('tola_g', 6), gNeed = {}, gBack = {};
    items.forEach((i) => { const m = prod(i.product_id); if (isMusk(m) && i.kind !== 'tester') gNeed[m.id] = (gNeed[m.id] || 0) + i.qty * (i.kind === 'tola' ? tg : m.oil_g || 15); });
    if (old && OUT(old.status)) old.items.forEach((i) => Object.entries(i.grams || {}).forEach(([k, g]) => { gBack[k] = (gBack[k] || 0) + +g; }));
    const left = (id) => (+prod(id)?.oil_stock_g || 0) + (gBack[id] || 0) - (gNeed[id] || 0);
    for (const id of Object.keys(gNeed)) if (left(id) < 0) { stockErr = `«${prod(id).title}» محتاج ${g1(gNeed[id])} جم، والمتاح ${g1(left(id) + gNeed[id])} جم بس.`; break; }
    if (!stockErr) for (const i of items) {
      const k = prod(i.product_id); if (!isPack(k)) continue;
      const can = k.pack_from.reduce((a, id) => a + Math.max(0, Math.floor(left(id) / tg)), 0);
      if (i.qty * (k.pack_tolas || 3) > can) { stockErr = `«${k.title}» محتاج ${i.qty * (k.pack_tolas || 3)} تولات، والمتاح ${can}.`; break; }
    }
  }
  if (stockErr) { $('#oerr').textContent = stockErr; return; }
  const fe = f.elements, val = (n) => (fe[n] ? fe[n].value : '');
  const sub0 = items.reduce((a, i) => a + i.qty * i.unit_price, 0), sh = autoShip(f, sub0);
  const offer = +val('discount') || 0, extra = extraAmt(f, sub0 - offer);
  const p = {
    source: val('source'), status: waitSel ? 'sent' : val('status'), customer: val('customer') || null, phone: val('phone') || null, city: val('city') || null,
    discount: offer + extra, extra_discount: extra, shipping_paid: sh.paid, free_shipping: sh.free, note: val('note') || null, items,
    shipping_cost: sh.cost,
  };
  const save = () => run(async () => { const r = editId ? await API.rpc('update_order', { p_order: editId, p }) : await API.rpc('create_order', { p }); if (p.status === 'sent') await API.rpc('set_to_ship', { p_order: editId || r.id, p_wait: waitSel }); closeModal(); await reload(); queuePush(r.touched); toast(editId ? 'الأوردر اتعدّل' : 'الأوردر اتسجل'); });
  save();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

// =====================================================================
// Boot
// =====================================================================
function newPasswordBox(forced) {
  openModal(`<h3>${forced ? 'اكتب باسورد جديد' : 'غيّر الباسورد'}</h3>
    <form class="form" id="npform"><p class="muted" style="margin:0">داخل بـ <bdi>${esc(S.user?.email || '')}</bdi>. الباسورد 8 حروف أو أرقام على الأقل.</p>
    <label>الباسورد الجديد<input name="a" type="password" minlength="8" autocomplete="new-password" dir="ltr" required></label>
    <label>اكتبه تاني<input name="b" type="password" minlength="8" autocomplete="new-password" dir="ltr" required></label>
    <div class="row"><span class="grow"></span><button class="btn primary">احفظ الباسورد</button></div>
    <p class="err" id="nperr"></p></form>`);
  $('#npform').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    if (f.a.value !== f.b.value) { $('#nperr').textContent = 'الباسوردين مش زي بعض'; return; }
    try { await API.setPassword(f.a.value); closeModal(); toast('الباسورد اتغيّر. المرة الجاية ادخل بيه.'); }
    catch (err) { $('#nperr').textContent = err.message; }
  };
}
async function start() {
  S.user = await API.session();
  if (S.user && RECOVERY) { history.replaceState(null, '', location.pathname); boot(); newPasswordBox(true); return; }
  if (!S.user) {
    $('#login').hidden = false;
    // نسيت الباسورد
    const showForgot = (on) => { $('#loginForm').hidden = on; $('#forgotForm').hidden = !on; if (on) { $('#fgEmail').value = $('#lgEmail').value; $('#fgMsg').textContent = ''; $('#fgEmail').focus(); } };
    $('#forgotBtn').onclick = () => showForgot(true);
    $('#backBtn').onclick = () => showForgot(false);
    $('#forgotForm').onsubmit = async (e) => {
      e.preventDefault();
      const b = e.target.querySelector('button[type=submit]'); b.disabled = true;
      const msg = $('#fgMsg');
      try {
        await API.resetPassword($('#fgEmail').value.trim());
        msg.style.color = ''; msg.textContent = 'لو الإيميل ده متسجل عندنا، هيوصلك لينك خلال دقيقة. افتحه من نفس الموبايل أو الكمبيوتر، واستخدمه على طول. وبص في الـ Spam لو مالقيتهوش.';
      } catch (err) {
        msg.style.color = 'var(--bad)';
        msg.textContent = /rate limit|too many/i.test(err.message) ? 'اتبعت لينكات كتير في وقت قصير. استنى ساعة وجرّب تاني، واستخدم آخر لينك يوصلك بس.' : 'حصلت مشكلة: ' + err.message;
      }
      b.disabled = false;
    };
    if (LINK_ERROR) {
      $('#lgErr').textContent = /expired|otp/i.test(LINK_ERROR)
        ? 'لينك تغيير الباسورد انتهى أو اتستخدم قبل كده. ابعت واحد جديد واستخدمه على طول.'
        : 'اللينك ده مش شغال. ابعت لينك جديد.';
      history.replaceState(null, '', location.pathname);
    }
    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault(); $('#lgErr').textContent = '';
      const b = e.target.querySelector('button'); b.disabled = true;
      try { S.user = await API.login($('#lgEmail').value.trim(), $('#lgPass').value); $('#login').hidden = true; boot(); }
      catch (err) { $('#lgErr').textContent = /invalid/i.test(err.message) ? 'الإيميل أو الباسورد غلط' : err.message; }
      b.disabled = false;
    };
    return;
  }
  boot();
}
async function boot() {
  $('#app').hidden = false;
  $('#demoBar').hidden = !DEMO;
  // التراجع عن آخر حفظ بيفضل متاح 10 دقايق، حتى لو الصفحة اتحدّثت
  try {
    const L = JSON.parse(localStorage.getItem('yafLastBatch') || 'null');
    if (L && L.until > Date.now() && L.who === S.user?.email) S.lastBatch = L;
  } catch (_) {}
  try { await reload(); loadSale(); render(); }
  catch (e) { $('#view').innerHTML = `<div class="empty">مقدرتش أجيب البيانات: ${esc(e.message)}<br>لو الحساب ده مش من الـ3 المسموح لهم، مش هيشوف حاجة.</div>`; }
  restoreCarry();
  API.subscribe(softReload);
  // إعداد تكلفة اتغيّر من برّه الموقع: حدّث التكلفة على Shopify مرة واحدة
  if (!DEMO && set('costs_dirty', 0) === 1) (async () => {
    try { const r = await API.shop('costs'); if (!r.errors?.length) { await API.saveSetting('costs_dirty', 0); S.settings.costs_dirty = 0; } toast(costMsg(r).split('\n')[0]); }
    catch (e) { toast('مقدرتش أحدّث التكلفة في Shopify: ' + e.message); }
  })();
}
// ---------- refresh: button, pull-down, auto-update ----------
const MY_V = (document.currentScript && (document.currentScript.src.match(/v=(\d+)/) || [])[1]) || '';
function goFresh() {
  if (S.pending.length) { try { localStorage.setItem('yafCarry', JSON.stringify({ who: S.user?.email || '', at: Date.now(), ops: S.pending })); } catch (_) {} }
  S.pending = [];
  location.replace(location.pathname + '?r=' + Date.now());
}
function hardRefresh() {
  if (S.pending.length) ask('استنى، عندك تعديلات لسه ماتحفظتش', `${opCount()} تعديل. لو عملت تحديث هحتفظلك بيهم، وبعد التحديث أسألك تكمّل عليهم ولا لأ.`, 'تحديث', goFresh);
  else goFresh();
}
function restoreCarry() {
  let C = null;
  try { C = JSON.parse(localStorage.getItem('yafCarry') || 'null'); localStorage.removeItem('yafCarry'); } catch (_) {}
  if (!C || !Array.isArray(C.ops) || !C.ops.length || C.who !== (S.user?.email || '') || Date.now() - C.at > 864e5) return;
  const n = C.ops.reduce((a, x) => a + (x.t === 'have' ? Math.abs(x.d) : x.t === 'sell' ? x.n : 1), 0);
  ask('تكمّل التعديلات اللي كانت عندك؟', `قبل التحديث كان عندك ${n} تعديل لسه ماتحفظش.`, 'كمّل عليهم', () => { S.pending = C.ops; render(); });
}
async function checkUpdate() {
  if (!MY_V || S.pending.length) return;
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const j = await r.json();
    if (j.v && j.v !== MY_V) goFresh();
  } catch (_) {}
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > 20000) checkUpdate();
});
(() => {
  let y0 = null, dy = 0; const ind = () => $('#ptr');
  document.addEventListener('touchstart', (e) => {
    y0 = (scrollY <= 0 && $('#modal').hidden && e.touches.length === 1) ? e.touches[0].clientY : null; dy = 0;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    const el = ind(); if (!el) return;
    if (dy > 10) { el.hidden = false; el.style.transform = `translateY(${Math.min(dy, 90) - 40}px) rotate(${dy * 3}deg)`; el.classList.toggle('go', dy > 80); }
    else el.hidden = true;
  }, { passive: true });
  document.addEventListener('touchend', () => {
    const el = ind(); if (el) el.hidden = true;
    if (y0 != null && dy > 80) hardRefresh();
    y0 = null; dy = 0;
  });
})();
setTimeout(checkUpdate, 3000);

start();
})();
