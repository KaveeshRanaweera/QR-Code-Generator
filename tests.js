(function () {
  'use strict';

  window.addEventListener('DOMContentLoaded', () => {
    const logEl = document.getElementById('log');
    const summaryEl = document.getElementById('summary');
    const results = [];

    function assert(cond, label) {
      results.push({ ok: Boolean(cond), label });
      const line = (cond ? '[PASS] ' : '[FAIL] ') + label;
      const div = document.createElement('div');
      div.className = cond ? 'pass' : 'fail';
      div.textContent = line;
      logEl.appendChild(div);
    }

    // --- Independent GF(256) Syndrome Checker ---
    const GF_EXP = new Uint8Array(512);
    const GF_LOG = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_EXP[i + 255] = x;
      GF_LOG[x] = i;
      x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
    }
    function gfMul(a, b) {
      return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
    }
    function evalPolyAt(coeffs, alphaPow) {
      let res = 0;
      const val = GF_EXP[alphaPow];
      for (let i = 0; i < coeffs.length; i++) {
        res = gfMul(res, val) ^ coeffs[i];
      }
      return res;
    }

    const ALIGN = [
      [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
      [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
      [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74],
      [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170],
    ];
    const ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
    const EC_FROM_FORMAT = { 1: 'L', 0: 'M', 3: 'Q', 2: 'H' };

    function bchPolyRemainder(val, poly, deg) {
      let rem = val;
      for (let b = 17; b >= deg; b--) {
        if ((rem >>> b) & 1) rem ^= poly << (b - deg);
      }
      return rem;
    }

    function decodeMatrix(matrix) {
      const size = matrix.length;
      const version = (size - 17) / 4;
      if (!Number.isInteger(version) || version < 1 || version > 40) {
        throw new Error('Invalid matrix size ' + size);
      }
      if (!matrix[size - 8][8]) throw new Error('Dark module missing');

      const c1 = [
        [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
        [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
      ];
      const c2 = [
        [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
        [size - 5, 8], [size - 6, 8], [size - 7, 8],
        [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
        [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
      ];
      let fmt1 = 0, fmt2 = 0;
      for (let i = 0; i < 15; i++) {
        fmt1 = (fmt1 << 1) | (matrix[c1[i][0]][c1[i][1]] ? 1 : 0);
        fmt2 = (fmt2 << 1) | (matrix[c2[i][0]][c2[i][1]] ? 1 : 0);
      }
      if (fmt1 !== fmt2) throw new Error('Format copies mismatch');
      const unmaskedFmt = fmt1 ^ 0x5412;
      if (bchPolyRemainder(unmaskedFmt, 0x537, 10) !== 0) {
        throw new Error('Format BCH syndrome non-zero');
      }
      const ecBits = (unmaskedFmt >>> 13) & 0x3;
      const mask = (unmaskedFmt >>> 10) & 0x7;
      const ecLevel = EC_FROM_FORMAT[ecBits];

      if (version >= 7) {
        let v1 = 0, v2 = 0;
        for (let i = 17; i >= 0; i--) {
          const a = size - 11 + (i % 3);
          const b = Math.floor(i / 3);
          v1 = (v1 << 1) | (matrix[a][b] ? 1 : 0);
          v2 = (v2 << 1) | (matrix[b][a] ? 1 : 0);
        }
        if (v1 !== v2) throw new Error('Version copies mismatch');
        if (bchPolyRemainder(v1, 0x1f25, 12) !== 0) throw new Error('Version BCH syndrome non-zero');
        if ((v1 >>> 12) !== version) throw new Error('Decoded version mismatch');
      }

      const isFn = Array.from({ length: size }, () => new Array(size).fill(false));
      const markRect = (r0, c0, h, w) => {
        for (let r = r0; r < r0 + h; r++)
          for (let c = c0; c < c0 + w; c++)
            if (r >= 0 && r < size && c >= 0 && c < size) isFn[r][c] = true;
      };
      markRect(0, 0, 9, 9);
      markRect(0, size - 8, 9, 8);
      markRect(size - 8, 0, 8, 9);
      for (let i = 8; i < size - 8; i++) { isFn[6][i] = true; isFn[i][6] = true; }
      const ac = ALIGN[version - 1];
      for (let i = 0; i < ac.length; i++) {
        for (let j = 0; j < ac.length; j++) {
          if ((i === 0 && j === 0) || (i === 0 && j === ac.length - 1) || (i === ac.length - 1 && j === 0)) continue;
          markRect(ac[i] - 2, ac[j] - 2, 5, 5);
        }
      }
      if (version >= 7) {
        markRect(0, size - 11, 6, 3);
        markRect(size - 11, 0, 3, 6);
      }

      const maskFn = (r, c) => {
        switch (mask) {
          case 0: return (r + c) % 2 === 0;
          case 1: return r % 2 === 0;
          case 2: return c % 3 === 0;
          case 3: return (r + c) % 3 === 0;
          case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
          case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
          case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
          case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
        }
      };

      const rawBits = [];
      let upward = true;
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let step = 0; step < size; step++) {
          const r = upward ? size - 1 - step : step;
          for (let off = 0; off < 2; off++) {
            const c = right - off;
            if (!isFn[r][c]) {
              rawBits.push(matrix[r][c] !== maskFn(r, c) ? 1 : 0);
            }
          }
        }
        upward = !upward;
      }

      const spec = QREngine.getVersionEcSpec(version, ecLevel);
      const cw = new Uint8Array(spec.totalCodewords);
      for (let i = 0; i < spec.totalCodewords; i++) {
        let b = 0;
        for (let bit = 0; bit < 8; bit++) b = (b << 1) | rawBits[i * 8 + bit];
        cw[i] = b;
      }

      const dataBlocks = Array.from({ length: spec.totalBlocks }, (_, idx) =>
        new Uint8Array(idx < spec.g1Blocks ? spec.g1DataCw : spec.g2DataCw)
      );
      const ecBlocks = Array.from({ length: spec.totalBlocks }, () =>
        new Uint8Array(spec.ecPerBlock)
      );

      let ptr = 0;
      const maxDataLen = spec.g2Blocks > 0 ? spec.g2DataCw : spec.g1DataCw;
      for (let i = 0; i < maxDataLen; i++) {
        for (let b = 0; b < spec.totalBlocks; b++) {
          if (i < dataBlocks[b].length) dataBlocks[b][i] = cw[ptr++];
        }
      }
      for (let i = 0; i < spec.ecPerBlock; i++) {
        for (let b = 0; b < spec.totalBlocks; b++) {
          ecBlocks[b][i] = cw[ptr++];
        }
      }

      for (let b = 0; b < spec.totalBlocks; b++) {
        const full = new Uint8Array(dataBlocks[b].length + ecBlocks[b].length);
        full.set(dataBlocks[b], 0);
        full.set(ecBlocks[b], dataBlocks[b].length);
        for (let root = 0; root < spec.ecPerBlock; root++) {
          if (evalPolyAt(full, root) !== 0) {
            throw new Error(`RS syndrome non-zero in block ${b} root ${root}`);
          }
        }
      }

      const bits = [];
      for (const blk of dataBlocks) {
        for (const byte of blk) {
          for (let bit = 7; bit >= 0; bit--) bits.push((byte >>> bit) & 1);
        }
      }
      let pos = 0;
      const readBits = (n) => {
        let v = 0;
        for (let i = 0; i < n; i++) v = (v << 1) | bits[pos++];
        return v;
      };

      const modeInd = readBits(4);
      if (modeInd === 1) {
        const lenBits = version <= 9 ? 10 : version <= 26 ? 12 : 14;
        const count = readBits(lenBits);
        let out = '';
        while (out.length + 3 <= count) out += String(readBits(10)).padStart(3, '0');
        const rem = count - out.length;
        if (rem === 2) out += String(readBits(7)).padStart(2, '0');
        else if (rem === 1) out += String(readBits(4));
        return { version, ecLevel, mask, text: out };
      }
      if (modeInd === 2) {
        const lenBits = version <= 9 ? 9 : version <= 26 ? 11 : 13;
        const count = readBits(lenBits);
        let out = '';
        while (out.length + 2 <= count) {
          const v = readBits(11);
          out += ALPHA[Math.floor(v / 45)] + ALPHA[v % 45];
        }
        if (out.length < count) out += ALPHA[readBits(6)];
        return { version, ecLevel, mask, text: out };
      }
      if (modeInd === 4) {
        const lenBits = version <= 9 ? 8 : 16;
        const count = readBits(lenBits);
        const bytes = new Uint8Array(count);
        for (let i = 0; i < count; i++) bytes[i] = readBits(8);
        return { version, ecLevel, mask, text: new TextDecoder().decode(bytes) };
      }
      throw new Error('Unexpected mode indicator ' + modeInd);
    }

    // 1. Table invariant verification across all 40 versions x 4 EC levels
    const tableCheck = QREngine.verifyTables();
    assert(tableCheck.ok, 'ISO/IEC 18004 capacity & block tables (160 entries): ' + (tableCheck.errors[0] || 'all valid'));

    // 2. ISO Reference Vector: "HELLO WORLD" V1-Q
    const helloQr = QREngine.encode('HELLO WORLD', { ecLevel: 'Q', mask: 6 });
    assert(helloQr.version === 1 && helloQr.size === 21, 'HELLO WORLD encodes as Version 1 (21x21)');
    assert(helloQr.mode === 'ALPHANUMERIC', 'HELLO WORLD selects Alphanumeric mode');
    const expectedData = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236];
    const expectedEc = [168, 72, 22, 82, 217, 54, 156, 0, 46, 15, 180, 122, 16];
    assert(
      JSON.stringify(Array.from(helloQr.dataBlocks[0])) === JSON.stringify(expectedData),
      'HELLO WORLD V1-Q data codewords match ISO/IEC 18004'
    );
    assert(
      JSON.stringify(Array.from(helloQr.ecBlocks[0])) === JSON.stringify(expectedEc),
      'HELLO WORLD V1-Q Reed-Solomon EC codewords match ISO/IEC 18004'
    );

    // 3. Round-trip matrix decode tests across modes, Unicode, EC levels, and high versions
    const cases = [
      { name: 'Numeric short', text: '0123456789', ec: 'L' },
      { name: 'Numeric odd tail (1 digit)', text: '9876543210123', ec: 'M' },
      { name: 'Alphanumeric URL', text: 'HTTPS://GITHUB.COM/QR-STUDIO/123', ec: 'Q' },
      { name: 'UTF-8 Emojis & CJK', text: 'Hello 世界 🚀✨ café naïve', ec: 'H' },
      { name: 'Wi-Fi payload', text: 'WIFI:T:WPA;S:LabNet;P:s3cr3t\\;pass;;', ec: 'M' },
      { name: 'Version 7+ boundary (V7+ BCH)', text: 'A'.repeat(220), ec: 'Q' },
      { name: 'Version 15+ multi-group', text: 'https://example.com/?q=' + 'x'.repeat(500), ec: 'M' },
      { name: 'Version 32 special alignment', text: '0'.repeat(3500), ec: 'Q' },
      { name: 'Version 40 high capacity', text: 'B'.repeat(2800), ec: 'L' },
    ];

    for (const tc of cases) {
      try {
        const qr = QREngine.encode(tc.text, { ecLevel: tc.ec });
        const decoded = decodeMatrix(qr.matrix);
        assert(
          decoded.text === tc.text && decoded.version === qr.version && decoded.ecLevel === tc.ec,
          `Round-trip decode [${tc.name}] (V${qr.version}-${tc.ec}, mask #${qr.maskPattern})`
        );
      } catch (e) {
        assert(false, `Round-trip decode [${tc.name}] failed: ${e.message}`);
      }
    }

    // 4. Security & Input Guard Checks
    let threwHuge = false;
    try {
      QREngine.encode('9'.repeat(8000), { ecLevel: 'L' });
    } catch (_) {
      threwHuge = true;
    }
    assert(threwHuge, 'Oversized input (>7,089 chars) is rejected upfront');

    const unsafeSvgLogo = QRRenderer.buildSVGString(helloQr, {
      fgColor: '#161615',
      bgColor: '#ffffff',
      logoDataUrl: 'data:image/svg+xml,<svg onload="alert(1)"/>',
    });
    assert(!unsafeSvgLogo.includes('onload') && !unsafeSvgLogo.includes('<image'), 'SVG Renderer blocks untrusted SVG data URLs in logoDataUrl');

    const invalidColorSvg = QRRenderer.buildSVGString(helloQr, {
      fgColor: '" onload="alert(1)',
      bgColor: 'red',
    });
    assert(!invalidColorSvg.includes('alert(1)') && invalidColorSvg.includes('#161615'), 'SVG Renderer sanitizes invalid color strings');

    const safeSvg = QRRenderer.buildSVGString(helloQr, {
      moduleStyle: 'rounded',
      eyeStyle: 'circle',
      fgColor: '#1e293b',
      fgColor2: '#0f766e',
      useGradient: true,
      bgColor: '#ffffff',
      quietZone: 4,
    });
    assert(safeSvg.startsWith('<svg ') && safeSvg.includes('</svg>') && safeSvg.includes('<linearGradient'), 'SVG Renderer produces valid gradient SVG');

    const passed = results.filter((r) => r.ok).length;
    const total = results.length;
    summaryEl.textContent = `${passed}/${total} tests passed`;
    summaryEl.className = passed === total ? 'pass' : 'fail';
  });
})();
