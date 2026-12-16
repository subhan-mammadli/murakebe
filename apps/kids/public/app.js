/* global google, qrcode */

const STORAGE_LANG = 'mk_parent_lang';
const CHANNEL_ID_PATTERN = /^[A-Za-z0-9_-]{10,64}$/;

const MESSAGES = {
  en: {
    pageTitle: 'Murakebe Kids — Parent',
    signOut: 'Sign out',
    loading: 'Loading',
    loadingBody: 'Preparing the parent panel…',
    configEyebrow: 'Setup needed',
    configTitle: 'Google sign-in is not configured',
    configBody:
      'GOOGLE_CLIENT_ID is not set for this Worker. See apps/kids/README.md for the setup steps.',
    signInEyebrow: 'Parent panel',
    signInTitle: 'Murakebe Kids',
    signInIntro: 'Sign in with your Google account to manage family rules and pair child devices.',
    privacyTitle: 'Privacy note',
    privacyNote:
      'This is only for Murakebe Kids. Blocked words and the manual channel list are stored on this server and delivered to the paired child device. The main Murakebe app still uses no account and stays local-only.',
    googleUnavailable: 'Google sign-in could not be loaded. Check your connection and try again.',
    signInFailed: 'Could not sign in. Try again.',
    setupEyebrow: 'Family setup',
    setupTitle: 'Create your family',
    setupIntro:
      'Create a family space for your rules. Next you can generate a pairing code and connect a child device.',
    familyNameLabel: 'Family name',
    familyNamePlaceholder: 'Our family',
    createFamily: 'Create family',
    dashboardEyebrow: 'Parent panel',
    rulesTitle: 'Words to block',
    rulesNote:
      'One word or "quoted phrase" per line; -word adds an exception. Protected religious terms cannot be saved.',
    rulesPlaceholder: 'minecraft\nBoraLo',
    channelsTitle: 'Blocked channels',
    channelsNote:
      'Add a channel ID manually when the channel name or description is not enough. Remember to save.',
    channelIdPlaceholder: 'Channel ID starting with UC',
    channelNamePlaceholder: 'Channel name (optional)',
    addChannel: 'Add',
    channelRemove: 'Remove',
    channelAdded: 'Channel added. Save to keep it.',
    saveTitle: 'Save changes',
    saveNote: 'Paired devices receive the new rules the next time they open.',
    save: 'Save',
    saveStatus: 'Saved at {time}',
    pairTitle: 'Pair a child device',
    pairNote:
      'Open the Murakebe Kids app, choose "Pair with parent" and enter the code. The code is valid for 10 minutes and can be used once.',
    createPairing: 'Create pairing code',
    pairingBusy: 'Creating…',
    pairCodeLabel: 'Pairing code',
    pairQrNote:
      'You can also scan the QR code with the phone camera. Once used, the code binds that device to your family.',
    pairCountdown: 'Expires in {time}',
    pairExpired: 'Code expired. Create a new one.',
    qrUnavailable: 'QR code unavailable; use the code above.',
    devicesTitle: 'Paired devices',
    noDevices: 'No paired devices yet.',
    deviceCreated: 'Paired {date}',
    deviceLastSeen: 'Last seen {date}',
    deviceNeverSeen: 'Never connected',
    revoke: 'Revoke',
    revokeConfirm: 'Revoke this device? It will need a new pairing code.',
    footerNote:
      'Murakebe Kids parent panel. Blocked words are stored on this server so the child device needs internet access; the local-only privacy of the main Murakebe app does not apply to this edition.',
    errorGeneric: 'Something went wrong. Try again.',
    errorNetwork: 'Network unavailable. Try again.',
    errorUnauthorized: 'Your session expired. Sign in again.',
    errorNotConfigured: 'This Worker is not configured yet. Check apps/kids/README.md.',
    errorFamilyName: 'Family name is required.',
    errorFamilyExists: 'A family already exists.',
    errorRuleProtected: '"{term}" is a protected term and cannot be blocked.',
    errorRuleTooLong: 'A rule is too long.',
    errorTooManyRules: 'Too many rules.',
    errorRuleInvalid: 'A rule is not valid text.',
    errorChannelInvalid: 'Enter a valid channel ID (10–64 letters, numbers, _ or -).',
    errorChannelDuplicate: 'That channel is already on the list.',
    errorTooManyChannels: 'Too many channels.',
    errorPairing: 'Could not create a pairing code. Try again.',
  },
  tr: {
    pageTitle: 'Murakebe Kids — Ebeveyn',
    signOut: 'Çıkış yap',
    loading: 'Yükleniyor',
    loadingBody: 'Ebeveyn paneli hazırlanıyor…',
    configEyebrow: 'Kurulum gerekli',
    configTitle: 'Google girişi yapılandırılmadı',
    configBody:
      'Bu Worker için GOOGLE_CLIENT_ID ayarlanmamış. Kurulum adımları için apps/kids/README.md dosyasına bakın.',
    signInEyebrow: 'Ebeveyn paneli',
    signInTitle: 'Murakebe Kids',
    signInIntro:
      'Aile kurallarınızı yönetmek ve çocuk cihazlarını eşleştirmek için Google hesabınızla giriş yapın.',
    privacyTitle: 'Gizlilik notu',
    privacyNote:
      'Bu yalnızca Murakebe Kids içindir. Engellenen kelimeler ve manuel kanal listesi bu sunucuda saklanır; çocuk cihazı eşleştirildiğinde bu listeyi alır. Ana Murakebe uygulaması hesap kullanmaz ve yerel kalır.',
    googleUnavailable: 'Google girişi yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.',
    signInFailed: 'Giriş yapılamadı. Tekrar deneyin.',
    setupEyebrow: 'Aile kurulumu',
    setupTitle: 'Ailenizi oluşturun',
    setupIntro:
      'Kurallarınızı paylaşacak bir aile alanı oluşturun. Sonraki adımda bir eşleştirme kodu üretip çocuk cihazına bağlayabilirsiniz.',
    familyNameLabel: 'Aile adı',
    familyNamePlaceholder: 'Ailemiz',
    createFamily: 'Aileyi oluştur',
    dashboardEyebrow: 'Ebeveyn paneli',
    rulesTitle: 'Engellenecek kelimeler',
    rulesNote:
      'Her satıra bir kelime veya "tırnaklı ifade" yazın; -kelime istisna ekler. Korumalı dini terimler kaydedilemez.',
    rulesPlaceholder: 'minecraft\nBoraLo',
    channelsTitle: 'Engellenen kanallar',
    channelsNote:
      'Kanal adı veya açıklaması yeterli olmadığında kanal kimliğini elle ekleyin. Kaydetmeyi unutmayın.',
    channelIdPlaceholder: 'UC ile başlayan kanal kimliği',
    channelNamePlaceholder: 'Kanal adı (isteğe bağlı)',
    addChannel: 'Ekle',
    channelRemove: 'Kaldır',
    channelAdded: 'Kanal eklendi. Kaydetmeyi unutmayın.',
    saveTitle: 'Değişiklikleri kaydet',
    saveNote: 'Kaydettiğinizde eşleştirilmiş cihazlar bir sonraki açılışta yeni kuralları alır.',
    save: 'Kaydet',
    saveStatus: 'Kaydedildi · {time}',
    pairTitle: 'Çocuk cihazı eşleştir',
    pairNote:
      'Murakebe Kids uygulamasını açıp "Ebeveynle eşleştir" adımına kodu girin. Kod 10 dakika geçerlidir ve bir kez kullanılabilir.',
    createPairing: 'Eşleştirme kodu oluştur',
    pairingBusy: 'Oluşturuluyor…',
    pairCodeLabel: 'Eşleştirme kodu',
    pairQrNote:
      'Telefon kamerasıyla QR kodu da okutabilirsiniz. Kod bir kez kullanıldığında cihaz ailenize bağlanır.',
    pairCountdown: 'Kalan süre: {time}',
    pairExpired: 'Kodun süresi doldu. Yeni kod oluşturun.',
    qrUnavailable: 'QR kodu kullanılamıyor; yukarıdaki kodu girin.',
    devicesTitle: 'Bağlı cihazlar',
    noDevices: 'Henüz eşleştirilmiş cihaz yok.',
    deviceCreated: 'Eşleştirildi: {date}',
    deviceLastSeen: 'Son görülme: {date}',
    deviceNeverSeen: 'Henüz bağlanmadı',
    revoke: 'Kaldır',
    revokeConfirm: 'Bu cihazın bağlantısı kaldırılsın mı? Yeni bir eşleştirme kodu gerekecek.',
    footerNote:
      'Murakebe Kids ebeveyn paneli. Engellenen kelimeler bu sunucuda saklandığı için çocuk cihazının internet bağlantısı gerekir; ana Murakebe uygulamasındaki yerel-only gizlilik bu sürüm için geçerli değildir.',
    errorGeneric: 'Bir şeyler ters gitti. Tekrar deneyin.',
    errorNetwork: 'Ağ bağlantısı yok. Tekrar deneyin.',
    errorUnauthorized: 'Oturumunuzun süresi doldu. Yeniden giriş yapın.',
    errorNotConfigured: 'Bu Worker henüz yapılandırılmadı. apps/kids/README.md dosyasına bakın.',
    errorFamilyName: 'Aile adı gerekli.',
    errorFamilyExists: 'Zaten bir aile var.',
    errorRuleProtected: '"{term}" korumalı bir terim olduğu için engellenemez.',
    errorRuleTooLong: 'Bir kural çok uzun.',
    errorTooManyRules: 'Çok fazla kural var.',
    errorRuleInvalid: 'Bir kural geçerli bir metin değil.',
    errorChannelInvalid: 'Geçerli bir kanal kimliği girin (10–64 harf, rakam, _ veya -).',
    errorChannelDuplicate: 'Bu kanal zaten listede.',
    errorTooManyChannels: 'Çok fazla kanal var.',
    errorPairing: 'Eşleştirme kodu oluşturulamadı. Tekrar deneyin.',
  },
};

const state = {
  lang: initialLanguage(),
  clientId: null,
  user: null,
  family: null,
  channels: [],
  pairing: null,
  pairingTimer: null,
  googleReady: false,
  googleInitialized: false,
  savedAt: 0,
};

function initialLanguage() {
  const stored = localStorage.getItem(STORAGE_LANG);
  if (stored === 'tr' || stored === 'en') return stored;
  return navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

function t(key, vars = {}) {
  const table = MESSAGES[state.lang] ?? MESSAGES.en;
  let text = table[key] ?? MESSAGES.en[key] ?? key;
  for (const [name, value] of Object.entries(vars)) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

const $ = (id) => document.getElementById(id);

function locale() {
  return state.lang === 'tr' ? 'tr-TR' : 'en-US';
}

function formatDate(timestamp) {
  if (!timestamp) return '—';
  try {
    return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(timestamp),
    );
  } catch {
    return '—';
  }
}

function formatClock(timestamp) {
  try {
    return new Intl.DateTimeFormat(locale(), { timeStyle: 'short' }).format(new Date(timestamp));
  } catch {
    return '—';
  }
}

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      credentials: 'same-origin',
      headers: {
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch {
    const error = new Error('network');
    error.network = true;
    throw error;
  }
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const error = new Error(body?.message ?? `HTTP ${response.status}`);
    error.status = response.status;
    error.code = body?.error;
    error.body = body;
    throw error;
  }
  return body;
}

function setError(id, message) {
  const element = $(id);
  if (!element) return;
  if (message) {
    element.textContent = message;
    element.hidden = false;
  } else {
    element.textContent = '';
    element.hidden = true;
  }
}

function errorText(error) {
  if (error?.network) return t('errorNetwork');
  if (error?.status === 503 || error?.code === 'not_configured') {
    return t('errorNotConfigured');
  }
  switch (error?.code) {
    case 'unauthorized':
      return t('errorUnauthorized');
    case 'family_name_required':
      return t('errorFamilyName');
    case 'family_exists':
      return t('errorFamilyExists');
    case 'rule_protected':
      return t('errorRuleProtected', { term: error.body?.protectedTerm ?? '' });
    case 'rule_too_long':
      return t('errorRuleTooLong');
    case 'too_many_rules':
      return t('errorTooManyRules');
    case 'rule_invalid':
    case 'rules_required':
      return t('errorRuleInvalid');
    case 'channel_invalid':
    case 'channels_required':
      return t('errorChannelInvalid');
    case 'too_many_channels':
      return t('errorTooManyChannels');
    default:
      return error?.message || t('errorGeneric');
  }
}

function setView(view) {
  for (const id of [
    'view-loading',
    'view-config',
    'view-signin',
    'view-family-setup',
    'view-dashboard',
  ]) {
    $(id).hidden = id !== view;
  }
  $('signout').hidden = !state.user;
}

function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll('[data-i18n-placeholder]')) {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  }
  $('lang-toggle').textContent = state.lang === 'tr' ? 'EN' : 'TR';
  $('pair-qr').alt = t('pairCodeLabel');
  renderSaveStatus();
}

function renderSaveStatus() {
  const status = $('save-status');
  if (!state.savedAt) {
    status.hidden = true;
    return;
  }
  status.textContent = t('saveStatus', { time: formatClock(state.savedAt) });
  status.hidden = false;
}

function renderChannels() {
  const list = $('channel-list');
  list.replaceChildren();
  for (const channel of state.channels) {
    const item = document.createElement('li');
    item.className = 'chip';

    const info = document.createElement('div');
    info.className = 'chip-info';
    const name = document.createElement('span');
    name.className = 'chip-name';
    name.textContent = channel.name;
    const id = document.createElement('span');
    id.className = 'chip-id';
    id.textContent = channel.id;
    info.append(name, id);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = t('channelRemove');
    remove.addEventListener('click', () => {
      state.channels = state.channels.filter((entry) => entry.id !== channel.id);
      state.savedAt = 0;
      $('save-status').hidden = true;
      renderChannels();
    });

    item.append(info, remove);
    list.append(item);
  }
}

function renderDevices() {
  const devices = state.family?.devices ?? [];
  $('device-empty').hidden = devices.length > 0;
  const list = $('device-list');
  list.replaceChildren();

  for (const device of devices) {
    const item = document.createElement('li');
    item.className = 'device';

    const info = document.createElement('div');
    const name = document.createElement('span');
    name.className = 'device-name';
    name.textContent = device.name;
    const meta = document.createElement('span');
    meta.className = 'device-meta';
    const seen = device.lastSeenAt
      ? t('deviceLastSeen', { date: formatDate(device.lastSeenAt) })
      : t('deviceNeverSeen');
    meta.textContent = [
      t('deviceCreated', { date: formatDate(device.createdAt) }),
      seen,
      `${device.deviceId.slice(0, 16)}…`,
    ].join(' · ');
    info.append(name, meta);

    const revoke = document.createElement('button');
    revoke.type = 'button';
    revoke.className = 'remove';
    revoke.textContent = t('revoke');
    revoke.addEventListener('click', () => void revokeDevice(device.id, revoke));

    item.append(info, revoke);
    list.append(item);
  }
}

function formatPairingCode(code) {
  return code.length === 8 ? `${code.slice(0, 4)} ${code.slice(4)}` : code;
}

function renderPairing() {
  const panel = $('pairing-panel');
  if (!state.pairing) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  $('pair-code').textContent = formatPairingCode(state.pairing.code);
  const image = $('pair-qr');
  if (!state.pairing.qrRendered) {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(state.pairing.uri);
      qr.make();
      image.src = qr.createDataURL(5, 2);
      image.hidden = false;
      $('qr-wrap').hidden = false;
    } catch {
      image.hidden = true;
      $('qr-wrap').hidden = true;
    }
    state.pairing.qrRendered = true;
  }
  $('qr-fallback').hidden = !image.hidden;
  updatePairingCountdown();
}

function updatePairingCountdown() {
  if (!state.pairing) return;
  const left = Math.ceil((state.pairing.expiresAt - Date.now()) / 1000);
  const countdown = $('pair-countdown');
  if (left <= 0) {
    countdown.textContent = t('pairExpired');
    if (state.pairingTimer) {
      clearInterval(state.pairingTimer);
      state.pairingTimer = null;
    }
    return;
  }
  const minutes = Math.floor(left / 60);
  const seconds = String(left % 60).padStart(2, '0');
  countdown.textContent = t('pairCountdown', { time: `${minutes}:${seconds}` });
}

function renderDashboard({ fillRules = false } = {}) {
  $('family-title').textContent = state.family.name;
  $('account-email').textContent = state.user?.email ?? '';
  if (fillRules) $('rules-input').value = state.family.rules.join('\n');
  renderChannels();
  renderDevices();
  renderPairing();
}

async function loadFamily() {
  const data = await api('/api/family');
  if (!data.family) {
    state.family = null;
    state.channels = [];
    setView('view-family-setup');
    return;
  }
  state.family = data.family;
  state.channels = data.family.channels.map((channel) => ({ ...channel }));
  renderDashboard({ fillRules: true });
  setView('view-dashboard');
}

function waitForGoogle(timeoutMs = 8000) {
  if (window.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = $('google-script');
    const timer = setTimeout(() => reject(new Error('google_timeout')), timeoutMs);
    const done = () => {
      clearTimeout(timer);
      if (window.google?.accounts?.id) resolve();
      else reject(new Error('google_unavailable'));
    };
    script.addEventListener('load', done, { once: true });
    script.addEventListener('error', done, { once: true });
    if (document.readyState === 'complete' && script.dataset.loaded === 'true') done();
  });
}

async function setupGoogle() {
  if (!state.clientId) return;
  try {
    await waitForGoogle();
    if (!window.google?.accounts?.id) throw new Error('google_unavailable');
    if (!state.googleInitialized) {
      window.google.accounts.id.initialize({
        client_id: state.clientId,
        callback: handleGoogleCredential,
        ux_mode: 'popup',
        auto_select: false,
      });
      state.googleInitialized = true;
    }
    state.googleReady = true;
    renderGoogleButton();
  } catch {
    setError('signin-error', t('googleUnavailable'));
  }
}

function renderGoogleButton() {
  if (!state.googleReady || !window.google?.accounts?.id) return;
  const container = $('google-button');
  container.replaceChildren();
  window.google.accounts.id.renderButton(container, {
    theme: 'outline',
    size: 'large',
    shape: 'pill',
    text: 'continue_with',
    locale: state.lang === 'tr' ? 'tr' : 'en',
  });
}

async function handleGoogleCredential(response) {
  setError('signin-error', '');
  if (!response?.credential) {
    setError('signin-error', t('signInFailed'));
    return;
  }
  try {
    const result = await api('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential: response.credential }),
    });
    state.user = result.user;
    state.family = result.family;
    $('signout').hidden = false;
    if (state.family) await loadFamily();
    else setView('view-family-setup');
  } catch (error) {
    setError('signin-error', errorText(error));
  }
}

async function handleSignOut() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {
    // Even if the request fails, clear the local view.
  }
  state.user = null;
  state.family = null;
  state.channels = [];
  state.savedAt = 0;
  state.pairing = null;
  if (state.pairingTimer) {
    clearInterval(state.pairingTimer);
    state.pairingTimer = null;
  }
  $('family-name').value = '';
  $('rules-input').value = '';
  for (const id of [
    'signin-error',
    'setup-error',
    'rules-error',
    'channel-error',
    'family-error',
    'device-error',
    'pair-error',
  ]) {
    setError(id, '');
  }
  setView('view-signin');
  if (state.clientId) await setupGoogle();
}

async function handleCreateFamily(event) {
  event.preventDefault();
  setError('setup-error', '');
  const name = $('family-name').value.trim();
  if (!name) {
    setError('setup-error', t('errorFamilyName'));
    return;
  }
  const button = event.submitter ?? $('family-create-form').querySelector('button[type=submit]');
  if (button) button.disabled = true;
  try {
    await api('/api/family', { method: 'POST', body: JSON.stringify({ name }) });
    await loadFamily();
  } catch (error) {
    setError('setup-error', errorText(error));
  } finally {
    if (button) button.disabled = false;
  }
}

async function handleSave() {
  for (const id of ['rules-error', 'channel-error', 'family-error']) setError(id, '');
  const button = $('save-button');
  button.disabled = true;
  const rules = $('rules-input').value.split('\n');
  try {
    const result = await api('/api/family', {
      method: 'PUT',
      body: JSON.stringify({ rules, channels: state.channels }),
    });
    state.family = result.family;
    state.channels = result.family.channels.map((channel) => ({ ...channel }));
    $('rules-input').value = result.family.rules.join('\n');
    state.savedAt = Date.now();
    renderSaveStatus();
    renderChannels();
    renderDevices();
  } catch (error) {
    if (
      error.code === 'rule_protected' ||
      error.code === 'rule_too_long' ||
      error.code === 'rule_invalid' ||
      error.code === 'rules_required' ||
      error.code === 'too_many_rules'
    ) {
      setError('rules-error', errorText(error));
    } else if (
      error.code === 'channel_invalid' ||
      error.code === 'channels_required' ||
      error.code === 'too_many_channels'
    ) {
      setError('channel-error', errorText(error));
    } else {
      setError('family-error', errorText(error));
    }
  } finally {
    button.disabled = false;
  }
}

function handleAddChannel(event) {
  event.preventDefault();
  setError('channel-error', '');
  const id = $('channel-id').value.trim();
  const nameInput = $('channel-name').value.trim();
  if (!CHANNEL_ID_PATTERN.test(id)) {
    setError('channel-error', t('errorChannelInvalid'));
    return;
  }
  if (state.channels.some((channel) => channel.id === id)) {
    setError('channel-error', t('errorChannelDuplicate'));
    return;
  }
  state.channels.push({ id, name: nameInput || id });
  renderChannels();
  $('channel-id').value = '';
  $('channel-name').value = '';
  state.savedAt = 0;
  const status = $('save-status');
  status.textContent = t('channelAdded');
  status.hidden = false;
}

async function handleCreatePairing() {
  setError('pair-error', '');
  const button = $('pair-button');
  button.disabled = true;
  button.textContent = t('pairingBusy');
  try {
    const result = await api('/api/family/pairing', { method: 'POST' });
    state.pairing = {
      code: result.code,
      expiresAt: result.expiresAt,
      uri: result.uri,
      qrRendered: false,
    };
    if (state.pairingTimer) clearInterval(state.pairingTimer);
    state.pairingTimer = setInterval(updatePairingCountdown, 1000);
    renderPairing();
  } catch (error) {
    setError('pair-error', error.code === 'family_missing' ? t('errorPairing') : errorText(error));
  } finally {
    button.disabled = false;
    button.textContent = t('createPairing');
  }
}

async function revokeDevice(deviceId, button) {
  if (!window.confirm(t('revokeConfirm'))) return;
  setError('device-error', '');
  button.disabled = true;
  try {
    await api(`/api/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    const data = await api('/api/family');
    if (data.family) {
      state.family = data.family;
      renderDevices();
    }
  } catch (error) {
    setError('device-error', errorText(error));
    button.disabled = false;
  }
}

async function boot() {
  applyLanguage();
  setView('view-loading');
  $('signout').hidden = true;
  try {
    const [client, me] = await Promise.all([api('/api/client'), api('/api/me')]);
    state.clientId = client.clientId;
    if (!state.clientId) {
      setView('view-config');
      return;
    }
    state.user = me.user;
    state.family = me.family;
    if (!state.user) {
      setView('view-signin');
      await setupGoogle();
      return;
    }
    $('signout').hidden = false;
    if (state.family) await loadFamily();
    else setView('view-family-setup');
  } catch (error) {
    $('config-error').textContent = errorText(error);
    $('config-error').hidden = false;
    setView('view-config');
  }
}

function bindEvents() {
  $('lang-toggle').addEventListener('click', () => {
    state.lang = state.lang === 'tr' ? 'en' : 'tr';
    localStorage.setItem(STORAGE_LANG, state.lang);
    applyLanguage();
    for (const id of [
      'signin-error',
      'setup-error',
      'rules-error',
      'channel-error',
      'family-error',
      'device-error',
      'pair-error',
    ]) {
      setError(id, '');
    }
    if (state.user && state.family) {
      renderChannels();
      renderDevices();
      renderPairing();
    }
    if (!state.user && state.googleReady) renderGoogleButton();
  });
  $('signout').addEventListener('click', () => void handleSignOut());
  $('family-create-form').addEventListener('submit', (event) => void handleCreateFamily(event));
  $('channel-form').addEventListener('submit', handleAddChannel);
  $('save-button').addEventListener('click', () => void handleSave());
  $('pair-button').addEventListener('click', () => void handleCreatePairing());
}

bindEvents();
boot();
