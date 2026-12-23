// اتصال صفحه‌ها به سرور برنامه. (برای پیش‌نمایش بدون سرور، mock.js همین توابع رو با اطلاعات نمونه داره.)

// نوار «در حال کار» بالای صفحه: هر درخواستی که بیشتر از یه لحظه طول بکشه، معلوم باشه برنامه مشغوله
const Net = {
  active: 0, timer: 0,
  start() { if (++this.active === 1) this.timer = setTimeout(() => document.body.classList.add('loading'), 150); },
  end() { if (--this.active === 0) { clearTimeout(this.timer); document.body.classList.remove('loading'); } },
};

async function req(method, path, body, { quiet = false } = {}) {
  const headers = { 'X-Requested-With': 'XMLHttpRequest' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  // بدون مهلت، یه درخواست گیرکرده صفحه رو برای همیشه منتظر نگه می‌داشت
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), method === 'GET' ? 60_000 : 150_000);
  if (!quiet) Net.start();
  let r, j = {};
  try {
    r = await fetch(path, { method, headers, credentials: 'same-origin', signal: abort.signal, body: body === undefined ? undefined : JSON.stringify(body) });
    try { j = await r.json(); } catch (e) { if (abort.signal.aborted) throw e; }
  } catch {
    throw new Error(abort.signal.aborted ? 'سرور خیلی دیر جواب داد؛ دوباره امتحان کن.' : 'به سرور برنامه وصل نشد؛ اینترنت رو چک کن.');
  } finally {
    clearTimeout(timeout);
    if (!quiet) Net.end();
  }
  if (r.status === 401 && path !== '/api/login') {
    App.onUnauthorized();
    throw Object.assign(new Error(j.error || 'اول وارد شو'), { toasted: true });
  }
  if (!r.ok || j.ok === false) throw new Error(j.error || `خطای ارتباط با سرور (کد ${r.status})`);
  return j.data;
}

// چند بار زدن پشت سر هم، چند درخواست تکراری نسازه؛ بعد از هر تغییر، جواب‌های در راه دیگه استفاده نمی‌شن
const pending = new Map();
function get(path, opts) {
  let p = pending.get(path);
  if (!p) {
    p = req('GET', path, undefined, opts).finally(() => { if (pending.get(path) === p) pending.delete(path); });
    pending.set(path, p);
  }
  return p;
}
const post = (path, body = {}) => { pending.clear(); return req('POST', path, body).finally(() => pending.clear()); };

async function failFrom(r) {
  if (r.status === 401) {
    App.onUnauthorized();
    return Object.assign(new Error('اول وارد شو'), { toasted: true });
  }
  let j = {};
  try { j = await r.json(); } catch {}
  return new Error(j.error || `خطای ارتباط با سرور (کد ${r.status})`);
}

// دانلود فایل (پشتیبان، اکسل) با اسمی که سرور می‌ده
async function download(path, fallbackName) {
  const r = await fetch(path, { credentials: 'same-origin' });
  if (!r.ok) throw await failFrom(r);
  const m = (r.headers.get('Content-Disposition') || '').match(/filename\*=UTF-8''([^;]+)/);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = m ? decodeURIComponent(m[1]) : fallbackName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// QR از روی خود لینک (لینک‌ها ممکنه حروف فارسی داشته باشن → اول به UTF-8)
function makeQr(text) {
  const q = qrcode(0, 'L');
  q.addData(unescape(encodeURIComponent(text)));
  q.make();
  return q.createSvgTag(4, 2);
}

const api = {
  me: () => get('/api/me'),
  login: password => post('/api/login', { password }),
  logout: () => post('/api/logout'),
  changePassword: (oldPass, newPass) => post('/api/password', { old: oldPass, new: newPass }),

  status: () => get('/api/status', { quiet: true }),
  summary: () => get('/api/summary'),
  inbounds: () => get('/api/inbounds'),
  clients: fresh => get('/api/clients' + (fresh ? '?fresh=1' : '')),
  addClient: c => post('/api/clients/add', c),
  saveClient: (email, patch) => post('/api/clients/update', { email, ...patch }),
  renewClient: (email, r) => post('/api/clients/renew', { email, ...r }),
  resetTraffic: email => post('/api/clients/reset', { email }),
  deleteClient: email => post('/api/clients/delete', { email }),
  async links(c) {
    const r = await get('/api/clients/links?email=' + encodeURIComponent(c.email));
    return { config: r.config[0] || '', all: r.config, sub: r.sub || '', qr: makeQr };
  },

  rules: () => get('/api/rules'),
  saveRules: rules => post('/api/rules', rules),
  templates: () => get('/api/templates'),
  saveTemplate: t => post('/api/templates/save', t),
  deleteTemplate: id => post('/api/templates/delete', { id }),

  history: limit => get('/api/history' + (limit ? '?limit=' + limit : '')),
  retry: id => post('/api/history/retry', { id }),
  broadcasts: () => get('/api/broadcasts'),
  sendBroadcast: b => post('/api/broadcasts/send', b),
  cancelBroadcast: id => post('/api/broadcasts/cancel', { id }),
  sendOne: (email, text, line) => post('/api/send', { email, text, line: Number(line) }),

  settings: () => get('/api/settings'),
  saveSettings: s => post('/api/settings', s),
  testPanel: panel => post('/api/test/panel', panel ? { panel } : {}),
  connectPanel: p => post('/api/panel/connect', p),
  panelCerts: () => get('/api/panel/certs'),
  testPhone: (phone, line) => post('/api/test/phone', { phone, line }),
  wakePhone: () => post('/api/phone/check'),
  phoneState: () => get('/api/phone/check', { quiet: true }),
  messageState: id => get('/api/messages/state?id=' + id, { quiet: true }),
  backup: () => get('/api/backup'),
  restore: data => post('/api/restore', data),
  downloadBackup: () => download('/api/backup/full', 'smsbot-backup.db'),
  exportContacts: () => download('/api/export/contacts', 'smsbot-numbers.xlsx'),
  async restoreDb(file) {
    const r = await fetch('/api/restore/db', {
      method: 'POST', credentials: 'same-origin', body: file,
      headers: { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/octet-stream' },
    });
    if (!r.ok) throw await failFrom(r);
    return true;
  },
  telegramDetect: token => post('/api/telegram/detect', { token }),
  telegramTest: (token, chatId) => post('/api/telegram/test', { token, chatId }),
  telegramSend: () => post('/api/telegram/send'),
  telegramReport: () => post('/api/telegram/report'),
  update: () => post('/api/update'),
  logs: () => get('/api/logs'),
};
