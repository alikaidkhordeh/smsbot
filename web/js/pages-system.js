// صفحه‌های تاریخچه و تنظیمات

const HistoryView = { status: 'all', type: '', limit: 50 };

App.pages.history = async (view, { refresh } = {}) => {
  if (!refresh) Object.assign(HistoryView, { status: 'all', type: '', limit: 50 });
  const items = await api.history();
  const STATUS = [
    { v: 'all', label: 'همه' }, { v: 'sent', label: 'رفته' }, { v: 'queued', label: 'در صف' },
    { v: 'failed', label: 'ناموفق' }, { v: 'skipped', label: 'فرستاده‌نشده' },
  ];
  const H_ICON = { sent: ['ok', 'check'], queued: ['warn', 'clock'], failed: ['danger', 'x'], skipped: ['muted', 'x'] };
  const TYPES = { ...TYPE_LABEL, test: 'آزمایشی' };

  view.innerHTML = `<div class="stack">
    <div class="hstack wrap">
      <div class="chips wrap" id="hStatus" data-value="${HistoryView.status}" style="flex:1 1 320px">${STATUS.map(s =>
        `<button class="chip ${s.v === HistoryView.status ? 'on' : ''}" data-v="${s.v}">${s.label} <span class="n">${fa(s.v === 'all' ? items.length : items.filter(i => i.status === s.v).length)}</span></button>`).join('')}</div>
      <select class="select" id="hType" style="width:auto"><option value="">همهٔ انواع</option>${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === HistoryView.type ? 'selected' : ''}>${v}</option>`).join('')}</select>
    </div>
    <div class="card"><div id="hList"></div><div class="mt" id="hMore" hidden><button class="btn btn-block" type="button">نمایش بیشتر</button></div></div>
  </div>`;

  const draw = () => {
    const st = $('#hStatus', view).dataset.value, type = $('#hType', view).value;
    Object.assign(HistoryView, { status: st, type });
    const all = items.filter(i => (st === 'all' || i.status === st) && (!type || i.type === type));
    const shown = all.slice(0, HistoryView.limit);
    $('#hMore', view).hidden = all.length <= shown.length;
    $('#hList', view).innerHTML = shown.length ? shown.map(h => `
      <div class="history-item">
        <span class="h-ico ${H_ICON[h.status][0]}">${icon(H_ICON[h.status][1])}</span>
        <div class="h-top"><b>${esc(h.account || '—')}</b>${h.phone ? `<span class="small muted">${phoneHtml(h.phone)}</span>` : ''}
          <span class="pill">${TYPES[h.type] || h.type}</span><span class="tiny muted">خط ${fa(h.line)} · ${fa(h.at)}${h.delivered ? ' · تحویل شد' : ''}</span>
          <span class="spacer"></span>${STATUS_PILL[h.status]}${h.status === 'failed' ? `<button class="btn btn-sm" data-retry="${h.id}">ارسال دوباره</button>` : ''}</div>
        <div class="h-text">${esc(h.text)}
          ${h.status === 'queued' && h.wait ? `<div class="small" style="color:var(--warn)">⏳ ${esc(h.wait)}</div>` : ''}
          ${h.error ? `<div class="small" style="color:${h.status === 'skipped' ? 'var(--muted)' : 'var(--danger)'}">${h.status === 'skipped' ? '' : 'علت: '}${esc(h.error)}</div>` : ''}</div>
      </div>`).join('') : '<div class="empty">پیامکی با این فیلتر نیست.</div>';
  };
  draw();
  const filter = () => { HistoryView.limit = 50; draw(); };
  $('#hStatus', view).addEventListener('change', filter);
  $('#hType', view).addEventListener('change', filter);
  $('#hMore button', view).onclick = () => { HistoryView.limit += 100; draw(); };
  $('#hList', view).addEventListener('click', async e => {
    const btn = e.target.closest('[data-retry]');
    if (!btn) return;
    await busy(btn, () => api.retry(Number(btn.dataset.retry)));
    toast('دوباره رفت تو صف ارسال');
    App.go();
  });
};

// ───── تنظیمات ─────
// هر بخش یه ردیف تاشوئه تا صفحه کوتاه بمونه؛ کدوم‌ها بازن، بعد از ذخیره هم یادش می‌مونه
const SettingsView = { open: new Set() };
const accOpen = id => `<details class="card acc" data-sec="${id}" ${SettingsView.open.has(id) ? 'open' : ''}>`;
const accHead = (ico, title, sub = '', pill = '') => `<summary class="card-head"><span class="ico">${icon(ico)}</span>
  <span class="acc-title"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</span>${pill}${icon('chev', 'acc-chev')}</summary>`;
const setupPill = ok => (ok ? '<span class="pill ok">تنظیم شده</span>' : '<span class="pill warn">تنظیم نشده</span>');

App.pages.settings = async (view, { refresh } = {}) => {
  const s = await api.settings();
  const p = s.panel, ph = s.phone, snd = s.sending, app = s.app;
  const panelReady = !!(p.url && (p.has_token || p.has_password)), phoneReady = !!(ph.username && ph.has_password);
  if (!refresh) SettingsView.open = new Set(!panelReady ? ['panel'] : !phoneReady ? ['phone'] : []);
  const bk = s.backup || { telegram: false, chatId: '', time: '03:00' };
  const rp = s.reports || { hourly: true, daily: true, dailyTime: '22:00', health: true };
  const savedPh = (has, text = '•••••••• (ذخیره شده)') => (has ? text : '');
  // هنوز وصل نشده → اول فرم نام کاربری و رمز (راحت‌ترین راه)
  const authTab = p.has_token ? 'token' : 'login';

  view.innerHTML = `<div class="stack" id="setForm">
    ${accOpen('panel')}
      ${accHead('server', 'اتصال به پنل', 'برنامه از اینجا کانفیگ‌ها رو می‌خونه و می‌سازه', setupPill(panelReady))}
      <div class="stack">
        <div class="form-row two">
          <div class="field"><label for="pType">نوع پنل</label>
            <select class="select" id="pType"><option value="3x-ui">3X-UI (نسخهٔ ۳ به بعد)</option><option disabled>پاسارگاد (به‌زودی)</option></select></div>
          <div class="field"><label for="pUrl">آدرس کامل پنل</label><input class="input ltr" id="pUrl" value="${esc(p.url)}" spellcheck="false" placeholder="https://panel.example.com:2053/abc123/">
            <span class="hint">هر آدرسی از پنل رو که تو مرورگر باز می‌کنی کپی کن (مثلاً صفحهٔ داشبورد)؛ مسیر درست، http یا https و حتی پورت رو خودش پیدا می‌کنه.</span></div>
        </div>
        <div class="field"><label for="pHost">آدرس سرور برای لینک‌ها <span class="muted">(اختیاری)</span></label>
          <input class="input ltr" id="pHost" value="${esc(p.linkHost)}" spellcheck="false" placeholder="sv1.example.com">
          <span class="hint">دامنه یا آی‌پی‌ای که تو لینک کانفیگ‌ها میاد. خالی بذاری، همون آدرس پنل استفاده می‌شه (مثل خود پنل).</span></div>
        <div class="field"><span class="label">روش اتصال</span>${ui.seg('pAuth', [{ v: 'login', label: 'نام کاربری و رمز پنل' }, { v: 'token', label: 'توکن API' }], authTab)}</div>
        <div class="stack" id="pTokenBox" ${authTab === 'login' ? 'hidden' : ''}>
          <div class="field"><label for="pToken">توکن API</label>
            <input class="input ltr" id="pToken" type="password" placeholder="${savedPh(p.has_token)}" autocomplete="off">
            <span class="hint">از پنل: تنظیمات ← امنیت ← API Token. خالی بذاری، همون قبلی می‌مونه.</span></div>
        </div>
        <div class="stack" id="pLoginBox" ${authTab === 'login' ? '' : 'hidden'}>
          <p class="small muted">یک بار با نام کاربری و رمز پنل وارد می‌شم و یه توکن مخصوص این برنامه می‌سازم؛ رمز پنل ذخیره نمی‌شه.</p>
          <div class="form-row two">
            <div class="field"><label for="pUser">نام کاربری پنل</label><input class="input ltr" id="pUser" autocomplete="off"></div>
            <div class="field"><label for="pPass">رمز پنل</label><input class="input ltr" id="pPass" type="password" autocomplete="new-password"></div>
          </div>
          <div class="field"><label for="p2fa">کد ورود دومرحله‌ای <span class="muted">(فقط اگه روشنه)</span></label><input class="input ltr" id="p2fa" inputmode="numeric" style="max-width:180px"></div>
          <div><button class="btn btn-primary" id="pConnect">${icon('lock')}وصل شو و توکن بساز</button></div>
        </div>
        <div class="hstack wrap"><button class="btn" id="pTest">${icon('refresh')}تست اتصال</button><div id="pResult"></div></div>
      </div>
    </details>

    ${accOpen('phone')}
      ${accHead('mobile', 'اتصال گوشی', 'پیامک‌ها از سیم‌کارت خود گوشیت فرستاده می‌شن', setupPill(phoneReady))}
      <div class="stack">
        <div class="sms-preview small" style="border-style:solid">
          <b>راه‌اندازی یک‌باره:</b> اپ <b>SMS Gateway for Android</b> رو از سایت sms-gate.app روی گوشی نصب کن ← اجازهٔ پیامک بده ← تو صفحهٔ اول «Cloud Server» رو روشن کن ← نام کاربری و رمزی که نشون می‌ده رو اینجا وارد کن. بهینه‌سازی باتری اپ رو خاموش کن (سامسونگ: باتری ← «نامحدود» و «برنامه‌هایی که هرگز نمی‌خوابند») و تو اپ <span class="ltr">Settings ← Ping</span> رو <b>۳۰۰</b> بذار.
        </div>
        ${phoneReady ? `<div class="hstack wrap"><button class="btn" id="phCheck">${icon('refresh')}بررسی دوبارهٔ گوشی</button><div class="small muted" id="phState"></div></div>` : ''}
        <div class="field"><span class="label">روش اتصال</span>${ui.seg('phMode', [{ v: 'cloud', label: 'سرور ابری اپ' }, { v: 'private', label: 'سرور شخصی' }], ph.mode)}</div>
        <div class="field" id="phUrlBox" ${ph.mode === 'private' ? '' : 'hidden'}><label for="phUrl">آدرس سرور شخصی</label>
          <input class="input ltr" id="phUrl" value="${esc(ph.mode === 'private' ? ph.url : '')}" placeholder="https://sms.example.com/api/3rdparty/v1" spellcheck="false"></div>
        <div class="form-row two">
          <div class="field"><label for="phUser">نام کاربری (از اپ)</label><input class="input ltr" id="phUser" value="${esc(ph.username)}" autocomplete="off"></div>
          <div class="field"><label for="phPass">رمز (از اپ)</label><input class="input ltr" id="phPass" type="password" placeholder="${savedPh(ph.has_password)}" autocomplete="new-password"></div>
        </div>
        <div class="form-row two">
          <div class="field"><label for="line1">اسم خط ۱</label><input class="input" id="line1" value="${esc(ph.line1)}" placeholder="مثلاً همراه اول"></div>
          <div class="field"><label for="line2">اسم خط ۲</label><input class="input" id="line2" value="${esc(ph.line2)}" placeholder="مثلاً ایرانسل"></div>
        </div>
        <div class="field"><span class="label">خط پیش‌فرض</span>${ui.lineSeg('phDefault', ph.defaultLine)}</div>
        <div class="divider" style="margin:4px 0"></div>
        <div class="field"><label for="phTest">پیامک آزمایشی <span class="muted">(اول تنظیمات رو ذخیره کن)</span></label>
          <div class="hstack wrap"><input class="input ltr" id="phTest" inputmode="tel" placeholder="09xxxxxxxxx" style="max-width:220px">
            <button class="btn" id="phTestBtn">${icon('send')}ارسال آزمایشی</button><div id="phResult"></div></div></div>
      </div>
    </details>

    ${accOpen('sending')}
      ${accHead('clock', 'قوانین ارسال', 'برای پیامک‌های خودکار و همگانی (به وقت تهران)', `<span class="pill">${fa(snd.from)} تا ${fa(snd.to)}</span>`)}
      <div class="stack">
        <div class="field"><span class="label">ساعت مجاز ارسال</span>
          <div class="inline-num">از <input class="input" id="sFrom" type="time" value="${esc(snd.from)}" style="width:120px"> تا <input class="input" id="sTo" type="time" value="${esc(snd.to)}" style="width:120px"></div>
          <span class="hint">بیرون از این ساعت پیامک‌ها صبر می‌کنن و اول وقت بعدی فرستاده می‌شن. پیامک تکی و آزمایشی همون لحظه می‌رن.</span></div>
        <div class="form-row two">
          <div class="field"><label>فاصلهٔ بین پیامک‌ها</label><div class="inline-num"><input class="input" id="sGap" inputmode="numeric" value="${fa(snd.gapSec)}"> ثانیه</div>
            <span class="hint">فاصله باعث می‌شه اپراتور خطت رو به‌خاطر ارسال زیاد محدود نکنه.</span></div>
          <div class="field"><label>سقف روزانه</label><div class="inline-num"><input class="input" id="sLimit" inputmode="numeric" value="${fa(snd.dailyLimit)}"> پیامک در روز</div></div>
        </div>
      </div>
    </details>

    ${accOpen('app')}
      ${accHead('globe', 'آدرس برنامه', 'اگه دامنه یا پورت عوض شد، از همین‌جا')}
      <div class="stack">
        <div class="form-row two">
          <div class="field"><label for="aAddr">دامنهٔ برنامه <span class="muted">(اختیاری)</span></label><input class="input ltr" id="aAddr" value="${esc(app.address)}" spellcheck="false" placeholder="sms.example.com"></div>
          <div class="field"><label for="aPort">پورت</label><input class="input ltr" id="aPort" inputmode="numeric" value="${esc(app.port)}"></div>
        </div>
        <div class="form-row two">
          <div class="field"><label for="aCert">مسیر گواهی SSL <span class="muted">(برای https)</span></label><input class="input ltr" id="aCert" value="${esc(app.cert)}" spellcheck="false" placeholder="/root/cert/.../fullchain.pem"></div>
          <div class="field"><label for="aKey">مسیر کلید گواهی</label><input class="input ltr" id="aKey" value="${esc(app.key)}" spellcheck="false" placeholder="/root/cert/.../privkey.pem"></div>
        </div>
        <div class="hstack wrap"><button class="btn btn-sm" id="aUseCert">${icon('lock', 'i-sm')}استفاده از گواهی پنل</button>
          <span class="small muted">با تغییر پورت یا گواهی، برنامه خودش دوباره راه‌اندازی می‌شه.</span></div>
        <div class="sms-preview small" style="border-style:solid">
          <b>نصب روی گوشی مثل برنامه (بدون نوار آدرس):</b> برنامه باید با <b>https</b> باز بشه. راحت‌ترین راه کلادفلره:
          یه رکورد DNS برای دامنه (مثلاً sms.yourdomain.com) به آی‌پی همین سرور با ابر نارنجی، حالت SSL «Flexible»
          و پورت برنامه یکی از پورت‌های ۸۴۴۳، ۲۰۸۳، ۲۰۸۷، ۲۰۵۳، ۲۰۹۶ یا ۴۴۳ (نصب‌کننده خودش یکی‌شون رو گذاشته).
          بعد آدرس https رو تو Chrome گوشی باز کن ← منوی ⋮ ← «نصب برنامه» (یا گزینهٔ «نصب به‌صورت برنامه» تو منوی همین برنامه).
        </div>
      </div>
    </details>

    ${accOpen('password')}
      ${accHead('lock', 'رمز ورود برنامه')}
      <div class="form-row two">
        <div class="field"><label for="aOld">رمز فعلی</label><input class="input ltr" id="aOld" type="password" autocomplete="current-password"></div>
        <div class="field"><label for="aNew">رمز جدید</label><input class="input ltr" id="aNew" type="password" autocomplete="new-password"></div>
      </div>
      <div class="mt"><button class="btn" id="aPassBtn">${icon('check')}تغییر رمز</button></div>
    </details>

    ${accOpen('backup')}
      ${accHead('download', 'پشتیبان', 'شماره‌ها و همهٔ تنظیمات فقط روی همین سرورن؛ پشتیبان داشته باش', bk.telegram ? '<span class="pill ok">خودکار روشنه</span>' : '<span class="pill">خودکار خاموشه</span>')}
      <div class="stack">
        <div class="hstack wrap">
          <button class="btn" id="bkDown">${icon('download')}دانلود پشتیبان کامل</button>
          <button class="btn" id="bkUp">${icon('refresh')}بازگردانی از پشتیبان</button>
          <button class="btn" id="xlsDown">${icon('text')}خروجی اکسل شماره‌ها</button>
          <input type="file" id="bkFile" accept=".db,.json,application/octet-stream,application/json" hidden>
        </div>
        <p class="hint small muted">پشتیبان کامل همه‌چیز رو داره: اتصال پنل و گوشی، شماره‌ها، متن‌ها و تنظیمات. اگه سرور عوض شد: برنامه رو روی سرور جدید نصب کن، وارد شو و همین فایل رو «بازگردانی» کن؛ بعدش با رمز قبلی وارد می‌شی. اکسل شماره‌ها حتی وقتی پنل در دسترس نیست هم خروجی می‌ده.</p>

        <div class="divider" style="margin:4px 0"></div>
        <div class="setting-row"><div class="txt"><b>ربات تلگرام: پشتیبان خودکار و گزارش‌ها</b><small>فایل پشتیبان، گزارش پیامک‌ها و هشدار قطعی پنل یا گوشی به ربات تلگرامت فرستاده می‌شه.</small></div></div>
        <div class="stack" id="tgBox">
          <div class="sms-preview small" style="border-style:solid">
            <b>ساخت ربات (یک‌باره):</b> تو تلگرام به <b>@BotFather</b> پیام بده ← <span class="ltr">/newbot</span> ← یه اسم بده ← توکنی که می‌ده رو اینجا بذار. بعد ربات جدیدت رو باز کن و <span class="ltr">/start</span> بفرست و «پیدا کردن خودکار» رو بزن. بهتره یه ربات جدید فقط برای پشتیبان بسازی، نه رباتی که برنامهٔ دیگه‌ای باهاش کار می‌کنه.
          </div>
          <div class="form-row two">
            <div class="field"><label for="tgToken">توکن ربات</label><input class="input ltr" id="tgToken" type="password" placeholder="${savedPh(bk.has_token)}" autocomplete="off"></div>
            <div class="field"><label for="tgChat">شناسهٔ چت</label>
              <div class="hstack"><input class="input ltr" id="tgChat" value="${esc(bk.chatId)}" inputmode="numeric" placeholder="123456789" style="flex:1">
                <button class="btn btn-sm" id="tgDetect" type="button">پیدا کردن خودکار</button></div></div>
          </div>
          <div class="field"><span class="label">چی بفرسته؟ (ساعت‌ها به وقت تهران)</span>
            <div class="stack-sm tg-opts">
              <div class="hstack wrap"><label class="check"><input type="checkbox" id="tgOn" ${bk.telegram ? 'checked' : ''}>💾 پشتیبان کامل + اکسل شماره‌ها، هر روز ساعت</label>
                <input class="input" id="tgTime" type="time" value="${esc(bk.time)}" style="width:130px"></div>
              <label class="check"><input type="checkbox" id="rpHourly" ${rp.hourly ? 'checked' : ''}>🔔 گزارش ساعتی (فقط اگه تو اون ساعت پیامکی رفت، نرفت، یا کسی بدون شماره به حد هشدار رسید)</label>
              <div class="hstack wrap"><label class="check"><input type="checkbox" id="rpDaily" ${rp.daily ? 'checked' : ''}>📊 خلاصهٔ روزانه، ساعت</label>
                <input class="input" id="rpTime" type="time" value="${esc(rp.dailyTime)}" style="width:130px"></div>
              <label class="check"><input type="checkbox" id="rpHealth" ${rp.health ? 'checked' : ''}>🔴 هشدار فوری وقتی پنل یا گوشی قطع می‌شه (و وقتی دوباره وصل می‌شه)</label>
            </div></div>
          <div class="small muted">آخرین پشتیبان: ${bk.lastSent ? esc(bk.lastSentText) : 'هنوز فرستاده نشده'}${bk.lastError ? ` · <span style="color:var(--danger)">${esc(bk.lastError)}</span>` : ''}</div>
          <div class="hstack wrap">
            <button class="btn btn-primary" id="tgSave" type="button">${icon('check')}ذخیره</button>
            <button class="btn" id="tgTest" type="button">${icon('send')}پیام آزمایشی</button>
            <button class="btn" id="tgReport" type="button">${icon('history')}گزارش آزمایشی</button>
            <button class="btn" id="tgSend" type="button">${icon('download')}ارسال پشتیبان الان</button>
          </div>
          <div id="tgResult"></div>
        </div>
      </div>
    </details>

    ${accOpen('update')}
      ${accHead('refresh', 'آپدیت', '', `<span class="pill">نسخهٔ <span class="ltr">${esc(s.version)}</span></span>`)}
      <div class="hstack wrap">
        <span class="small muted">نسخهٔ برنامه: <span class="ltr">${esc(s.version)}</span></span>
        <span class="spacer"></span>
        <button class="btn btn-sm" id="updBtn">${icon('download', 'i-sm')}بررسی و نصب آپدیت</button>
      </div>
    </details>

    ${accOpen('log')}
      ${accHead('history', 'گزارش برنامه', 'اگه چیزی کار نکرد، اینجا علتش نوشته شده؛ می‌تونی کپی کنی و بفرستی')}
      <div class="hstack wrap"><button class="btn btn-sm" id="logBtn">${icon('refresh', 'i-sm')}نمایش گزارش</button>
        <button class="btn btn-sm" id="logCopy" hidden>${icon('copy', 'i-sm')}کپی گزارش</button></div>
      <pre class="log-box" id="logBox" hidden></pre>
    </details>

    <div class="save-bar" id="setBar" hidden><button class="btn btn-primary btn-block" id="saveSet">${icon('check')}ذخیرهٔ تنظیمات</button></div>
  </div>`;

  const el = id => $('#' + id, view); // صفحه هنوز تو سند نیست، پس همه‌جا داخل خودش می‌گردیم
  // دکمهٔ ذخیره (پنل، گوشی، ارسال، آدرس) وقتی یکی از این بخش‌ها بازه یا چیزی عوض شده، پایین صفحه دم دسته
  const MAIN = ['panel', 'phone', 'sending', 'app'];
  let dirty = false;
  const syncBar = () => { el('setBar').hidden = !(dirty || MAIN.some(id => SettingsView.open.has(id))); };
  const markDirty = () => { dirty = true; syncBar(); };
  $$('details.acc', view).forEach(d => {
    d.addEventListener('toggle', () => {
      if (d.open) SettingsView.open.add(d.dataset.sec);
      else SettingsView.open.delete(d.dataset.sec);
      syncBar();
    });
    if (MAIN.includes(d.dataset.sec)) {
      const onEdit = e => { if (!['pUser', 'pPass', 'p2fa', 'phTest'].includes(e.target.id)) markDirty(); };
      d.addEventListener('input', onEdit);
      d.addEventListener('change', onEdit);
    }
  });
  syncBar();

  el('logBtn').onclick = async e => {
    const lines = await busy(e.currentTarget, () => api.logs());
    const box = el('logBox');
    box.textContent = lines.length ? lines.slice().reverse().join('\n') : 'هنوز گزارشی نیست.';
    box.hidden = false;
    el('logCopy').hidden = !lines.length;
    el('logCopy').onclick = () => copyText(box.textContent);
  };

  const showBox = (box, ok, html) => { box.innerHTML = `<div class="result ${ok ? 'ok' : 'danger'}">${icon(ok ? 'check' : 'alert')}${html}</div>`; };
  const panelForm = () => ({
    type: el('pType').value, url: el('pUrl').value.trim(), linkHost: el('pHost').value.trim(),
    auth: segVal(view, 'pAuth') === 'login' ? p.auth : 'token', token: el('pToken').value.trim(),
  });

  // «تست اتصال» با اطلاعات ذخیره‌شده/توکن کار می‌کنه؛ تو حالت «نام کاربری و رمز» خود دکمهٔ «وصل شو» تست هم می‌کنه
  const syncTestBtn = () => { el('pTest').hidden = segVal(view, 'pAuth') === 'login' && !p.has_token; };
  syncTestBtn();
  $('.seg[data-name="pAuth"]', view).addEventListener('change', e => {
    const login = e.currentTarget.dataset.value === 'login';
    el('pTokenBox').hidden = login;
    el('pLoginBox').hidden = !login;
    syncTestBtn();
  });
  $('.seg[data-name="phMode"]', view).addEventListener('change', e => { el('phUrlBox').hidden = e.currentTarget.dataset.value !== 'private'; });

  el('pTest').onclick = async e => {
    el('pResult').innerHTML = '';
    try {
      const r = await busy(e.currentTarget, () => api.testPanel(panelForm()));
      showBox(el('pResult'), true, `وصل شد${r.version ? ` · نسخهٔ <span class="ltr">${esc(r.version)}</span>` : ''} · ${fa(r.clients)} کانفیگ`);
      if (r.url && r.url !== el('pUrl').value) { el('pUrl').value = r.url; markDirty(); }
      if (!el('pHost').value && r.linkHost) { el('pHost').value = r.linkHost; markDirty(); }
    } catch (err) {
      showBox(el('pResult'), false, esc(err.message));
    }
  };
  el('pConnect').onclick = async e => {
    el('pResult').innerHTML = '';
    try {
      const r = await busy(e.currentTarget, () => api.connectPanel({
        url: el('pUrl').value.trim(), username: el('pUser').value.trim(), password: el('pPass').value, twoFactorCode: el('p2fa').value.trim(),
      }));
      toast(`به پنل وصل شد · ${fa(r.clients)} کانفیگ · ${r.auth === 'token' ? 'توکن مخصوص برنامه ساخته شد' : 'با نام کاربری و رمز'}`);
      renderTopStatus();
      App.go();  // آدرس تمیزشده و روش اتصال جدید رو نشون بده
    } catch (err) {
      showBox(el('pResult'), false, esc(err.message));
    }
  };

  const check = el('phCheck');
  if (check) check.onclick = async () => {
    const out = el('phState');
    const ph = await runPhoneCheck(check, out);
    out.textContent = [ph.device, ph.lastSeenAgo != null ? 'آخرین ارتباط ' + agoText(ph.lastSeenAgo) : '', ph.ok ? 'وصله' : ph.error].filter(Boolean).join(' · ');
  };
  el('phTestBtn').onclick = async e => {
    const n = normalizePhone(el('phTest').value);
    if (!n || !phoneOk(n)) return toast(phoneError(n), 'alert');
    const box = el('phResult');
    box.innerHTML = '';
    let sent;
    try {
      sent = await busy(e.currentTarget, () => api.testPhone(n, Number(segVal(view, 'phDefault'))));
    } catch (err) {
      return showBox(box, false, esc(err.message));
    }
    // پیامک اول به سرور اپ می‌ره، بعد گوشی برش می‌داره و از سیم‌کارت می‌فرسته؛ مرحله‌به‌مرحله دنبالش می‌کنیم
    const STEP = {
      Pending: 'رسید به سرور اپ؛ منتظرم گوشی برش داره…',
      Processed: 'گوشی گرفت و داره از سیم‌کارت می‌فرسته…',
    };
    box.innerHTML = `<div class="result" style="background:var(--info-soft);color:var(--info)">${icon('clock')}رسید به سرور اپ؛ منتظرم گوشی برش داره…</div>`;
    for (let i = 0; i < 20; i++) {
      await wait(3000);
      if (!document.body.contains(box)) return;
      let st;
      try { st = await api.messageState(sent.id); } catch { continue; }
      if (st.status === 'delivered') return showBox(box, true, 'به گیرنده رسید');
      if (st.status === 'sent') return showBox(box, true, 'از سیم‌کارت گوشی فرستاده شد');
      if (st.status === 'failed') return showBox(box, false, 'گوشی نتونست بفرسته: ' + esc(st.error || 'علت نامعلوم'));
      if (STEP[st.raw]) box.querySelector('.result').lastChild.textContent = STEP[st.raw];
    }
    box.innerHTML = `<div class="result danger" style="align-items:flex-start">${icon('alert')}<div>
      گوشی پیامک رو از سرور اپ برنداشت. تو اپ گوشی:<br>
      ۱. دکمهٔ <b>START SERVICE</b> پایین صفحه رو بزن (باید یه اعلان ثابت بیاد).<br>
      ۲. Settings ← Cloud Server ← <b>Notification channel</b> رو بذار <b>SSE Only</b>، اپ رو کامل ببند و دوباره باز کن.<br>
      ۳. بهینه‌سازی باتری اپ رو خاموش کن.<br>
      وضعیت این پیامک تو «تاریخچه» خودکار به‌روز می‌شه.</div></div>`;
  };

  el('aUseCert').onclick = async e => {
    const r = await busy(e.currentTarget, () => api.panelCerts());
    if (!r.cert) return toast('پنل گواهی SSL نداره', 'alert');
    el('aCert').value = r.cert;
    el('aKey').value = r.key;
    if (!el('aAddr').value && r.domain) el('aAddr').value = r.domain;
    markDirty();
    toast('مسیر گواهی پنل گذاشته شد؛ ذخیره رو بزن');
  };

  el('saveSet').onclick = async e => {
    const next = {
      panel: panelForm(),
      phone: {
        mode: segVal(view, 'phMode'), url: segVal(view, 'phMode') === 'private' ? el('phUrl').value.trim() : 'https://api.sms-gate.app/3rdparty/v1',
        username: el('phUser').value.trim(), password: el('phPass').value,
        line1: el('line1').value.trim(), line2: el('line2').value.trim(), defaultLine: Number(segVal(view, 'phDefault')),
      },
      sending: { from: el('sFrom').value, to: el('sTo').value, gapSec: Number(toEn(el('sGap').value)) || 20, dailyLimit: Number(toEn(el('sLimit').value)) || 50 },
      app: { address: el('aAddr').value.trim(), port: Number(toEn(el('aPort').value)) || app.port, cert: el('aCert').value.trim(), key: el('aKey').value.trim() },
    };
    const r = await busy(e.currentTarget, () => api.saveSettings(next));
    dirty = false;
    App.lines = [next.phone.line1, next.phone.line2];
    renderTopStatus();
    if (!r.restart) return toast('تنظیمات ذخیره شد');
    const https = next.app.cert && next.app.key;
    const url = `${https ? 'https' : 'http'}://${next.app.address || location.hostname}:${next.app.port}/`;
    toast('ذخیره شد؛ برنامه داره با آدرس جدید راه‌اندازی می‌شه…');
    setTimeout(() => { location.href = url; }, 5000);
  };

  el('aPassBtn').onclick = async e => {
    if (el('aNew').value.length < 6) return toast('رمز جدید حداقل ۶ حرف باشه', 'alert');
    await busy(e.currentTarget, () => api.changePassword(el('aOld').value, el('aNew').value));
    el('aOld').value = el('aNew').value = '';
    toast('رمز عوض شد');
  };

  el('bkDown').onclick = e => busy(e.currentTarget, () => api.downloadBackup());
  el('xlsDown').onclick = e => busy(e.currentTarget, () => api.exportContacts());
  el('bkUp').onclick = () => el('bkFile').click();
  el('bkFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.json')) {  // پشتیبان قدیمی (فقط شماره‌ها و متن‌ها)
      let data;
      try { data = JSON.parse(await file.text()); } catch { return toast('فایل پشتیبان خراب یا نامعتبره', 'alert'); }
      if (!await confirmBox({ title: 'بازگردانی از پشتیبان', text: 'شماره‌ها، متن‌ها و قوانین هشدار از فایل برمی‌گردن. ادامه بدم؟' })) return;
      const r = await busy(null, () => api.restore(data));
      return toast(`${fa(r.contacts)} شماره برگشت`);
    }
    if (!await confirmBox({ title: 'بازگردانی پشتیبان کامل', text: 'همهٔ اطلاعات فعلی برنامه (اتصال پنل و گوشی، شماره‌ها، متن‌ها، تنظیمات و رمز ورود) با محتوای این فایل عوض می‌شه. ادامه بدم؟', ok: 'بازگردانی کن', danger: true })) return;
    await busy(null, () => api.restoreDb(file));
    toast('بازگردانی شد؛ اگه رمز فایل پشتیبان فرق داشت، با همون وارد شو');
    setTimeout(() => location.reload(), 2000);
  };

  // پشتیبان خودکار تلگرام
  const tgBox = (ok, html) => showBox(el('tgResult'), ok, html);
  const tgForm = () => ({ telegram: el('tgOn').checked, token: el('tgToken').value.trim(), chatId: toEn(el('tgChat').value).trim(), time: el('tgTime').value });
  const rpForm = () => ({ hourly: el('rpHourly').checked, daily: el('rpDaily').checked, dailyTime: el('rpTime').value, health: el('rpHealth').checked });
  const saveTg = () => api.saveSettings({ backup: tgForm(), reports: rpForm() });
  el('tgSave').onclick = async e => {
    await busy(e.currentTarget, saveTg);
    toast('تنظیمات ربات تلگرام ذخیره شد');
  };
  el('tgReport').onclick = async e => {
    try {
      await busy(e.currentTarget, async () => { await saveTg(); return api.telegramReport(); });
      tgBox(true, 'خلاصهٔ امروز تو تلگرام فرستاده شد');
    } catch (err) { tgBox(false, esc(err.message)); }
  };
  el('tgDetect').onclick = async e => {
    try {
      const chats = await busy(e.currentTarget, () => api.telegramDetect(el('tgToken').value.trim()));
      el('tgChat').value = chats[chats.length - 1].id;
      tgBox(true, `پیدا شد: ${esc(chats[chats.length - 1].name)} (<span class="ltr">${esc(chats[chats.length - 1].id)}</span>)؛ ذخیره رو بزن`);
    } catch (err) { tgBox(false, esc(err.message)); }
  };
  el('tgTest').onclick = async e => {
    try {
      await busy(e.currentTarget, () => api.telegramTest(el('tgToken').value.trim(), toEn(el('tgChat').value).trim()));
      tgBox(true, 'پیام آزمایشی تو تلگرام فرستاده شد');
    } catch (err) { tgBox(false, esc(err.message)); }
  };
  el('tgSend').onclick = async e => {
    try {
      await busy(e.currentTarget, async () => { await saveTg(); return api.telegramSend(); });
      tgBox(true, 'فایل پشتیبان و اکسل شماره‌ها به تلگرام فرستاده شد');
    } catch (err) { tgBox(false, esc(err.message)); }
  };

  el('updBtn').onclick = async e => {
    const r = await busy(e.currentTarget, () => api.update());
    if (!r.updated) return toast('برنامه به‌روزه');
    toast('آپدیت نصب شد؛ برنامه چند ثانیه دیگه دوباره بالا میاد');
    setTimeout(() => location.reload(), 7000);
  };
};
