// صفحهٔ کانفیگ‌ها: لیست کامل کانفیگ‌های پنل (مثل خود پنل)، ساخت، ویرایش، تمدید دستی، لینک و QR، حذف
// همهٔ این کارها دستیه؛ برنامه خودش فقط پیامک هشدار می‌فرسته.

const FILTERS = [
  { v: 'all', label: 'همه', test: () => true },
  { v: 'nophone', label: 'بدون شماره', test: r => !r.c.phone },
  { v: 'near', label: 'نزدیک اتمام', test: r => r.st.near },
  { v: 'ended', label: 'تموم شده', test: r => r.st.ended },
  { v: 'off', label: 'غیرفعال', test: r => r.st.off },
];
const PAGE_SIZE = 60; // با هزار کانفیگ، صفحه سنگین نشه (بقیه با «نمایش بیشتر»)
const SORTS = [
  { v: 'panel', label: 'ترتیب پنل' },
  { v: 'new', label: 'جدیدترین', by: (a, b) => b.c.id - a.c.id },
  { v: 'soon', label: 'نزدیک‌ترین به اتمام', by: (a, b) => soonness(a) - soonness(b) },
  { v: 'name', label: 'اسم', by: (a, b) => a.c.account.localeCompare(b.c.account, 'en', { numeric: true }) },
];
// هرچه کمتر، فوری‌تر: اول نزدیک اتمام‌ها، بعد فعال‌ها به ترتیب حجم باقی‌مونده، بعد تموم‌شده و غیرفعال
function soonness({ c, st }) {
  if (st.ended) return 3000;
  if (st.off) return 4000;
  const left = st.left === Infinity ? 1 : st.left / c.totalGB;
  const days = c.daysLeft == null ? 1 : Math.min(1, c.daysLeft / 30);
  return (st.near ? 0 : 1000) + Math.min(left, days);
}
// جستجو، فیلتر و مرتب‌سازی بعد از ذخیره یا تمدید سر جاشون می‌مونن
// focus: کانفیگی که همین الان روش کار کردی؛ حتی اگه دیگه تو فیلتر نباشه تو لیست می‌مونه و مشخصه
const ClientsView = { q: '', inb: '', filter: 'all', limit: PAGE_SIZE, force: false, focus: null,
  sort: (() => { try { return localStorage.getItem('smsbot-sort') || 'panel'; } catch { return 'panel'; } })() };
const inboundLabel = i => `${i.remark} · پورت ${fa(i.port)}`;
const numOrNull = v => { const n = Number(toEn(v).trim()); return v.trim() === '' || isNaN(n) ? null : n; };
const cleanPhone = normalizePhone;
const idsOf = c => (c.inboundIds && c.inboundIds.length ? c.inboundIds : [c.inboundId]).filter(Boolean);
const onAllInbounds = (c, inbounds) => inbounds.length > 1 && inbounds.every(i => idsOf(c).includes(i.id));
function inboundNames(c, inbounds) {
  if (onAllInbounds(c, inbounds)) return `همهٔ اینباندها (${fa(inbounds.length)})`;
  const names = idsOf(c).map(id => inbounds.find(i => i.id === id)).filter(Boolean).map(i => i.remark);
  return names.length ? names.join('، ') : 'بدون اینباند';
}

function clientRow({ c, st }) {
  const unlimited = st.left === Infinity;
  const pct = unlimited ? 100 : Math.min(100, (c.usedGB / c.totalGB) * 100);
  const level = st.ended ? 'danger' : st.lowVol ? 'warn' : unlimited ? 'ok' : '';
  const days = c.daysLeft == null ? '<span class="muted">بدون تاریخ</span>'
    : c.daysLeft <= 0 ? '<span style="color:var(--danger)">تموم شده</span>'
    : `<span ${st.lowDays ? 'style="color:var(--warn)"' : ''}>${fa(c.daysLeft)} روز</span>`;
  return `<div class="client-row${c.id === ClientsView.focus ? ' focus' : ''}" data-row="${c.id}">
    <div class="c-name hstack"><span class="avatar">${esc(initial(c))}</span><div style="min-width:0">
      <div class="acc">${esc(c.account)}</div>
      <div class="who">${c.name ? esc(c.name) : 'بدون اسم'}<span class="only-mobile">${c.daysLeft != null ? ' · ' + days : ''}</span></div>
    </div></div>
    <div class="c-vol">
      <div class="vol-line"><span>مونده: <b>${unlimited ? 'نامحدود' : vol(st.left)}</b></span><span>${unlimited ? `${vol(c.usedGB)} مصرف` : `از ${vol(c.totalGB)}`}</span></div>
      <div class="progress ${level}"><span style="width:${pct}%"></span></div>
    </div>
    <div class="c-days">${days}</div>
    <div class="c-phone">${c.phone ? phoneHtml(c.phone) : `<button class="no-phone" data-edit="${c.id}">${icon('plus', 'i-sm')}ثبت شماره</button>`}</div>
    <div class="c-status">${st.off ? '<span class="pill">غیرفعال</span>' : statePill(st)}</div>
    <div class="c-actions">
      <button class="icon-btn sm" data-link="${c.id}" aria-label="لینک و QR" title="لینک و QR">${icon('qr', 'i-sm')}</button>
      <button class="icon-btn sm" data-edit="${c.id}" aria-label="ویرایش و تمدید" title="ویرایش و تمدید">${icon('edit', 'i-sm')}</button>
      <button class="icon-btn sm" data-send="${c.id}" aria-label="پیامک" title="پیامک تکی" ${c.phone ? '' : 'disabled style="opacity:.4"'}>${icon('send', 'i-sm')}</button>
    </div>
  </div>`;
}

App.pages.clients = async (view, { refresh } = {}) => {
  const force = ClientsView.force;
  ClientsView.force = false;
  const [clients, rules, inbounds, status] = await Promise.all([api.clients(force), api.rules(), api.inbounds(), api.status()]);
  const ctx = { clients, rules, inbounds };
  const rows = clients.map(c => ({ c, st: clientState(c, rules) }));
  if (!refresh) {
    Object.assign(ClientsView, { q: '', inb: '', limit: PAGE_SIZE, focus: null,
      filter: new URLSearchParams(location.hash.split('?')[1]).get('f') || 'all' });
  }
  const V = ClientsView;
  const stale = status.panel.ok === false && status.panel.dataAgo != null;

  view.innerHTML = `<div class="stack">
    ${stale ? `<div class="banner warn">${icon('alert')}<p>پنل الان جواب نمی‌ده (${esc(status.panel.error)}). این لیست مال ${fa(Math.max(1, status.panel.dataAgo))} دقیقه پیشه.</p></div>` : ''}
    <div class="toolbar">
      <div class="tb-row main-row">
        <div class="input-group search">${icon('search')}<input class="input" id="q" type="search" placeholder="اسم، کانفیگ یا شماره" value="${esc(V.q)}" enterkeyhint="search"></div>
        <button class="btn btn-primary add" id="addBtn">${icon('plus')}<span>کانفیگ جدید</span></button>
      </div>
      <div class="tb-row">
        <select class="select inb" id="inb" aria-label="اینباند"><option value="">همهٔ اینباندها</option>${inbounds.map(i => `<option value="${i.id}" ${String(i.id) === V.inb ? 'selected' : ''}>${esc(inboundLabel(i))}</option>`).join('')}</select>
        <select class="select sort" id="sort" aria-label="مرتب‌سازی">${SORTS.map(s => `<option value="${s.v}" ${s.v === V.sort ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
        <button class="icon-btn sync" id="syncBtn" title="به‌روزرسانی از پنل" aria-label="به‌روزرسانی از پنل">${icon('refresh')}</button>
      </div>
    </div>
    <div class="chips wrap" id="filters" data-value="${esc(V.filter)}">${FILTERS.map(f =>
      `<button class="chip ${f.v === V.filter ? 'on' : ''}" data-v="${f.v}">${f.label} <span class="n">${fa(rows.filter(f.test).length)}</span></button>`).join('')}</div>
    <div class="stack" id="list"></div>
  </div>`;

  const groupHead = (title, sub) => `<div class="group-head">${icon('server', 'i-sm')}<b>${esc(title)}</b><span class="muted">${sub}</span></div>`;
  const listBlock = list => `<div class="clients-list">
      <div class="client-head"><span>کانفیگ</span><span>حجم</span><span>تاریخ</span><span>شماره</span><span>وضعیت</span><span></span></div>
      ${list.map(clientRow).join('')}
    </div>`;
  const draw = () => {
    const f = FILTERS.find(x => x.v === V.filter) || FILTERS[0];
    const q = toEn(V.q.trim()).toLowerCase();
    const inbId = Number(V.inb) || null;
    const sort = SORTS.find(x => x.v === V.sort) || SORTS[0];
    const match = r => f.test(r) && (!inbId || idsOf(r.c).includes(inbId))
      && (!q || [r.c.account, r.c.name, r.c.phone].some(x => toEn(x).toLowerCase().includes(q)));
    const shown = rows.filter(r => r.c.id === V.focus || match(r));
    if (sort.by) shown.sort(sort.by);
    const at = shown.findIndex(r => r.c.id === V.focus);
    if (at >= V.limit) V.limit = Math.ceil((at + 1) / PAGE_SIZE) * PAGE_SIZE;
    const page = shown.slice(0, V.limit);

    let html = '';
    if (sort.by) {
      html = page.length ? listBlock(page) : '';
    } else {
      // گروه‌ها: کانفیگ‌هایی که رو همهٔ اینباندها هستن، بعد هر اینباند، بعد بدون اینباند (عدد = کل گروه)
      const known = new Set(inbounds.map(i => i.id));
      const key = r => (onAllInbounds(r.c, inbounds) ? 'all' : known.has(idsOf(r.c)[0]) ? idsOf(r.c)[0] : 'none');
      const groups = [{ k: 'all', title: 'همهٔ اینباندها', sub: `${fa(inbounds.length)} اینباند` },
        ...inbounds.map(i => ({ k: i.id, title: i.remark, sub: `${esc(i.protocol.toUpperCase())} · پورت ${fa(i.port)}` })),
        { k: 'none', title: 'بدون اینباند', sub: '' }];
      for (const g of groups) {
        const list = page.filter(r => key(r) === g.k);
        if (!list.length) continue;
        const total = shown.filter(r => key(r) === g.k).length;
        html += `<div>${groupHead(g.title, `${g.sub ? g.sub + ' · ' : ''}${fa(total)} کانفیگ`)}${listBlock(list)}</div>`;
      }
    }
    $('#list', view).innerHTML = html ? html + (shown.length > page.length
      ? `<button class="btn btn-block" id="moreBtn">نمایش بیشتر (${fa(page.length)} از ${fa(shown.length)})</button>` : '')
      : '<div class="empty card">کانفیگی با این مشخصات پیدا نشد.</div>';
    const more = $('#moreBtn', view);
    if (more) more.onclick = () => { V.limit += PAGE_SIZE; draw(); };
  };
  const redraw = () => { V.limit = PAGE_SIZE; V.focus = null; draw(); };
  draw();
  let typing = 0;
  $('#filters', view).addEventListener('change', e => { V.filter = e.currentTarget.dataset.value; redraw(); });
  $('#q', view).addEventListener('input', e => { V.q = e.target.value; clearTimeout(typing); typing = setTimeout(redraw, 150); });
  $('#inb', view).addEventListener('change', e => { V.inb = e.target.value; redraw(); });
  $('#sort', view).addEventListener('change', e => {
    V.sort = e.target.value;
    try { localStorage.setItem('smsbot-sort', V.sort); } catch { /* اختیاری */ }
    redraw();
  });
  $('#addBtn', view).onclick = () => openAddConfig(ctx);
  $('#syncBtn', view).onclick = e => {
    ClientsView.force = true;
    busy(e.currentTarget, async () => { await App.go(); toast('اطلاعات از پنل به‌روز شد'); });
  };
  bindClientButtons(view, clients, ctx);
};

function bindClientButtons(view, clients, ctx) {
  // روی محتوای همین صفحه (نه خود #view) تا با هر بار رفتن به صفحه، شنونده تکراری نشه
  view.firstElementChild.addEventListener('click', e => {
    const find = attr => {
      const el = e.target.closest(`[${attr}]`);
      return el && clients.find(c => c.id === Number(el.getAttribute(attr)));
    };
    const send = e.target.closest('[data-send]');
    if (send) return send.disabled || openSendOne(find('data-send'));
    if (e.target.closest('[data-link]')) return openConfig(find('data-link'), 'link', ctx);
    if (e.target.closest('[data-edit]')) return openConfig(find('data-edit'), 'info', ctx);
    if (e.target.closest('[data-row]')) return openConfig(find('data-row'), 'info', ctx);
  });
}

// دکمه‌های آماده برای مقدارهای پرتکرار (بدون تایپ)
const QUICK_GB = [10, 20, 30, 50, 100];
const QUICK_DAYS = [30, 60, 90];
const quickFill = (target, values) => `<div class="quick" data-target="${target}">${values.map(v => `<button type="button" data-fill="${v}">${fa(v)}</button>`).join('')}</div>`;

// ردیف کانفیگی که روش کار شده، اگه بیرون از دید صفحه‌ست بیاد جلوی چشم
function showFocused() {
  const row = $('.client-row.focus');
  if (!row) return;
  const r = row.getBoundingClientRect();
  if (r.top < 80 || r.bottom > innerHeight - 90) row.scrollIntoView({ block: 'center' });
}

// ───── پنجرهٔ هر کانفیگ: مشخصات / تمدید / لینک و QR ─────
// done: متن نتیجهٔ کاری که همین الان انجام شد (بالای همون بخش نشون داده می‌شه)
async function openConfig(c, tab = 'info', ctx = null, done = '') {
  // اطلاعات صفحه رو اگه داریم دوباره نمی‌گیریم تا پنجره همون لحظه باز بشه (و دوبار کلیک دوبار باز نکنه)
  const { rules, inbounds } = ctx || { rules: await api.rules(), inbounds: await api.inbounds() };
  const st = clientState(c, rules);
  const tabs = ui.seg('cfgTab', [{ v: 'info', label: 'مشخصات' }, { v: 'renew', label: 'تمدید' }, { v: 'link', label: 'لینک و QR' }], tab).replace('class="seg"', 'class="seg full"');
  const hide = name => (name === tab ? '' : 'hidden');
  const result = name => (done && name === tab ? `<div class="result ok" role="status">${icon('check')}<span>${done}</span></div>` : '');

  const m = openModal(`${modalHead(esc(c.account))}
    <div class="stack">
      ${tabs}

      <form class="stack" data-panel="info" id="infoForm" ${hide('info')}>
        ${result('info')}
        <div class="form-row two">
          <div class="field"><label for="cAcc">اسم کانفیگ</label><input class="input" id="cAcc" value="${esc(c.account)}" spellcheck="false"><span class="hint">همین اسم تو پنل نشون داده می‌شه؛ بدون فاصله.</span></div>
          <div class="field"><label for="cName">اسم مشتری <span class="muted">(اختیاری)</span></label><input class="input" id="cName" value="${esc(c.name)}" placeholder="مثلاً رضا"></div>
        </div>
        <div class="field"><label for="cPhone">شمارهٔ موبایل</label><input class="input ltr" id="cPhone" inputmode="tel" value="${esc(c.phone)}" placeholder="09xxxxxxxxx"></div>
        <div class="form-row two">
          <div class="field"><span class="label">اینباند</span><div class="input readonly">${esc(inboundNames(c, inbounds))}</div></div>
          <div class="field"><label for="cLimit">تعداد دستگاه</label><input class="input" id="cLimit" inputmode="numeric" value="${fa(c.limitIp)}"><span class="hint">۰ یعنی بدون محدودیت</span></div>
        </div>
        <div class="setting-row"><div class="txt"><b>کانفیگ فعال باشه</b><small>اگه خاموشش کنی، مشتری تا روشن کردن دوباره وصل نمی‌شه.</small></div>${ui.switch('cEnabled', c.enabled)}</div>
        <div class="sticky-foot"><p class="small err" id="cErr"></p>
          <div class="hstack"><button class="btn btn-primary" type="submit">${icon('check')}ذخیره</button><span class="spacer"></span>
            <button class="btn btn-ghost btn-danger" type="button" id="cDel">${icon('trash')}حذف کانفیگ</button></div></div>
      </form>

      <div class="stack" data-panel="renew" ${hide('renew')}>
        ${result('renew')}
        <dl class="kv soft-box">
          <dt>حجم کل</dt><dd>${c.totalGB > 0 ? vol(c.totalGB) : 'نامحدود'}</dd>
          <dt>مصرف‌شده</dt><dd>${vol(c.usedGB)}</dd>
          <dt>باقی‌مونده</dt><dd>${st.left === Infinity ? 'نامحدود' : vol(st.left)}</dd>
          <dt>تاریخ</dt><dd>${c.daysLeft == null ? 'بدون تاریخ' : fa(c.daysLeft) + ' روز مونده'}</dd>
        </dl>
        ${result('renew') ? `<div class="sticky-foot"><div class="hstack"><button class="btn btn-primary" data-action="close">${icon('check')}بستن</button><button class="btn" id="rAgain">تمدید دوباره</button></div></div>` : `
        <div class="form-row two">
          <div class="field"><label for="rVol">حجم جدید</label><div class="inline-num"><input class="input" id="rVol" inputmode="decimal" value="${c.totalGB > 0 ? fa(c.totalGB) : ''}" placeholder="—"> گیگ</div>${quickFill('rVol', QUICK_GB)}<span class="hint">خالی یعنی نامحدود</span></div>
          <div class="field"><label for="rDays">مدت</label><div class="inline-num"><input class="input" id="rDays" inputmode="numeric" placeholder="—"> روز از امروز</div>${quickFill('rDays', QUICK_DAYS)}<span class="hint">خالی یعنی بدون تاریخ</span></div>
        </div>
        <label class="check"><input type="checkbox" id="rReset" checked>مصرف قبلی صفر بشه</label>
        <p class="hint small muted">پیامکی برای مشتری فرستاده نمی‌شه؛ فقط کانفیگ تو پنل تمدید می‌شه و هشدار دورهٔ بعد دوباره فعال می‌شه.</p>
        <div class="sticky-foot"><div class="hstack"><button class="btn btn-primary" id="rGo">${icon('refresh')}تمدید کن</button><button class="btn" id="rZero">فقط صفر کردن مصرف</button></div></div>`}
      </div>

      <div class="stack" data-panel="link" ${hide('link')}>
        <div class="empty" id="linkBox">در حال گرفتن لینک از پنل…</div>
      </div>
    </div>`);
  m.dataset.cfg = c.id;
  m.scrollTop = 0;

  // بعد از ذخیره یا تمدید روی همین کانفیگ می‌مونیم: پنجره نتیجه رو نشون می‌ده و لیستِ پشتش
  // (با همون جستجو، فیلتر و جای اسکرول) تازه می‌شه
  const stay = async (panel, text) => {
    if (!m.hidden && m.dataset.cfg === String(c.id)) openConfig(c, panel, ctx, text);
    else toast(`${c.account}: ${text}`); // پنجره رو بسته بودی
    ClientsView.focus = c.id;
    await App.go({ keepModal: true });
    showFocused();
  };

  // لینک‌ها فقط وقتی بخش «لینک و QR» باز شد از پنل گرفته می‌شن
  let linksLoaded = false;
  const copyField = (label, value) => `<div class="field"><span class="label">${label}</span>
    <div class="copy-row"><code class="ltr">${esc(value)}</code><button class="icon-btn sm" data-copy="${esc(value)}" aria-label="کپی">${icon('copy', 'i-sm')}</button></div></div>`;
  const loadLinks = async () => {
    if (linksLoaded) return;
    linksLoaded = true;
    const box = $('#linkBox', m);
    try {
      const L = await api.links(c);
      if (!L.config && !L.sub) {
        box.textContent = 'این کانفیگ لینک قابل اشتراک نداره (یا ساب تو پنل خاموشه).';
        return;
      }
      const first = L.sub ? 'sub' : 'config';
      box.outerHTML = `
        ${L.config && L.sub ? ui.seg('qrFor', [{ v: 'sub', label: 'QR لینک ساب' }, { v: 'config', label: 'QR لینک کانفیگ' }], first).replace('class="seg"', 'class="seg full"') : ''}
        <div class="qr-box" id="qrBox">${L.qr(first === 'config' ? L.config : L.sub)}</div>
        ${L.sub ? copyField('لینک ساب (Subscription)', L.sub) : '<p class="hint small muted">ساب تو پنل خاموشه؛ فقط لینک کانفیگ هست.</p>'}
        ${L.all.map((x, i) => copyField('لینک کانفیگ' + (L.all.length > 1 ? ' ' + fa(i + 1) : ''), x)).join('')}
        <p class="hint small muted">لینک رو تو تلگرام یا واتس‌اپ برای مشتری بفرست؛ با پیامک نفرست.</p>`;
      $('.seg[data-name="qrFor"]', m)?.addEventListener('change', e => {
        $('#qrBox', m).innerHTML = L.qr(e.currentTarget.dataset.value === 'sub' ? L.sub : L.config);
      });
    } catch (err) {
      linksLoaded = false;
      box.textContent = err.message;
    }
  };
  if (tab === 'link') loadLinks();

  $('.seg[data-name="cfgTab"]', m).addEventListener('change', e => {
    const v = e.currentTarget.dataset.value;
    $$('[data-panel]', m).forEach(p => { p.hidden = p.dataset.panel !== v; });
    if (v === 'link') loadLinks();
  });

  $('#infoForm', m).onsubmit = async e => {
    e.preventDefault();
    const account = $('#cAcc', m).value.trim(), phone = cleanPhone($('#cPhone', m).value);
    if (!account) return ($('#cErr', m).textContent = 'اسم کانفیگ نمی‌تونه خالی باشه.');
    if (!phoneOk(phone)) return ($('#cErr', m).textContent = phoneError(phone));
    const patch = {
      account, phone, name: $('#cName', m).value.trim(),
      limitIp: numOrNull($('#cLimit', m).value) || 0, enabled: $('[name="cEnabled"]', m).checked,
    };
    const r = await busy(e.submitter, () => api.saveClient(c.email, patch));
    Object.assign(c, patch, { email: account }, r?.client); // سرور ممکنه اسم رو تمیز کرده باشه
    stay('info', 'ذخیره شد');
  };

  $('#cDel', m).onclick = async () => {
    const ok = await confirmBox({ title: 'حذف کانفیگ', text: `کانفیگ <b>${esc(c.account)}</b> از پنل حذف بشه؟ مشتری قطع می‌شه و این کار برگشت نداره.`, ok: 'حذف کن', danger: true });
    if (!ok) return;
    await busy(null, () => api.deleteClient(c.email));
    toast('کانفیگ حذف شد');
    App.go();
  };

  // بعد از تمدید این دو دکمه نیستن («تمدید دوباره» برمی‌گردونتشون) که با یه لمس اشتباه دوباره تمدید نشه
  $('#rAgain', m)?.addEventListener('click', () => openConfig(c, 'renew', ctx));
  $('#rGo', m)?.addEventListener('click', async e => {
    const totalGB = numOrNull($('#rVol', m).value) || 0, days = numOrNull($('#rDays', m).value), reset = $('#rReset', m).checked;
    const r = await busy(e.currentTarget, () => api.renewClient(c.email, { totalGB, days, reset }));
    // r.client = چیزی که بعد از تمدید واقعاً تو پنل ثبت شده
    Object.assign(c, { totalGB, daysLeft: days || null, enabled: true }, r?.client, reset && { usedGB: 0 });
    stay('renew', `تمدید انجام شد: ${c.totalGB > 0 ? vol(c.totalGB) : 'حجم نامحدود'}، ${c.daysLeft == null ? 'بدون تاریخ' : fa(c.daysLeft) + ' روز'}${reset ? '، مصرف صفر شد' : ''}`);
  });
  $('#rZero', m)?.addEventListener('click', async e => {
    await busy(e.currentTarget, () => api.resetTraffic(c.email));
    c.usedGB = 0;
    stay('renew', 'مصرف صفر شد');
  });
}

// ───── ساخت کانفیگ جدید ─────
function savedInbounds(inbounds) {
  try {
    const ids = JSON.parse(localStorage.getItem('smsbot-inbounds') || 'null');
    if (Array.isArray(ids) && ids.some(id => inbounds.find(i => i.id === id))) return ids;
  } catch { /* اولین بار: همه */ }
  return inbounds.map(i => i.id);
}

function openAddConfig({ clients, inbounds }) {
  // اسم پیشنهادی: ادامهٔ شماره‌گذاری خود علی (مثلاً storvpn5 → storvpn6)
  let best = { n: 0, prefix: 'VPN' };
  for (const c of clients) {
    const mm = c.account.match(/^([A-Za-z]+[-_]?)(\d+)$/);
    if (mm && Number(mm[2]) > best.n) best = { n: Number(mm[2]), prefix: mm[1] };
  }
  const chosen = savedInbounds(inbounds);

  const m = openModal(`${modalHead('کانفیگ جدید')}
    <form class="stack" id="addForm">
      <div class="form-row two">
        <div class="field"><label for="aAcc">اسم کانفیگ</label><input class="input" id="aAcc" value="${esc(best.prefix + (best.n + 1))}" spellcheck="false">
          <span class="hint">بدون فاصله؛ / و \\ هم مجاز نیست.</span></div>
        <div class="field"><label for="aName">اسم مشتری <span class="muted">(اختیاری)</span></label><input class="input" id="aName" placeholder="مثلاً رضا"></div>
      </div>
      <div class="field"><label for="aPhone">شمارهٔ موبایل</label><input class="input ltr" id="aPhone" inputmode="tel" placeholder="09xxxxxxxxx">
        <span class="hint">برای پیامک هشدار؛ می‌تونی بعداً هم اضافه کنی.</span></div>
      <div class="form-row two">
        <div class="field"><label for="aVol">حجم</label><div class="inline-num"><input class="input" id="aVol" inputmode="decimal" placeholder="—"> گیگ</div>${quickFill('aVol', QUICK_GB)}<span class="hint">خالی یعنی نامحدود</span></div>
        <div class="field"><label for="aDays">مدت</label><div class="inline-num"><input class="input" id="aDays" inputmode="numeric" placeholder="—"> روز</div>${quickFill('aDays', QUICK_DAYS)}<span class="hint">خالی یعنی بدون تاریخ</span></div>
      </div>
      <details class="more" id="aMore"><summary>اینباند و تعداد دستگاه · <span id="aInbSum"></span></summary>
        <div class="stack mt-s">
          <div class="inb-list">
            <label class="check strong"><input type="checkbox" id="aInbAll">همهٔ اینباندها <span class="muted small">(یه لینک ساب برای همه)</span></label>
            <div class="inb-items">${inbounds.map(i => `<label class="check"><input type="checkbox" name="aInb" value="${i.id}" ${chosen.includes(i.id) ? 'checked' : ''}>${esc(inboundLabel(i))}</label>`).join('')}</div>
          </div>
          <div class="field"><label for="aLimit">تعداد دستگاه</label><input class="input" id="aLimit" inputmode="numeric" value="۰" style="max-width:120px"><span class="hint">۰ یعنی بدون محدودیت</span></div>
        </div>
      </details>
      <div class="sticky-foot"><p class="small err" id="aErr"></p>
        <div class="hstack"><button class="btn btn-primary" type="submit">${icon('plus')}ساختن کانفیگ</button><button class="btn" type="button" data-action="close">انصراف</button></div></div>
    </form>`);

  const boxes = $$('[name="aInb"]', m);
  const all = $('#aInbAll', m);
  const syncAll = () => {
    const n = boxes.filter(b => b.checked).length;
    all.checked = n === boxes.length;
    all.indeterminate = n > 0 && n < boxes.length;
    $('#aInbSum', m).textContent = !n ? 'هیچ اینباندی انتخاب نشده' : n === boxes.length ? 'همهٔ اینباندها' : `${fa(n)} اینباند`;
  };
  syncAll();
  all.onchange = () => { boxes.forEach(b => { b.checked = all.checked; }); syncAll(); };
  boxes.forEach(b => { b.onchange = syncAll; });

  $('#addForm', m).onsubmit = async e => {
    e.preventDefault();
    const err = $('#aErr', m);
    const account = $('#aAcc', m).value.trim(), phone = cleanPhone($('#aPhone', m).value);
    const inboundIds = boxes.filter(b => b.checked).map(b => Number(b.value));
    if (!inboundIds.length) { $('#aMore', m).open = true; return (err.textContent = 'حداقل یه اینباند انتخاب کن.'); }
    if (!account) return (err.textContent = 'اسم کانفیگ رو بنویس.');
    if (!phoneOk(phone)) return (err.textContent = phoneError(phone));
    try { localStorage.setItem('smsbot-inbounds', JSON.stringify(inboundIds)); } catch { /* اختیاری */ }
    try {
      err.textContent = '';
      const created = await busy(e.submitter, () => api.addClient({
        account, phone, name: $('#aName', m).value.trim(), inboundIds,
        totalGB: numOrNull($('#aVol', m).value) || 0,
        daysLeft: numOrNull($('#aDays', m).value),
        limitIp: numOrNull($('#aLimit', m).value) || 0,
      }));
      toast('کانفیگ ساخته شد');
      ClientsView.focus = created.id;
      await App.go();
      showFocused();
      openConfig(created, 'link');
    } catch (ex) {
      err.textContent = ex.message;
    }
  };
  // روی گوشی خودکار انتخابش نکن که صفحه‌کلید نصف پنجره رو نپوشونه
  if (matchMedia('(pointer: fine)').matches) setTimeout(() => $('#aAcc', m).select(), 50);
}
