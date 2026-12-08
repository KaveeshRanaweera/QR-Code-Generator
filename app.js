/**
 * QR Studio Application Controller
 */
(function () {
  'use strict';

  const THEME_KEY = 'qr_studio_theme_v1';
  const MAX_LOGO_BYTES = 4 * 1024 * 1024;
  const ALLOWED_LOGO_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml',
  ]);
  const DANGEROUS_SCHEME_RE = /^\s*(javascript|vbscript|data):/i;

  const state = {
    activeType: 'url',
    ecLevel: 'M',
    mode: 'AUTO',
    mask: 'AUTO',
    style: {
      moduleStyle: 'square',
      eyeStyle: 'square',
      fgColor: '#161615',
      fgColor2: '#c2410c',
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
    logoName: '',
    lastResult: null,
    lastPayload: '',
    sessionHistory: [],
  };

  const el = {
    themeToggle: document.getElementById('themeToggle'),
    tabBtns: Array.from(document.querySelectorAll('.tab-btn')),
    typePanels: Array.from(document.querySelectorAll('.type-panel')),
    byteCounter: document.getElementById('byteCounter'),
    payloadPreview: document.getElementById('payloadPreview'),
    schemeWarning: document.getElementById('schemeWarning'),
    errorBanner: document.getElementById('errorBanner'),
    modeFallbackNotice: document.getElementById('modeFallbackNotice'),
    modeFallbackTarget: document.getElementById('modeFallbackTarget'),
    logoEcWarning: document.getElementById('logoEcWarning'),
    contrastWarning: document.getElementById('contrastWarning'),
    contrastRatioVal: document.getElementById('contrastRatioVal'),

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

    ecButtons: Array.from(document.querySelectorAll('#ecControl .ec-btn')),
    modeSelect: document.getElementById('modeSelect'),
    maskSelect: document.getElementById('maskSelect'),

    resetStyleBtn: document.getElementById('resetStyleBtn'),
    moduleChips: Array.from(document.querySelectorAll('#moduleStyleGroup .chip')),
    eyeChips: Array.from(document.querySelectorAll('#eyeStyleGroup .chip')),
    swatchBtns: Array.from(document.querySelectorAll('.swatch')),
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
    logoDropzone: document.getElementById('logoDropzone'),
    logoUpload: document.getElementById('logoUpload'),
    logoStatusText: document.getElementById('logoStatusText'),
    clearLogoBtn: document.getElementById('clearLogoBtn'),
    logoError: document.getElementById('logoError'),

    canvasStage: document.getElementById('canvasStage'),
    anatomyToggle: document.getElementById('anatomyToggle'),
    anatomyLegend: document.getElementById('anatomyLegend'),
    qrCanvas: document.getElementById('qrCanvas'),
    expandScanBtn: document.getElementById('expandScanBtn'),
    scanDialog: document.getElementById('scanDialog'),
    scanCanvas: document.getElementById('scanCanvas'),
    scanDialogMeta: document.getElementById('scanDialogMeta'),
    closeScanBtn: document.getElementById('closeScanBtn'),
    exportSizeSelect: document.getElementById('exportSizeSelect'),
    downloadPngBtn: document.getElementById('downloadPngBtn'),
    downloadSvgBtn: document.getElementById('downloadSvgBtn'),
    copyPngBtn: document.getElementById('copyPngBtn'),
    copySvgBtn: document.getElementById('copySvgBtn'),
    toastMsg: document.getElementById('toastMsg'),

    specVersionBadge: document.getElementById('specVersionBadge'),
    statMode: document.getElementById('statMode'),
    statEc: document.getElementById('statEc'),
    statCodewords: document.getElementById('statCodewords'),
    statBlocks: document.getElementById('statBlocks'),
    statBestMask: document.getElementById('statBestMask'),
    maskBars: document.getElementById('maskBars'),

    historyList: document.getElementById('historyList'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  };

  // --- Theme ---
  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch (_) {
      // Ignore storage access restrictions
    }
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
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {
      // Ignore storage access restrictions
    }
  });

  // --- Payload Sanitization & Builders ---
  function stripControlChars(str) {
    return str.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').trim();
  }

  function escapeWifi(val) {
    return val.replace(/[\r\n\u0000-\u001f\u007f]/g, '').replace(/([\\;,:"])/g, '\\$1');
  }

  function escapeVcard(val) {
    return stripControlChars(val).replace(/([\\;,])/g, '\\$1');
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
        const first = escapeVcard(el.vcardFirst.value);
        const last = escapeVcard(el.vcardLast.value);
        const phone = stripControlChars(el.vcardPhone.value);
        const email = stripControlChars(el.vcardEmail.value);
        const org = escapeVcard(el.vcardOrg.value);
        const url = stripControlChars(el.vcardUrl.value);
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
        const to = stripControlChars(el.emailTo.value);
        const subject = stripControlChars(el.emailSubject.value);
        const body = el.emailBody.value.trim();
        if (!to && !subject && !body) return '';
        const params = [];
        if (subject) params.push('subject=' + encodeURIComponent(subject));
        if (body) params.push('body=' + encodeURIComponent(body));
        return `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}${params.length ? '?' + params.join('&') : ''}`;
      }

      case 'sms': {
        const phone = stripControlChars(el.smsPhone.value);
        const msg = stripControlChars(el.smsMessage.value);
        if (!phone) return '';
        if (el.smsMode.value === 'tel') return `tel:${phone}`;
        return `SMSTO:${phone}:${msg}`;
      }

      default:
        return '';
    }
  }

  // --- Contrast Helper (WCAG 2.1) ---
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

  // --- Render & State Sync ---
  function setExportEnabled(enabled) {
    el.downloadPngBtn.disabled = !enabled;
    el.downloadSvgBtn.disabled = !enabled;
    el.copyPngBtn.disabled = !enabled;
    el.copySvgBtn.disabled = !enabled;
    el.expandScanBtn.disabled = !enabled;
  }

  function updateWarnings(payload) {
    const hasLogo = Boolean(state.style.logoDataUrl);
    const lowEc = state.ecLevel === 'L' || state.ecLevel === 'M';
    el.logoEcWarning.classList.toggle('hidden', !(hasLogo && lowEc));

    if (state.activeType === 'url' && DANGEROUS_SCHEME_RE.test(payload)) {
      el.schemeWarning.textContent =
        'Warning: This URL uses an executable or inline scheme (javascript:, vbscript:, or data:). Most scanners block or warn on these.';
      el.schemeWarning.classList.remove('hidden');
    } else if (state.activeType === 'wifi' && el.wifiAuth.value === 'nopass' && payload) {
      el.schemeWarning.textContent =
        'Note: Open Wi-Fi QR codes grant access without a password.';
      el.schemeWarning.classList.remove('hidden');
    } else {
      el.schemeWarning.classList.add('hidden');
    }

    if (state.style.transparentBg || state.style.anatomyMode) {
      el.contrastWarning.classList.add('hidden');
    } else {
      const r1 = contrastRatio(state.style.fgColor, state.style.bgColor);
      const r2 = state.style.useGradient
        ? contrastRatio(state.style.fgColor2, state.style.bgColor)
        : r1;
      const minRatio = Math.min(r1, r2);
      if (minRatio < 4.5) {
        el.contrastRatioVal.textContent = minRatio.toFixed(2);
        el.contrastWarning.classList.remove('hidden');
      } else {
        el.contrastWarning.classList.add('hidden');
      }
    }

    el.canvasStage.classList.toggle(
      'is-transparent',
      state.style.transparentBg && !state.style.anatomyMode
    );
  }

  function renderInspector(qr) {
    el.specVersionBadge.textContent = `V${qr.version} · ${qr.size}×${qr.size}`;
    el.statMode.textContent = qr.modeLabel;
    el.statEc.textContent = `${qr.ecLevel} (${qr.ecName.match(/\(([^)]+)\)/)[1]})`;
    el.statCodewords.textContent = `${qr.dataCodewords} / ${qr.ecCodewords} cw`;

    const b = qr.blocks;
    el.statBlocks.textContent =
      b.g2Blocks > 0
        ? `${b.g1Blocks}×${b.g1DataCw} + ${b.g2Blocks}×${b.g2DataCw}`
        : `${b.g1Blocks}×${b.g1DataCw} cw`;

    el.statBestMask.textContent = `Mask ${qr.maskPattern} (${qr.maskPenalty} pts)`;

    const maxPen = Math.max(...qr.maskPenalties, 1);
    el.maskBars.innerHTML = '';
    qr.maskPenalties.forEach((pen, idx) => {
      const col = document.createElement('div');
      col.className = 'mask-col' + (idx === qr.maskPattern ? ' best' : '');
      col.title = `Mask ${idx}: penalty ${pen} (click to toggle override)`;

      const bar = document.createElement('div');
      const pctStep = Math.max(10, Math.min(100, Math.ceil((pen / maxPen) * 10) * 10));
      bar.className = `mask-bar h-${pctStep}`;

      const lbl = document.createElement('span');
      lbl.textContent = String(idx);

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

  function generateAndRender() {
    const payload = buildPayload();
    state.lastPayload = payload;
    el.payloadPreview.textContent = payload || '(empty)';

    const byteLen = new TextEncoder().encode(payload).length;
    el.byteCounter.textContent = `${payload.length} chars · ${byteLen} B`;

    updateWarnings(payload);

    if (!payload) {
      el.errorBanner.textContent = 'Enter content above to generate a QR code.';
      el.errorBanner.classList.remove('hidden');
      el.modeFallbackNotice.classList.add('hidden');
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
      if (qr.modeFallback) {
        el.modeFallbackTarget.textContent = qr.modeLabel;
        el.modeFallbackNotice.classList.remove('hidden');
      } else {
        el.modeFallbackNotice.classList.add('hidden');
      }
      setExportEnabled(true);

      window.QRRenderer.renderToCanvas(
        el.qrCanvas,
        qr,
        state.style,
        680,
        state.logoImg
      );
      renderInspector(qr);
    } catch (err) {
      el.errorBanner.textContent = err.message || 'Unable to encode payload.';
      el.errorBanner.classList.remove('hidden');
      el.modeFallbackNotice.classList.add('hidden');
      state.lastResult = null;
      setExportEnabled(false);
    }
  }

  // --- Session-Only History (never touches localStorage) ---
  function recordSessionHistory(type, payload) {
    if (!payload || payload.length > 500 || type === 'wifi' || payload.startsWith('WIFI:')) {
      return;
    }
    state.sessionHistory = state.sessionHistory.filter((item) => item.payload !== payload);
    state.sessionHistory.unshift({ type, payload });
    state.sessionHistory = state.sessionHistory.slice(0, 8);
    renderHistory();
  }

  function renderHistory() {
    el.historyList.innerHTML = '';
    if (state.sessionHistory.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'empty-note';
      empty.textContent =
        'Exports during this session appear here. Sensitive Wi-Fi passphrases are excluded.';
      el.historyList.appendChild(empty);
      return;
    }
    for (const item of state.sessionHistory) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item';
      btn.title = item.payload;
      const clean = item.payload.replace(/\s+/g, ' ');
      btn.textContent = clean.length > 40 ? clean.slice(0, 40) + '…' : clean;
      btn.addEventListener('click', () => {
        switchTab('text');
        el.inputText.value = item.payload;
        generateAndRender();
      });
      el.historyList.appendChild(btn);
    }
  }

  el.clearHistoryBtn.addEventListener('click', () => {
    state.sessionHistory = [];
    renderHistory();
  });

  // --- Tabs & Inputs ---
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
  ].forEach((input) => input.addEventListener('input', generateAndRender));

  el.wifiHidden.addEventListener('change', generateAndRender);
  el.wifiAuth.addEventListener('change', () => {
    el.wifiPassWrap.classList.toggle('hidden', el.wifiAuth.value === 'nopass');
    generateAndRender();
  });

  el.smsMode.addEventListener('change', () => {
    el.smsMessageWrap.classList.toggle('hidden', el.smsMode.value === 'tel');
    generateAndRender();
  });

  // --- Encoding Controls ---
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

  // --- Style Controls ---
  el.moduleChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.style.moduleStyle = chip.dataset.module;
      el.moduleChips.forEach((c) => c.classList.toggle('active', c === chip));
      generateAndRender();
    });
  });

  el.eyeChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      state.style.eyeStyle = chip.dataset.eye;
      el.eyeChips.forEach((c) => c.classList.toggle('active', c === chip));
      generateAndRender();
    });
  });

  function syncColorPair(picker, hexInput, styleKey) {
    picker.addEventListener('input', () => {
      const val = picker.value.toLowerCase();
      hexInput.value = val;
      state.style[styleKey] = val;
      generateAndRender();
    });
    hexInput.addEventListener('input', () => {
      const val = hexInput.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        picker.value = val.toLowerCase();
        state.style[styleKey] = val.toLowerCase();
        generateAndRender();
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
      generateAndRender();
    });
  });

  el.useGradient.addEventListener('change', () => {
    state.style.useGradient = el.useGradient.checked;
    el.gradientControls.classList.toggle('hidden', !state.style.useGradient);
    generateAndRender();
  });

  el.transparentBg.addEventListener('change', () => {
    state.style.transparentBg = el.transparentBg.checked;
    generateAndRender();
  });

  el.gradientAngle.addEventListener('input', () => {
    const val = parseInt(el.gradientAngle.value, 10);
    state.style.gradientAngle = val;
    el.gradientAngleVal.textContent = `${val}°`;
    generateAndRender();
  });

  el.quietZoneRange.addEventListener('input', () => {
    const val = parseInt(el.quietZoneRange.value, 10);
    state.style.quietZone = val;
    el.quietZoneVal.textContent = String(val);
    generateAndRender();
  });

  el.logoSizeRange.addEventListener('input', () => {
    const val = parseInt(el.logoSizeRange.value, 10);
    state.style.logoSizePct = val;
    el.logoSizeVal.textContent = `${val}%`;
    generateAndRender();
  });

  // --- Secure Logo Upload & Sanitization ---
  function clearLogo() {
    state.style.logoDataUrl = null;
    state.logoImg = null;
    state.logoName = '';
    el.logoUpload.value = '';
    el.logoSizeRange.disabled = true;
    el.clearLogoBtn.classList.add('hidden');
    el.logoError.classList.add('hidden');
    el.logoStatusText.textContent =
      'Drop an image or click to add a center logo (PNG, JPG, WebP, SVG · max 4 MB)';
    generateAndRender();
  }

  function handleLogoFile(file) {
    el.logoError.classList.add('hidden');
    if (!file) return;

    if (!ALLOWED_LOGO_TYPES.has(file.type)) {
      el.logoError.textContent = 'Unsupported file type. Use PNG, JPEG, WebP, or SVG.';
      el.logoError.classList.remove('hidden');
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      el.logoError.textContent = 'Image exceeds the 4 MB limit.';
      el.logoError.classList.remove('hidden');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const rawImg = new Image();
    rawImg.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        // Normalize & sanitize any uploaded image (including SVG) into a bounded raster PNG
        const cleanPngUrl = window.QRRenderer.sanitizeLogoToPngDataUrl(rawImg, 384);
        const safeImg = new Image();
        safeImg.onload = () => {
          state.style.logoDataUrl = cleanPngUrl;
          state.logoImg = safeImg;
          state.logoName = file.name;
          el.logoSizeRange.disabled = false;
          el.clearLogoBtn.classList.remove('hidden');
          el.logoStatusText.textContent = `Logo: ${file.name}`;
          generateAndRender();
        };
        safeImg.src = cleanPngUrl;
      } catch (err) {
        el.logoError.textContent = err.message || 'Could not process image.';
        el.logoError.classList.remove('hidden');
      }
    };
    rawImg.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      el.logoError.textContent = 'Failed to decode image file.';
      el.logoError.classList.remove('hidden');
    };
    rawImg.src = objectUrl;
  }

  el.logoUpload.addEventListener('change', () => {
    const file = el.logoUpload.files && el.logoUpload.files[0];
    handleLogoFile(file);
  });

  el.logoDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.logoDropzone.classList.add('drag-over');
  });

  el.logoDropzone.addEventListener('dragleave', () => {
    el.logoDropzone.classList.remove('drag-over');
  });

  el.logoDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.logoDropzone.classList.remove('drag-over');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    handleLogoFile(file);
  });

  el.clearLogoBtn.addEventListener('click', clearLogo);

  el.resetStyleBtn.addEventListener('click', () => {
    state.style = {
      moduleStyle: 'square',
      eyeStyle: 'square',
      fgColor: '#161615',
      fgColor2: '#c2410c',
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
    state.logoName = '';
    el.moduleChips.forEach((c) => c.classList.toggle('active', c.dataset.module === 'square'));
    el.eyeChips.forEach((c) => c.classList.toggle('active', c.dataset.eye === 'square'));
    el.fgColorPicker.value = '#161615';
    el.fgColorHex.value = '#161615';
    el.fgColor2Picker.value = '#c2410c';
    el.fgColor2Hex.value = '#c2410c';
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
    el.anatomyToggle.checked = false;
    el.anatomyLegend.classList.add('hidden');
    clearLogo();
  });

  el.anatomyToggle.addEventListener('change', () => {
    state.style.anatomyMode = el.anatomyToggle.checked;
    el.anatomyLegend.classList.toggle('hidden', !state.style.anatomyMode);
    generateAndRender();
  });

  // --- Export & Clipboard ---
  let toastTimer = null;
  function showToast(msg) {
    el.toastMsg.textContent = msg;
    el.toastMsg.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toastMsg.classList.add('hidden'), 2400);
  }

  function buildDownloadFilename(ext) {
    const qr = state.lastResult;
    let slug = state.activeType;
    if (state.activeType === 'url') {
      try {
        const u = new URL(state.lastPayload);
        slug = u.hostname.replace(/^www\./, '') || 'url';
      } catch (_) {
        slug = 'url';
      }
    } else if (state.activeType === 'text') {
      slug = state.lastPayload.slice(0, 20) || 'text';
    }
    const safeSlug = slug
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'code';
    return `qr-${safeSlug}-v${qr.version}.${ext}`;
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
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

  function downloadPng() {
    if (!state.lastResult) return;
    const offscreen = renderExportCanvas();
    offscreen.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      triggerDownload(url, buildDownloadFilename('png'));
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      recordSessionHistory(state.activeType, state.lastPayload);
      showToast(`Saved ${offscreen.width}×${offscreen.height} PNG`);
    }, 'image/png');
  }

  el.downloadPngBtn.addEventListener('click', downloadPng);

  el.downloadSvgBtn.addEventListener('click', () => {
    if (!state.lastResult) return;
    const svg = window.QRRenderer.buildSVGString(state.lastResult, state.style);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, buildDownloadFilename('svg'));
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    recordSessionHistory(state.activeType, state.lastPayload);
    showToast('Saved vector SVG');
  });

  el.copyPngBtn.addEventListener('click', () => {
    if (!state.lastResult) return;
    const offscreen = renderExportCanvas();
    offscreen.toBlob(async (blob) => {
      try {
        if (!blob || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
          throw new Error('Clipboard image API unavailable');
        }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        recordSessionHistory(state.activeType, state.lastPayload);
        showToast('Copied PNG to clipboard');
      } catch (_) {
        showToast('Clipboard blocked in this browser context — use Download PNG');
      }
    }, 'image/png');
  });

  el.copySvgBtn.addEventListener('click', async () => {
    if (!state.lastResult) return;
    const svg = window.QRRenderer.buildSVGString(state.lastResult, state.style);
    try {
      await navigator.clipboard.writeText(svg);
      recordSessionHistory(state.activeType, state.lastPayload);
      showToast('Copied SVG markup to clipboard');
    } catch (_) {
      showToast('Clipboard blocked in this browser context — use Download SVG');
    }
  });

  // Fullscreen Scan View (useful on mobile & desktop for scanning from screen)
  function openScanView() {
    if (!state.lastResult) return;
    const scanStyle = Object.assign({}, state.style, {
      transparentBg: false,
      quietZone: Math.max(4, state.style.quietZone),
    });
    window.QRRenderer.renderToCanvas(
      el.scanCanvas,
      state.lastResult,
      scanStyle,
      900,
      state.logoImg
    );
    el.scanDialogMeta.textContent = `V${state.lastResult.version} · ${state.lastResult.size}×${state.lastResult.size} · EC ${state.lastResult.ecLevel}`;
    if (typeof el.scanDialog.showModal === 'function') {
      el.scanDialog.showModal();
    }
  }

  el.expandScanBtn.addEventListener('click', openScanView);
  el.qrCanvas.addEventListener('click', openScanView);
  el.closeScanBtn.addEventListener('click', () => el.scanDialog.close());
  el.scanDialog.addEventListener('click', (e) => {
    if (e.target === el.scanDialog) el.scanDialog.close();
  });

  // Ctrl/Cmd + S shortcut to export PNG
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      downloadPng();
    }
  });

  // --- Init ---
  initTheme();
  renderHistory();
  generateAndRender();
})();
