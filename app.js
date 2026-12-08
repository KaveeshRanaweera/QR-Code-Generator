/**
 * QR Forge Application Controller
 */
(function () {
  'use strict';

  const HISTORY_KEY = 'qr_forge_history_v1';
  const THEME_KEY = 'qr_forge_theme_v1';

  const PRESET_LOGOS = {
    link:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<rect width="64" height="64" rx="14" fill="#2563eb"/>' +
          '<path d="M27 37l10-10m-14 4l-3 3a7 7 0 0010 10l3-3m4-18l3-3a7 7 0 0110 10l-3 3" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>' +
        '</svg>'
      ),
    wifi:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<rect width="64" height="64" rx="14" fill="#059669"/>' +
          '<path d="M14 26a26 26 0 0136 0M21 34a16 16 0 0122 0M28 42a6 6 0 018 0" stroke="#fff" stroke-width="4.5" stroke-linecap="round" fill="none"/>' +
          '<circle cx="32" cy="49" r="3" fill="#fff"/>' +
        '</svg>'
      ),
    star:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
          '<rect width="64" height="64" rx="14" fill="#7c3aed"/>' +
          '<path d="M32 13l5.5 11.4 12.5 1.8-9 8.8 2.1 12.5L32 41.6 20.9 47.5 23 35l-9-8.8 12.5-1.8z" fill="#fff"/>' +
        '</svg>'
      ),
  };

  const state = {
    activeType: 'url',
    ecLevel: 'M',
    mode: 'AUTO',
    mask: 'AUTO',
    style: {
      moduleStyle: 'square',
      eyeStyle: 'square',
      fgColor: '#0f172a',
      fgColor2: '#2563eb',
      useGradient: false,
      gradientAngle: 135,
      bgColor: '#ffffff',
      transparentBg: false,
      quietZone: 4,
      logoDataUrl: null,
      logoSizePct: 20,
      anatomyMode: false,
    },
    logoImg: null,
    lastResult: null,
    lastPayload: '',
  };

  // --- DOM References ---
  const el = {
    themeToggle: document.getElementById('themeToggle'),
    tabBtns: Array.from(document.querySelectorAll('.tab-btn')),
    typePanels: Array.from(document.querySelectorAll('.type-panel')),
    byteCounter: document.getElementById('byteCounter'),
    payloadPreview: document.getElementById('payloadPreview'),
    errorBanner: document.getElementById('errorBanner'),
    logoEcWarning: document.getElementById('logoEcWarning'),
    contrastWarning: document.getElementById('contrastWarning'),
    contrastRatioVal: document.getElementById('contrastRatioVal'),

    // Inputs
    inputUrl: document.getElementById('inputUrl'),
    inputText: document.getElementById('inputText'),
    wifiSsid: document.getElementById('wifiSsid'),
    wifiAuth: document.getElementById('wifiAuth'),
    wifiPass: document.getElementById('wifiPass'),
    wifiPassWrap: document.getElementById('wifiPassWrap'),
    wifiHidden: document.getElementById('wifiHidden'),
    vcardFirst: document.getElementById('vcardFirst'),
    vcardLast: document.getElementById('vcardLast'),
    vcardPhone: document.getElementById('vcardPhone'),
    vcardEmail: document.getElementById('vcardEmail'),
    vcardOrg: document.getElementById('vcardOrg'),
    vcardUrl: document.getElementById('vcardUrl'),
    emailTo: document.getElementById('emailTo'),
    emailSubject: document.getElementById('emailSubject'),
    emailBody: document.getElementById('emailBody'),
    smsMode: document.getElementById('smsMode'),
    smsPhone: document.getElementById('smsPhone'),
    smsMessage: document.getElementById('smsMessage'),
    smsMessageWrap: document.getElementById('smsMessageWrap'),

    // Encoding
    ecButtons: Array.from(document.querySelectorAll('#ecControl .seg-btn')),
    modeSelect: document.getElementById('modeSelect'),
    maskSelect: document.getElementById('maskSelect'),

    // Appearance
    resetStyleBtn: document.getElementById('resetStyleBtn'),
    moduleChips: Array.from(document.querySelectorAll('#moduleStyleGroup .chip')),
    eyeChips: Array.from(document.querySelectorAll('#eyeStyleGroup .chip')),
    swatchBtns: Array.from(document.querySelectorAll('.swatch-btn')),
    fgColorPicker: document.getElementById('fgColorPicker'),
    fgColorHex: document.getElementById('fgColorHex'),
    bgColorPicker: document.getElementById('bgColorPicker'),
    bgColorHex: document.getElementById('bgColorHex'),
    useGradient: document.getElementById('useGradient'),
    transparentBg: document.getElementById('transparentBg'),
    gradientControls: document.getElementById('gradientControls'),
    fgColor2Picker: document.getElementById('fgColor2Picker'),
    fgColor2Hex: document.getElementById('fgColor2Hex'),
    gradientAngle: document.getElementById('gradientAngle'),
    gradientAngleVal: document.getElementById('gradientAngleVal'),
    quietZoneRange: document.getElementById('quietZoneRange'),
    quietZoneVal: document.getElementById('quietZoneVal'),
    logoSizeRange: document.getElementById('logoSizeRange'),
    logoSizeVal: document.getElementById('logoSizeVal'),
    logoUpload: document.getElementById('logoUpload'),
    presetLogoBtns: Array.from(document.querySelectorAll('[data-preset-logo]')),
    clearLogoBtn: document.getElementById('clearLogoBtn'),

    // Preview & Export
    anatomyToggle: document.getElementById('anatomyToggle'),
    anatomyLegend: document.getElementById('anatomyLegend'),
    qrCanvas: document.getElementById('qrCanvas'),
    exportSizeSelect: document.getElementById('exportSizeSelect'),
    downloadPngBtn: document.getElementById('downloadPngBtn'),
    downloadSvgBtn: document.getElementById('downloadSvgBtn'),
    copyPngBtn: document.getElementById('copyPngBtn'),
    copySvgBtn: document.getElementById('copySvgBtn'),
    toastMsg: document.getElementById('toastMsg'),

    // Inspector
    specVersionBadge: document.getElementById('specVersionBadge'),
    statMode: document.getElementById('statMode'),
    statEc: document.getElementById('statEc'),
    statCodewords: document.getElementById('statCodewords'),
    statBlocks: document.getElementById('statBlocks'),
    statBestMask: document.getElementById('statBestMask'),
    maskBars: document.getElementById('maskBars'),

    // History
    historyList: document.getElementById('historyList'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  };

  // --- Theme ---
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') {
      document.documentElement.setAttribute('data-theme', saved);
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  }

  el.themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem(THEME_KEY, next);
  });

  // --- Payload Construction ---
  function escapeWifi(val) {
    return val.replace(/([\\;,:"])/g, '\\$1');
  }

  function buildPayload() {
    switch (state.activeType) {
      case 'url':
        return el.inputUrl.value.trim();

      case 'text':
        return el.inputText.value;

      case 'wifi': {
        const ssid = el.wifiSsid.value.trim();
        if (!ssid) return '';
        const auth = el.wifiAuth.value;
        const pass = el.wifiPass.value;
        const hidden = el.wifiHidden.checked;
        let out = `WIFI:T:${auth};S:${escapeWifi(ssid)};`;
        if (auth !== 'nopass' && pass) out += `P:${escapeWifi(pass)};`;
        if (hidden) out += 'H:true;';
        return out + ';';
      }

      case 'vcard': {
        const first = el.vcardFirst.value.trim();
        const last = el.vcardLast.value.trim();
        const phone = el.vcardPhone.value.trim();
        const email = el.vcardEmail.value.trim();
        const org = el.vcardOrg.value.trim();
        const url = el.vcardUrl.value.trim();
        if (!first && !last && !phone && !email && !org && !url) return '';
        const fullName = [first, last].filter(Boolean).join(' ') || org || email || phone;
        const lines = [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `N:${last};${first};;;`,
          `FN:${fullName}`,
        ];
        if (org) lines.push(`ORG:${org}`);
        if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
        if (email) lines.push(`EMAIL:${email}`);
        if (url) lines.push(`URL:${url}`);
        lines.push('END:VCARD');
        return lines.join('\n');
      }

      case 'email': {
        const to = el.emailTo.value.trim();
        const subject = el.emailSubject.value.trim();
        const body = el.emailBody.value.trim();
        if (!to && !subject && !body) return '';
        const params = [];
        if (subject) params.push('subject=' + encodeURIComponent(subject));
        if (body) params.push('body=' + encodeURIComponent(body));
        return `mailto:${to}${params.length ? '?' + params.join('&') : ''}`;
      }

      case 'sms': {
        const phone = el.smsPhone.value.trim();
        const msg = el.smsMessage.value.trim();
        if (!phone) return '';
        if (el.smsMode.value === 'tel') return `tel:${phone}`;
        return `SMSTO:${phone}:${msg}`;
      }

      default:
        return '';
    }
  }

  // --- Contrast Helper (WCAG 2.1 Relative Luminance) ---
  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return null;
    const n = parseInt(clean, 16);
    if (Number.isNaN(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function relativeLuminance(rgb) {
    const [r, g, b] = rgb.map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(hexA, hexB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    if (!a || !b) return 21;
    const l1 = relativeLuminance(a);
    const l2 = relativeLuminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  // --- Render & Update ---
  let historyTimer = null;

  function setExportEnabled(enabled) {
    el.downloadPngBtn.disabled = !enabled;
    el.downloadSvgBtn.disabled = !enabled;
    el.copyPngBtn.disabled = !enabled;
    el.copySvgBtn.disabled = !enabled;
  }

  function updateWarnings() {
    const hasLogo = Boolean(state.style.logoDataUrl);
    const lowEc = state.ecLevel === 'L' || state.ecLevel === 'M';
    el.logoEcWarning.classList.toggle('hidden', !(hasLogo && lowEc));

    if (state.style.transparentBg || state.style.anatomyMode) {
      el.contrastWarning.classList.add('hidden');
    } else {
      const ratio1 = contrastRatio(state.style.fgColor, state.style.bgColor);
      const ratio2 = state.style.useGradient
        ? contrastRatio(state.style.fgColor2, state.style.bgColor)
        : ratio1;
      const minRatio = Math.min(ratio1, ratio2);
      if (minRatio < 4.5) {
        el.contrastRatioVal.textContent = minRatio.toFixed(2);
        el.contrastWarning.classList.remove('hidden');
      } else {
        el.contrastWarning.classList.add('hidden');
      }
    }
  }

  function renderInspector(qr) {
    el.specVersionBadge.textContent = `V${qr.version} · ${qr.size}×${qr.size}`;
    el.statMode.textContent = qr.modeLabel;
    el.statEc.textContent = `${qr.ecLevel} (${qr.ecName.match(/\(([^)]+)\)/)[1]})`;
    el.statCodewords.textContent = `${qr.dataCodewords} / ${qr.ecCodewords} cw`;

    const b = qr.blocks;
    if (b.g2Blocks > 0) {
      el.statBlocks.textContent = `${b.g1Blocks}×${b.g1DataCw} + ${b.g2Blocks}×${b.g2DataCw}`;
    } else {
      el.statBlocks.textContent = `${b.g1Blocks}×${b.g1DataCw} cw`;
    }

    el.statBestMask.textContent = `Mask #${qr.maskPattern} (penalty ${qr.maskPenalty})`;

    const maxPen = Math.max(...qr.maskPenalties, 1);
    el.maskBars.innerHTML = '';
    qr.maskPenalties.forEach((pen, idx) => {
      const col = document.createElement('div');
      col.className = 'mask-col' + (idx === qr.maskPattern ? ' best' : '');
      col.title = `Mask ${idx}: penalty ${pen} (click to force)`;

      const bar = document.createElement('div');
      bar.className = 'mask-bar';
      bar.style.height = `${Math.max(10, Math.round((pen / maxPen) * 100))}%`;

      const lbl = document.createElement('span');
      lbl.textContent = `#${idx}`;

      col.appendChild(bar);
      col.appendChild(lbl);
      col.addEventListener('click', () => {
        const target = String(idx);
        el.maskSelect.value = el.maskSelect.value === target ? 'AUTO' : target;
        state.mask = el.maskSelect.value;
        generateAndRender();
      });
      el.maskBars.appendChild(col);
    });
  }

  function generateAndRender(skipHistory) {
    const payload = buildPayload();
    state.lastPayload = payload;
    el.payloadPreview.textContent = payload || '(empty)';

    const byteLen = new TextEncoder().encode(payload).length;
    el.byteCounter.textContent = `${payload.length} chars · ${byteLen} bytes`;

    updateWarnings();

    if (!payload) {
      el.errorBanner.textContent = 'Enter content above to generate a QR code.';
      el.errorBanner.classList.remove('hidden');
      const ctx = el.qrCanvas.getContext('2d');
      ctx.clearRect(0, 0, el.qrCanvas.width, el.qrCanvas.height);
      state.lastResult = null;
      setExportEnabled(false);
      return;
    }

    try {
      const forcedMask = state.mask === 'AUTO' ? null : parseInt(state.mask, 10);
      const qr = window.QREngine.encode(payload, {
        ecLevel: state.ecLevel,
        mode: state.mode,
        mask: forcedMask,
      });

      state.lastResult = qr;
      el.errorBanner.classList.add('hidden');
      setExportEnabled(true);

      window.QRRenderer.renderToCanvas(
        el.qrCanvas,
        qr,
        state.style,
        680,
        state.logoImg
      );
      renderInspector(qr);

      if (!skipHistory) {
        clearTimeout(historyTimer);
        historyTimer = setTimeout(() => saveHistory(state.activeType, payload), 1200);
      }
    } catch (err) {
      el.errorBanner.textContent = err.message || 'Unable to encode payload.';
      el.errorBanner.classList.remove('hidden');
      state.lastResult = null;
      setExportEnabled(false);
    }
  }

  // --- History ---
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory(type, payload) {
    if (!payload || payload.length > 500) return;
    let items = loadHistory().filter((item) => item.payload !== payload);
    items.unshift({ type, payload, ts: Date.now() });
    items = items.slice(0, 8);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
    } catch (_) {
      // Ignore storage quota errors
    }
    renderHistory();
  }

  function renderHistory() {
    const items = loadHistory();
    el.historyList.innerHTML = '';
    if (items.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'empty-muted';
      empty.textContent = 'Generated codes will appear here.';
      el.historyList.appendChild(empty);
      return;
    }
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item';
      btn.title = item.payload;
      const preview = item.payload.replace(/\s+/g, ' ');
      btn.textContent = preview.length > 38 ? preview.slice(0, 38) + '…' : preview;
      btn.addEventListener('click', () => {
        switchTab('text');
        el.inputText.value = item.payload;
        generateAndRender(true);
      });
      el.historyList.appendChild(btn);
    }
  }

  el.clearHistoryBtn.addEventListener('click', () => {
    localStorage.removeItem(HISTORY_KEY);
    renderHistory();
  });

  // --- Tabs & Input Wiring ---
  function switchTab(type) {
    state.activeType = type;
    el.tabBtns.forEach((btn) => {
      const active = btn.dataset.type === type;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    el.typePanels.forEach((panel) => {
      panel.classList.toggle('active', panel.dataset.panel === type);
    });
  }

  el.tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.type);
      generateAndRender();
    });
  });

  [
    el.inputUrl,
    el.inputText,
    el.wifiSsid,
    el.wifiPass,
    el.vcardFirst,
    el.vcardLast,
    el.vcardPhone,
    el.vcardEmail,
    el.vcardOrg,
    el.vcardUrl,
    el.emailTo,
    el.emailSubject,
    el.emailBody,
    el.smsPhone,
    el.smsMessage,
  ].forEach((input) => input.addEventListener('input', () => generateAndRender()));

  el.wifiHidden.addEventListener('change', () => generateAndRender());
  el.wifiAuth.addEventListener('change', () => {
    el.wifiPassWrap.classList.toggle('hidden', el.wifiAuth.value === 'nopass');
    generateAndRender();
  });

  el.smsMode.addEventListener('change', () => {
    el.smsMessageWrap.classList.toggle('hidden', el.smsMode.value === 'tel');
    generateAndRender();
  });

  // --- EC, Mode, Mask ---
  el.ecButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ecLevel = btn.dataset.ec;
      el.ecButtons.forEach((b) => b.classList.toggle('active', b === btn));
      generateAndRender();
    });
  });

  el.modeSelect.addEventListener('change', () => {
    state.mode = el.modeSelect.value;
    generateAndRender();
  });

  el.maskSelect.addEventListener('change', () => {
    state.mask = el.maskSelect.value;
    generateAndRender();
  });

  // --- Appearance Controls ---
  el.moduleChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.style.moduleStyle = chip.dataset.module;
      el.moduleChips.forEach((c) => c.classList.toggle('active', c === chip));
      generateAndRender(true);
    });
  });

  el.eyeChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.style.eyeStyle = chip.dataset.eye;
      el.eyeChips.forEach((c) => c.classList.toggle('active', c === chip));
      generateAndRender(true);
    });
  });

  function syncColorPair(picker, hexInput, styleKey) {
    picker.addEventListener('input', () => {
      const val = picker.value.toLowerCase();
      hexInput.value = val;
      state.style[styleKey] = val;
      generateAndRender(true);
    });
    hexInput.addEventListener('input', () => {
      const val = hexInput.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        picker.value = val.toLowerCase();
        state.style[styleKey] = val.toLowerCase();
        generateAndRender(true);
      }
    });
  }

  syncColorPair(el.fgColorPicker, el.fgColorHex, 'fgColor');
  syncColorPair(el.bgColorPicker, el.bgColorHex, 'bgColor');
  syncColorPair(el.fgColor2Picker, el.fgColor2Hex, 'fgColor2');

  el.swatchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const { fg, fg2, bg, grad } = btn.dataset;
      state.style.fgColor = fg;
      state.style.fgColor2 = fg2;
      state.style.bgColor = bg;
      state.style.useGradient = grad === '1';
      state.style.transparentBg = false;

      el.fgColorPicker.value = fg;
      el.fgColorHex.value = fg;
      el.fgColor2Picker.value = fg2;
      el.fgColor2Hex.value = fg2;
      el.bgColorPicker.value = bg;
      el.bgColorHex.value = bg;
      el.useGradient.checked = state.style.useGradient;
      el.transparentBg.checked = false;
      el.gradientControls.classList.toggle('hidden', !state.style.useGradient);
      generateAndRender(true);
    });
  });

  el.useGradient.addEventListener('change', () => {
    state.style.useGradient = el.useGradient.checked;
    el.gradientControls.classList.toggle('hidden', !state.style.useGradient);
    generateAndRender(true);
  });

  el.transparentBg.addEventListener('change', () => {
    state.style.transparentBg = el.transparentBg.checked;
    generateAndRender(true);
  });

  el.gradientAngle.addEventListener('input', () => {
    const val = parseInt(el.gradientAngle.value, 10);
    state.style.gradientAngle = val;
    el.gradientAngleVal.textContent = `${val}°`;
    generateAndRender(true);
  });

  el.quietZoneRange.addEventListener('input', () => {
    const val = parseInt(el.quietZoneRange.value, 10);
    state.style.quietZone = val;
    el.quietZoneVal.textContent = String(val);
    generateAndRender(true);
  });

  el.logoSizeRange.addEventListener('input', () => {
    const val = parseInt(el.logoSizeRange.value, 10);
    state.style.logoSizePct = val;
    el.logoSizeVal.textContent = `${val}%`;
    generateAndRender(true);
  });

  function setLogoDataUrl(dataUrl) {
    if (!dataUrl) {
      state.style.logoDataUrl = null;
      state.logoImg = null;
      el.logoSizeRange.disabled = true;
      el.clearLogoBtn.classList.add('hidden');
      generateAndRender(true);
      return;
    }
    const img = new Image();
    img.onload = () => {
      state.style.logoDataUrl = dataUrl;
      state.logoImg = img;
      el.logoSizeRange.disabled = false;
      el.clearLogoBtn.classList.remove('hidden');
      generateAndRender(true);
    };
    img.src = dataUrl;
  }

  el.logoUpload.addEventListener('change', () => {
    const file = el.logoUpload.files && el.logoUpload.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogoDataUrl(reader.result);
    reader.readAsDataURL(file);
  });

  el.presetLogoBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setLogoDataUrl(PRESET_LOGOS[btn.dataset.presetLogo]);
    });
  });

  el.clearLogoBtn.addEventListener('click', () => {
    el.logoUpload.value = '';
    setLogoDataUrl(null);
  });

  el.resetStyleBtn.addEventListener('click', () => {
    state.style = {
      moduleStyle: 'square',
      eyeStyle: 'square',
      fgColor: '#0f172a',
      fgColor2: '#2563eb',
      useGradient: false,
      gradientAngle: 135,
      bgColor: '#ffffff',
      transparentBg: false,
      quietZone: 4,
      logoDataUrl: null,
      logoSizePct: 20,
      anatomyMode: false,
    };
    state.logoImg = null;
    el.moduleChips.forEach((c) => c.classList.toggle('active', c.dataset.module === 'square'));
    el.eyeChips.forEach((c) => c.classList.toggle('active', c.dataset.eye === 'square'));
    el.fgColorPicker.value = '#0f172a';
    el.fgColorHex.value = '#0f172a';
    el.fgColor2Picker.value = '#2563eb';
    el.fgColor2Hex.value = '#2563eb';
    el.bgColorPicker.value = '#ffffff';
    el.bgColorHex.value = '#ffffff';
    el.useGradient.checked = false;
    el.transparentBg.checked = false;
    el.gradientControls.classList.add('hidden');
    el.gradientAngle.value = '135';
    el.gradientAngleVal.textContent = '135°';
    el.quietZoneRange.value = '4';
    el.quietZoneVal.textContent = '4';
    el.logoSizeRange.value = '20';
    el.logoSizeVal.textContent = '20%';
    el.logoSizeRange.disabled = true;
    el.clearLogoBtn.classList.add('hidden');
    el.logoUpload.value = '';
    el.anatomyToggle.checked = false;
    el.anatomyLegend.classList.add('hidden');
    generateAndRender(true);
  });

  el.anatomyToggle.addEventListener('change', () => {
    state.style.anatomyMode = el.anatomyToggle.checked;
    el.anatomyLegend.classList.toggle('hidden', !state.style.anatomyMode);
    generateAndRender(true);
  });

  // --- Export & Clipboard ---
  let toastTimer = null;
  function showToast(msg) {
    el.toastMsg.textContent = msg;
    el.toastMsg.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toastMsg.classList.add('hidden'), 2400);
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function renderExportCanvas() {
    const px = parseInt(el.exportSizeSelect.value, 10) || 1024;
    const offscreen = document.createElement('canvas');
    window.QRRenderer.renderToCanvas(
      offscreen,
      state.lastResult,
      state.style,
      px,
      state.logoImg
    );
    return offscreen;
  }

  el.downloadPngBtn.addEventListener('click', () => {
    if (!state.lastResult) return;
    const offscreen = renderExportCanvas();
    triggerDownload(offscreen.toDataURL('image/png'), `qr-v${state.lastResult.version}.png`);
    saveHistory(state.activeType, state.lastPayload);
    showToast(`Downloaded ${offscreen.width}×${offscreen.height} PNG`);
  });

  el.downloadSvgBtn.addEventListener('click', () => {
    if (!state.lastResult) return;
    const svg = window.QRRenderer.buildSVGString(state.lastResult, state.style);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `qr-v${state.lastResult.version}.svg`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    saveHistory(state.activeType, state.lastPayload);
    showToast('Downloaded vector SVG');
  });

  el.copyPngBtn.addEventListener('click', () => {
    if (!state.lastResult) return;
    const offscreen = renderExportCanvas();
    offscreen.toBlob(async (blob) => {
      try {
        if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
          throw new Error('Clipboard image API unavailable in this context');
        }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Copied PNG image to clipboard');
      } catch (_) {
        showToast('Clipboard blocked here — use Download PNG instead');
      }
    }, 'image/png');
  });

  el.copySvgBtn.addEventListener('click', async () => {
    if (!state.lastResult) return;
    const svg = window.QRRenderer.buildSVGString(state.lastResult, state.style);
    try {
      await navigator.clipboard.writeText(svg);
      showToast('Copied SVG markup to clipboard');
    } catch (_) {
      showToast('Clipboard blocked here — use Download SVG instead');
    }
  });

  // --- Init ---
  initTheme();
  renderHistory();
  generateAndRender(true);
})();
