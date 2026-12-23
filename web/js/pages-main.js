// صفحهٔ داشبورد و پنجرهٔ پیامک تکی

const TYPE_LABEL = { volume: 'هشدار حجم', expiry: 'هشدار تاریخ', ended: 'پایان اشتراک', broadcast: 'همگانی', single: 'تکی' };
const STATUS_PILL = {
  sent: '<span class="pill ok">رفته</span>',
  queued: '<span class="pill warn">در صف</span>',
  failed: '<span class="pill danger">ناموفق</span>',
  skipped: '<span class="pill">فرستاده نشد</span>',
};

function nearMeta(c, st) {
  const parts = [];
  if (st.lowVol) parts.push(`${icon('data', 'i-sm')} ${vol(st.left)} مونده`);
  if (st.lowDays) parts.push(`${icon('calendar', 'i-sm')} ${fa(c.daysLeft)} روز مونده`);
  return parts.map(p => `<span class="hstack" style="gap:4px">${p}</span>`).join('');
}

App.pages.dashboard = async view => {
  const [s, rules, history] = await Promise.all([api.status(), api.rules(), api.history(4)]);
  // پنل هنوز وصل نشده (نصب تازه) → داشبورد بدون عدد کانفیگ‌ها و یه راهنما
  const sum = s.panel.configured === false ? null
    : await api.summary().catch(err => { s.panel.ok = false; s.panel.error = err.message; return null; });
  const urgent = (sum ? sum.urgent : []).map(c => ({ c, st: clientState(c, rules) }));
  const num = key => (sum ? fa(sum[key]) : '—');
  const ago = agoText;
  const pill = (dot, label) => `<span class="pill ${dot === 'danger' ? 'danger' : dot}"><span class="dot ${dot}"></span>${label}</span>`;
  const stat = (href, ico, label, value, sub, color = '') => `<a class="card stat" href="${href}">
    <span class="label">${icon(ico, 'i-sm')}${label}</span><span class="value" ${color ? `style="color:${color}"` : ''}>${value}</span><span class="sub">${sub}</span></a>`;
  const panelSub = s.panel.configured === false ? 'هنوز وصل نشده؛ از <a href="#/settings">تنظیمات</a> آدرس و رمز پنل رو بده'
    : s.panel.ok === false ? `<span style="color:var(--danger)">${esc(s.panel.error)}</span>`
    : `${s.panel.version ? `نسخهٔ <span class="ltr">${esc(s.panel.version)}</span> · ` : ''}${s.panel.checkedAgo != null ? 'آخرین بررسی ' + ago(s.panel.checkedAgo) : 'در حال بررسی…'}`;
  const ph = s.phone;
  const phoneSub = !ph.configured ? 'هنوز وصل نشده؛ از <a href="#/settings">تنظیمات</a> وصلش کن'
    : [ph.device && `<bdi>${esc(ph.device)}</bdi>`, ph.lastSeenAgo != null ? 'آخرین ارتباط ' + ago(ph.lastSeenAgo) : ph.error ? '' : 'در حال بررسی…'].filter(Boolean).join('<br>');
  const phoneNote = !ph.configured || ph.ok === true ? '' : ph.waking ? 'دارم گوشی رو صدا می‌زنم…'
    : ph.ok === false ? `<span style="color:var(--danger)">${esc(ph.error)}</span>` : '';

  view.innerHTML = `<div class="stack">
    <div class="card status-card">
      <div class="status-row">
        <span class="ico">${icon('server')}</span>
        <div class="txt"><b>پنل ${esc(s.panel.type)}</b><small>${panelSub}</small></div>
        ${s.panel.configured === false ? pill('warn', 'تنظیم نشده') : pill(statusDot(s.panel), s.panel.ok === true ? 'وصله' : s.panel.ok === false ? 'قطعه' : 'بررسی')}
      </div>
      <div class="status-row">
        <span class="ico">${icon('mobile')}</span>
        <div class="txt"><b>گوشی (خط شخصی)</b><small>${phoneSub}</small><small id="phNote">${phoneNote}</small>
          ${ph.configured ? `<button class="btn btn-sm status-check" id="phCheck">${icon('refresh', 'i-sm')}بررسی دوباره</button>` : ''}</div>
        ${pill(s.phone.configured ? statusDot(s.phone) : 'warn', phoneLabel(s.phone))}
      </div>
    </div>

    ${sum && s.panel.ok === false && s.panel.dataAgo != null ? `<div class="banner warn">${icon('alert')}<p>پنل الان جواب نمی‌ده؛ عددها مال ${ago(s.panel.dataAgo)}.</p></div>` : ''}

    <div class="grid grid-4">
      ${stat('#/clients', 'users', 'کانفیگ‌ها', num('total'), `${num('active')} اشتراک فعال`)}
      ${stat('#/clients?f=near', 'alert', 'نزدیک اتمام', num('near'), `هشدار خودکار ${rules.enabled ? 'روشنه' : 'خاموشه'}`, 'var(--warn)')}
      ${stat('#/history', 'send', 'پیامک امروز', fa(s.smsToday), `از ${fa(s.dailyLimit)}${s.queued ? ` · ${fa(s.queued)} در صف` : ''}`)}
      ${stat('#/clients?f=nophone', 'phone', 'بدون شماره', num('noPhone'), 'هشدار نمی‌گیرن؛ ثبت کن')}
    </div>

    ${s.queued && s.queueReason ? `<div class="banner" style="background:var(--warn-soft)">${icon('clock')}<p>${fa(s.queued)} پیامک تو صفه: ${esc(s.queueReason)}</p><a class="btn btn-sm" href="#/history">تاریخچه</a></div>` : ''}

    ${s.panel.configured === false || !s.phone.configured ? `<div class="banner">${icon('settings')}<p>برای شروع، از تنظیمات ${s.panel.configured === false ? 'پنل' : ''}${s.panel.configured === false && !s.phone.configured ? ' و ' : ''}${!s.phone.configured ? 'گوشی' : ''} رو وصل کن.</p><a class="btn btn-sm btn-primary" href="#/settings">تنظیمات</a></div>` : ''}

    <div class="card">
      <div class="card-head"><div><h2>فوری‌ترین‌ها</h2><p>نزدیک‌ترین‌ها به تموم شدن</p></div><span class="spacer"></span>${sum && sum.near > urgent.length ? `<a class="btn btn-sm" href="#/clients?f=near">هر ${fa(sum.near)} تا</a>` : ''}</div>
      <div class="list">${urgent.length ? urgent.map(({ c, st }) => `
        <div class="list-item">
          <span class="avatar">${esc(initial(c))}</span>
          <div class="main-col">
            <div class="title">${esc(c.account)}${c.name ? ` <span class="muted small">· ${esc(c.name)}</span>` : ''}</div>
            <div class="meta">${nearMeta(c, st)}${c.phone ? phoneHtml(c.phone) : '<span style="color:var(--warn)">بدون شماره</span>'}</div>
          </div>
          ${c.alerted ? `<span class="pill ok">${icon('check')}هشدار ثبت شده</span>`
            : c.phone ? `<button class="btn btn-sm" data-send="${c.id}">${icon('send', 'i-sm')}ارسال</button>`
            : `<button class="btn btn-sm" data-edit="${c.id}">${icon('plus', 'i-sm')}شماره</button>`}
        </div>`).join('') : `<div class="empty">${sum ? 'فعلاً کسی نزدیک اتمام نیست.' : 'اطلاعات کانفیگ‌ها در دسترس نیست.'}</div>`}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><div><h2>آخرین پیامک‌ها</h2></div><span class="spacer"></span><a class="btn btn-sm" href="#/history">تاریخچه</a></div>
      <div class="list">${history.slice(0, 4).map(h => `
        <div class="list-item">
          <div class="main-col">
            <div class="title">${esc(h.account)} <span class="pill">${TYPE_LABEL[h.type]}</span></div>
            <div class="meta"><span>${fa(h.at)}</span><span>خط ${fa(h.line)}</span></div>
          </div>
          ${STATUS_PILL[h.status]}
        </div>`).join('')}
      </div>
    </div>
  </div>`;

  bindClientButtons(view, urgent.map(r => r.c));

  const again = () => { if (App.current === 'dashboard') App.go({ keepModal: true }); };
  const check = $('#phCheck', view);
  if (check) check.onclick = async () => { await runPhoneCheck(check, $('#phNote', view)); again(); };
  // داشبورد رو باز کردی و گوشی قطعه → خودش همون لحظه صداش می‌زنه (حداکثر هر ۵ دقیقه، بی‌سروصدا)
  if (ph.configured && ph.ok === false && Date.now() - lastAutoCheck > 300000) {
    lastAutoCheck = Date.now();
    $('#phNote', view).textContent = 'دارم گوشی رو صدا می‌زنم…';
    checkPhone().then(() => { renderTopStatus(); again(); }).catch(() => {});
  }
};
let lastAutoCheck = 0;

async function openSendOne(c) {
  const templates = await api.templates();
  const st = clientState(c, await api.rules());
  const vars = { name: c.name, account: c.account, left: st.left === Infinity ? null : st.left, days: c.daysLeft };
  const m = openModal(`${modalHead('پیامک به ' + esc(c.account))}
    <div class="stack">
      <div class="hstack small"><span class="muted">گیرنده:</span>${phoneHtml(c.phone)}${c.name ? `<span class="muted">· ${esc(c.name)}</span>` : ''}</div>
      <div class="field"><label>متن آماده</label>
        <select class="select" id="oneTpl"><option value="">متن دلخواه…</option>${templates.map(t => `<option value="${t.id}">${esc(t.title)}</option>`).join('')}</select></div>
      <div class="field"><label for="oneText">متن پیامک</label>
        <textarea class="textarea" id="oneText" placeholder="متن پیامک رو بنویس…"></textarea>
        ${ui.varChips('oneText')}${ui.counter('oneText', '')}</div>
      <div class="field"><span class="label">ارسال با</span>${ui.lineSeg('oneLine', 1)}</div>
      <div class="sms-preview"><div class="from">پیش‌نمایش برای این مشتری</div><div class="bubble" id="oneBubble">…</div></div>
    </div>
    <div class="modal-foot"><button class="btn btn-primary" id="oneSend">${icon('send')}ارسال</button><button class="btn" data-action="close">انصراف</button></div>`);
  const ta = $('#oneText', m);
  const preview = () => { $('#oneBubble', m).textContent = fillVars(ta.value, vars) || '…'; };
  $('#oneTpl', m).onchange = e => {
    const t = templates.find(x => x.id === Number(e.target.value));
    ta.value = t ? t.text : '';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  };
  ta.addEventListener('input', preview);
  $('#oneSend', m).onclick = async e => {
    if (!ta.value.trim()) return toast('اول متن پیامک رو بنویس', 'alert');
    await busy(e.currentTarget, () => api.sendOne(c.email, ta.value, segVal(m, 'oneLine')));
    closeModal();
    toast('پیامک به گوشی فرستاده شد');
  };
}
