/**
 * ISO/IEC 18004 QR Code Encoder — Built from scratch (zero dependencies).
 * Supports Versions 1–40, Error Correction Levels L/M/Q/H,
 * Numeric, Alphanumeric, and UTF-8 Byte modes, GF(256) Reed-Solomon,
 * BCH Format/Version encoding, and 8-mask penalty optimization.
 */
(function (root) {
  'use strict';

  const EC_LEVELS = {
    L: { index: 0, formatBits: 0b01, name: 'Low (~7%)' },
    M: { index: 1, formatBits: 0b00, name: 'Medium (~15%)' },
    Q: { index: 2, formatBits: 0b11, name: 'Quartile (~25%)' },
    H: { index: 3, formatBits: 0b10, name: 'High (~30%)' },
  };

  const MODE_INFO = {
    NUMERIC: { indicator: 0b0001, label: 'Numeric' },
    ALPHANUMERIC: { indicator: 0b0010, label: 'Alphanumeric' },
    BYTE: { indicator: 0b0100, label: 'Byte (UTF-8)' },
  };

  const ALPHANUMERIC_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  const ALPHANUMERIC_MAP = new Map(
    Array.from(ALPHANUMERIC_CHARSET).map((ch, idx) => [ch, idx])
  );

  // ISO/IEC 18004 Annex E: Alignment pattern center coordinates for Versions 1–40
  const ALIGNMENT_POSITIONS = [
    [], // V1 (none)
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170],
  ];

  // ISO/IEC 18004 Table 9: EC codewords per block [L, M, Q, H] for Versions 1–40
  const ECC_CODEWORDS_PER_BLOCK = [
    [7, 10, 13, 17],   // V1
    [10, 16, 22, 28],  // V2
    [15, 26, 18, 22],  // V3
    [20, 18, 26, 16],  // V4
    [26, 24, 18, 22],  // V5
    [18, 16, 24, 28],  // V6
    [20, 18, 18, 26],  // V7
    [24, 22, 22, 26],  // V8
    [30, 22, 20, 24],  // V9
    [18, 26, 24, 28],  // V10
    [20, 30, 28, 24],  // V11
    [24, 22, 26, 28],  // V12
    [26, 22, 24, 22],  // V13
    [30, 24, 20, 24],  // V14
    [22, 24, 30, 24],  // V15
    [24, 28, 24, 30],  // V16
    [28, 28, 28, 28],  // V17
    [30, 26, 28, 28],  // V18
    [28, 26, 26, 26],  // V19
    [28, 26, 30, 28],  // V20
    [28, 26, 28, 30],  // V21
    [28, 28, 30, 24],  // V22
    [30, 28, 30, 30],  // V23
    [30, 28, 30, 30],  // V24
    [26, 28, 30, 30],  // V25
    [28, 28, 28, 30],  // V26
    [30, 28, 30, 30],  // V27
    [30, 28, 30, 30],  // V28
    [30, 28, 30, 30],  // V29
    [30, 28, 30, 30],  // V30
    [30, 28, 30, 30],  // V31
    [30, 28, 30, 30],  // V32
    [30, 28, 30, 30],  // V33
    [30, 28, 30, 30],  // V34
    [30, 28, 30, 30],  // V35
    [30, 28, 30, 30],  // V36
    [30, 28, 30, 30],  // V37
    [30, 28, 30, 30],  // V38
    [30, 28, 30, 30],  // V39
    [30, 28, 30, 30],  // V40
  ];

  // ISO/IEC 18004 Table 9: Total number of EC blocks [L, M, Q, H] for Versions 1–40
  const NUM_EC_BLOCKS = [
    [1, 1, 1, 1],      // V1
    [1, 1, 1, 1],      // V2
    [1, 1, 2, 2],      // V3
    [1, 2, 2, 4],      // V4
    [1, 2, 4, 4],      // V5
    [2, 4, 4, 4],      // V6
    [2, 4, 6, 5],      // V7
    [2, 4, 6, 6],      // V8
    [2, 5, 8, 8],      // V9
    [4, 5, 8, 8],      // V10
    [4, 5, 8, 11],     // V11
    [4, 8, 10, 11],    // V12
    [4, 9, 12, 16],    // V13
    [4, 9, 16, 16],    // V14
    [6, 10, 12, 18],   // V15
    [6, 10, 17, 16],   // V16
    [6, 11, 16, 19],   // V17
    [6, 13, 18, 21],   // V18
    [7, 14, 21, 25],   // V19
    [8, 16, 20, 25],   // V20
    [8, 17, 23, 25],   // V21
    [9, 17, 23, 34],   // V22
    [9, 18, 25, 30],   // V23
    [10, 20, 27, 32],  // V24
    [12, 21, 29, 35],  // V25
    [12, 23, 34, 37],  // V26
    [12, 25, 34, 40],  // V27
    [13, 26, 35, 42],  // V28
    [14, 28, 38, 45],  // V29
    [15, 29, 40, 48],  // V30
    [16, 31, 43, 51],  // V31
    [17, 33, 45, 54],  // V32
    [18, 35, 48, 57],  // V33
    [19, 37, 51, 60],  // V34
    [19, 38, 53, 63],  // V35
    [20, 40, 56, 66],  // V36
    [21, 43, 59, 70],  // V37
    [22, 45, 62, 74],  // V38
    [24, 47, 65, 77],  // V39
    [25, 49, 68, 81],  // V40
  ];

  // --- GF(256) Arithmetic (primitive polynomial 0x11D = x^8 + x^4 + x^3 + x^2 + 1) ---
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF256() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_EXP[i + 255] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    GF_EXP[510] = GF_EXP[0];
    GF_EXP[511] = GF_EXP[1];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  const rsDivisorCache = new Map();

  function getRsGeneratorPoly(degree) {
    if (rsDivisorCache.has(degree)) return rsDivisorCache.get(degree);
    // Generator polynomial: prod_{i=0}^{degree-1} (x - alpha^i), stored without leading 1?
    // Keeping full coefficients [1, c_{d-1}, ..., c_0] makes synthetic division explicit.
    let poly = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
      const next = new Uint8Array(poly.length + 1);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    rsDivisorCache.set(degree, poly);
    return poly;
  }

  function computeRsRemainder(dataBytes, ecLen) {
    const gen = getRsGeneratorPoly(ecLen);
    const work = new Uint8Array(dataBytes.length + ecLen);
    work.set(dataBytes, 0);
    for (let i = 0; i < dataBytes.length; i++) {
      const coef = work[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          work[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return work.slice(dataBytes.length);
  }

  // --- Geometry & Capacity Helpers ---
  function getMatrixSize(version) {
    return version * 4 + 17;
  }

  function getTotalRawModules(version) {
    const size = getMatrixSize(version);
    const alignCount = ALIGNMENT_POSITIONS[version - 1].length;
    // Total modules minus:
    // - 3 finder patterns + 1px separators: 3 * 64 = 192
    // - 2 timing strips between separators: 2 * (size - 16)
    // - dark module (1) + 2 format strips (30) = 31
    // - version info (2 * 18 = 36) for V7+
    // - alignment patterns (5x5=25 each), minus 3 corners overlapping finders,
    //   minus overlap with timing strips (2 * (alignCount - 2) * 5)
    let fnModules = 192 + 2 * (size - 16) + 31;
    if (version >= 7) fnModules += 36;
    if (alignCount > 0) {
      fnModules += (alignCount * alignCount - 3) * 25 - 2 * (alignCount - 2) * 5;
    }
    return size * size - fnModules;
  }

  function getVersionEcSpec(version, ecLevel) {
    const ecIdx = EC_LEVELS[ecLevel].index;
    const totalRawBits = getTotalRawModules(version);
    const totalCodewords = Math.floor(totalRawBits / 8);
    const remainderBits = totalRawBits % 8;
    const ecPerBlock = ECC_CODEWORDS_PER_BLOCK[version - 1][ecIdx];
    const totalBlocks = NUM_EC_BLOCKS[version - 1][ecIdx];
    const totalEcCodewords = ecPerBlock * totalBlocks;
    const totalDataCodewords = totalCodewords - totalEcCodewords;
    const g1DataCw = Math.floor(totalDataCodewords / totalBlocks);
    const g2Blocks = totalDataCodewords % totalBlocks;
    const g1Blocks = totalBlocks - g2Blocks;
    const g2DataCw = g2Blocks > 0 ? g1DataCw + 1 : 0;

    return {
      version,
      ecLevel,
      totalRawBits,
      totalCodewords,
      remainderBits,
      ecPerBlock,
      totalBlocks,
      totalEcCodewords,
      totalDataCodewords,
      g1Blocks,
      g1DataCw,
      g2Blocks,
      g2DataCw,
    };
  }

  function getCharCountBitLength(version, mode) {
    if (mode === 'NUMERIC') return version <= 9 ? 10 : version <= 26 ? 12 : 14;
    if (mode === 'ALPHANUMERIC') return version <= 9 ? 9 : version <= 26 ? 11 : 13;
    return version <= 9 ? 8 : 16; // BYTE
  }

  // --- Data Encoding ---
  function detectBestMode(text) {
    if (/^[0-9]+$/.test(text)) return 'NUMERIC';
    for (let i = 0; i < text.length; i++) {
      if (!ALPHANUMERIC_MAP.has(text[i])) return 'BYTE';
    }
    return 'ALPHANUMERIC';
  }

  function isModeCompatible(text, mode) {
    if (mode === 'BYTE') return true;
    if (mode === 'NUMERIC') return /^[0-9]+$/.test(text);
    if (mode === 'ALPHANUMERIC') {
      for (let i = 0; i < text.length; i++) {
        if (!ALPHANUMERIC_MAP.has(text[i])) return false;
      }
      return true;
    }
    return false;
  }

  const utf8Encoder = new TextEncoder();

  function encodePayload(text, mode) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >>> i) & 1);
      }
    };

    let charCount = 0;
    if (mode === 'NUMERIC') {
      charCount = text.length;
      for (let i = 0; i < text.length; i += 3) {
        const chunk = text.slice(i, i + 3);
        const bitLen = chunk.length === 3 ? 10 : chunk.length === 2 ? 7 : 4;
        pushBits(parseInt(chunk, 10), bitLen);
      }
    } else if (mode === 'ALPHANUMERIC') {
      charCount = text.length;
      for (let i = 0; i < text.length; i += 2) {
        if (i + 1 < text.length) {
          const v =
            ALPHANUMERIC_MAP.get(text[i]) * 45 + ALPHANUMERIC_MAP.get(text[i + 1]);
          pushBits(v, 11);
        } else {
          pushBits(ALPHANUMERIC_MAP.get(text[i]), 6);
        }
      }
    } else {
      const bytes = utf8Encoder.encode(text);
      charCount = bytes.length;
      for (let i = 0; i < bytes.length; i++) {
        pushBits(bytes[i], 8);
      }
    }

    return { payloadBits: bits, charCount };
  }

  function buildCodewords(mode, payloadBits, charCount, spec) {
    const dataBits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) {
        dataBits.push((val >>> i) & 1);
      }
    };

    const modeIndicator = MODE_INFO[mode].indicator;
    const countBitsLen = getCharCountBitLength(spec.version, mode);
    const maxDataBits = spec.totalDataCodewords * 8;

    pushBits(modeIndicator, 4);
    pushBits(charCount, countBitsLen);
    for (let i = 0; i < payloadBits.length; i++) {
      dataBits.push(payloadBits[i]);
    }

    // Terminator (up to 4 zero bits)
    const terminatorLen = Math.min(4, maxDataBits - dataBits.length);
    for (let i = 0; i < terminatorLen; i++) dataBits.push(0);

    // Byte boundary padding
    while (dataBits.length % 8 !== 0) dataBits.push(0);

    // Convert to bytes and pad with alternating 0xEC, 0x11
    const dataCodewords = new Uint8Array(spec.totalDataCodewords);
    const byteLen = dataBits.length / 8;
    for (let i = 0; i < byteLen; i++) {
      let b = 0;
      for (let bit = 0; bit < 8; bit++) {
        b = (b << 1) | dataBits[i * 8 + bit];
      }
      dataCodewords[i] = b;
    }
    for (let i = byteLen; i < spec.totalDataCodewords; i++) {
      dataCodewords[i] = (i - byteLen) % 2 === 0 ? 0xec : 0x11;
    }

    // Split into blocks & compute Reed-Solomon EC for each block
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < spec.totalBlocks; b++) {
      const len = b < spec.g1Blocks ? spec.g1DataCw : spec.g2DataCw;
      const block = dataCodewords.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(block);
      ecBlocks.push(computeRsRemainder(block, spec.ecPerBlock));
    }

    // Interleave data codewords, then EC codewords
    const finalBits = [];
    const maxDataLen = spec.g2Blocks > 0 ? spec.g2DataCw : spec.g1DataCw;
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) {
          const byte = dataBlocks[b][i];
          for (let bit = 7; bit >= 0; bit--) finalBits.push((byte >>> bit) & 1);
        }
      }
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        const byte = ecBlocks[b][i];
        for (let bit = 7; bit >= 0; bit--) finalBits.push((byte >>> bit) & 1);
      }
    }
    for (let i = 0; i < spec.remainderBits; i++) {
      finalBits.push(0);
    }

    return { finalBits, dataBlocks, ecBlocks };
  }

  // --- BCH Codes for Format & Version Information ---
  function computeFormatBits(ecLevel, maskPattern) {
    const data = (EC_LEVELS[ecLevel].formatBits << 3) | maskPattern;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    const raw = (data << 10) | rem;
    return raw ^ 0x5412;
  }

  function computeVersionBits(version) {
    let rem = version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    return (version << 12) | rem;
  }

  // --- Matrix Construction & Masking ---
  function createEmptyGrid(size, fill) {
    const grid = new Array(size);
    for (let r = 0; r < size; r++) {
      grid[r] = new Array(size).fill(fill);
    }
    return grid;
  }

  function placeFunctionPatterns(version) {
    const size = getMatrixSize(version);
    const modules = createEmptyGrid(size, false);
    const roles = createEmptyGrid(size, 'data');

    const setFn = (r, c, isDark, role) => {
      modules[r][c] = isDark;
      roles[r][c] = role;
    };

    const drawFinder = (topR, leftC) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = topR + dr;
          const c = leftC + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          if (dr === -1 || dr === 7 || dc === -1 || dc === 7) {
            setFn(r, c, false, 'separator');
          } else {
            const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
            const isDark = dist !== 2; // 7x7 outer ring (3), 3x3 inner (0,1) dark; dist=2 light
            setFn(r, c, isDark, 'finder');
          }
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const alignCoords = ALIGNMENT_POSITIONS[version - 1];
    const numAlign = alignCoords.length;
    for (let i = 0; i < numAlign; i++) {
      for (let j = 0; j < numAlign; j++) {
        // Skip the 3 corners occupied by finder patterns
        if (
          (i === 0 && j === 0) ||
          (i === 0 && j === numAlign - 1) ||
          (i === numAlign - 1 && j === 0)
        ) {
          continue;
        }
        const cr = alignCoords[i];
        const cc = alignCoords[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setFn(cr + dr, cc + dc, dist !== 1, 'alignment');
          }
        }
      }
    }

    // Timing patterns (row 6 and col 6)
    for (let i = 8; i < size - 8; i++) {
      const isDark = i % 2 === 0;
      if (roles[6][i] === 'data') setFn(6, i, isDark, 'timing');
      if (roles[i][6] === 'data') setFn(i, 6, isDark, 'timing');
    }

    // Dark module
    setFn(size - 8, 8, true, 'dark');

    // Reserve Format Information slots (actual bits written per mask)
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        if (roles[8][i] === 'data') setFn(8, i, false, 'format');
        if (roles[i][8] === 'data') setFn(i, 8, false, 'format');
      }
    }
    for (let i = size - 8; i < size; i++) {
      if (roles[8][i] === 'data') setFn(8, i, false, 'format');
      if (i > size - 8 && roles[i][8] === 'data') setFn(i, 8, false, 'format');
    }

    // Version Information (Versions 7–40)
    if (version >= 7) {
      const vBits = computeVersionBits(version);
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFn(a, b, bit, 'version');
        setFn(b, a, bit, 'version');
      }
    }

    return { size, modules, roles };
  }

  function placeDataBits(modules, roles, size, finalBits) {
    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5; // Skip vertical timing column 6
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let offset = 0; offset < 2; offset++) {
          const c = right - offset;
          if (roles[r][c] === 'data') {
            modules[r][c] = bitIdx < finalBits.length ? finalBits[bitIdx] === 1 : false;
            bitIdx++;
          }
        }
      }
      upward = !upward;
    }
    return bitIdx;
  }

  function shouldInvertMask(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function applyFormatBits(modules, size, ecLevel, maskPattern) {
    const bits = computeFormatBits(ecLevel, maskPattern);
    // Bit 14 (MSB) at (8,0) & (size-1,8) -> Bit 0 (LSB) at (0,8) & (8,size-1)
    const coords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    const coords2 = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8],
      [size - 5, 8], [size - 6, 8], [size - 7, 8],
      [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5],
      [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
    ];
    for (let i = 0; i < 15; i++) {
      const bitPos = 14 - i;
      const dark = ((bits >>> bitPos) & 1) === 1;
      modules[coords1[i][0]][coords1[i][1]] = dark;
      modules[coords2[i][0]][coords2[i][1]] = dark;
    }
  }

  // ISO/IEC 18004 Section 7.8.3.1: Penalty evaluation (N1..N4)
  function evaluatePenalty(modules, size) {
    let penalty = 0;

    // Rule 1: 5+ consecutive same-color modules in row or column
    for (let r = 0; r < size; r++) {
      let runRow = 1;
      let runCol = 1;
      for (let c = 1; c < size; c++) {
        if (modules[r][c] === modules[r][c - 1]) {
          runRow++;
        } else {
          if (runRow >= 5) penalty += 3 + (runRow - 5);
          runRow = 1;
        }
        if (modules[c][r] === modules[c - 1][r]) {
          runCol++;
        } else {
          if (runCol >= 5) penalty += 3 + (runCol - 5);
          runCol = 1;
        }
      }
      if (runRow >= 5) penalty += 3 + (runRow - 5);
      if (runCol >= 5) penalty += 3 + (runCol - 5);
    }

    // Rule 2: 2x2 blocks of same color
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = modules[r][c];
        if (
          v === modules[r][c + 1] &&
          v === modules[r + 1][c] &&
          v === modules[r + 1][c + 1]
        ) {
          penalty += 3;
        }
      }
    }

    // Rule 3: Finder-like 1:1:3:1:1 with 4 light modules on either side
    // Pattern A: 1 0 1 1 1 0 1 0 0 0 0  |  Pattern B: 0 0 0 0 1 0 1 1 1 0 1
    const matchFinderLike = (line, start, forward) => {
      if (forward) {
        return (
          line[start] &&
          !line[start + 1] &&
          line[start + 2] &&
          line[start + 3] &&
          line[start + 4] &&
          !line[start + 5] &&
          line[start + 6] &&
          !line[start + 7] &&
          !line[start + 8] &&
          !line[start + 9] &&
          !line[start + 10]
        );
      }
      return (
        !line[start] &&
        !line[start + 1] &&
        !line[start + 2] &&
        !line[start + 3] &&
        line[start + 4] &&
        !line[start + 5] &&
        line[start + 6] &&
        line[start + 7] &&
        line[start + 8] &&
        !line[start + 9] &&
        line[start + 10]
      );
    };

    const colLine = new Array(size);
    for (let i = 0; i < size; i++) {
      const rowLine = modules[i];
      for (let r = 0; r < size; r++) colLine[r] = modules[r][i];
      for (let j = 0; j <= size - 11; j++) {
        if (matchFinderLike(rowLine, j, true) || matchFinderLike(rowLine, j, false)) {
          penalty += 40;
        }
        if (matchFinderLike(colLine, j, true) || matchFinderLike(colLine, j, false)) {
          penalty += 40;
        }
      }
    }

    // Rule 4: Dark module ratio deviation from 50%
    let darkCount = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (modules[r][c]) darkCount++;
      }
    }
    const total = size * size;
    const k = Math.floor(Math.abs((darkCount * 100) / total - 50) / 5);
    penalty += k * 10;

    return penalty;
  }

  function cloneGrid(grid) {
    return grid.map((row) => row.slice());
  }

  // --- Main Encode API ---
  function encode(text, options) {
    const opts = options || {};
    const ecLevel = EC_LEVELS[opts.ecLevel] ? opts.ecLevel : 'M';
    const minVersion = Math.max(1, Math.min(40, opts.minVersion || 1));
    const maxVersion = Math.max(minVersion, Math.min(40, opts.maxVersion || 40));
    const requestedMode = opts.mode || 'AUTO';
    const forcedMask =
      typeof opts.mask === 'number' && opts.mask >= 0 && opts.mask <= 7
        ? opts.mask
        : null;

    if (typeof text !== 'string' || text.length === 0) {
      throw new Error('Input text cannot be empty.');
    }

    // Fast upper-bound guard to prevent excessive work on huge pastes
    if (text.length > 7089) {
      throw new Error('Input exceeds maximum QR Code capacity (7,089 digits / 2,953 bytes max).');
    }

    let mode = requestedMode;
    let modeFallback = false;
    if (mode === 'AUTO') {
      mode = detectBestMode(text);
    } else if (!MODE_INFO[mode]) {
      throw new Error('Unsupported encoding mode: ' + mode);
    } else if (!isModeCompatible(text, mode)) {
      mode = detectBestMode(text);
      modeFallback = true;
    }

    if (mode === 'BYTE') {
      // UTF-8 bytes cannot exceed V40-L maximum of 2,953 bytes
      const byteLen = utf8Encoder.encode(text).length;
      if (byteLen > 2953) {
        throw new Error(`Input (${byteLen} UTF-8 bytes) exceeds Version 40 maximum capacity (2,953 bytes).`);
      }
    }

    const { payloadBits, charCount } = encodePayload(text, mode);

    // Find lowest version that fits
    let chosenSpec = null;
    for (let v = minVersion; v <= maxVersion; v++) {
      const spec = getVersionEcSpec(v, ecLevel);
      const headerBits = 4 + getCharCountBitLength(v, mode);
      const totalRequiredBits = headerBits + payloadBits.length;
      if (totalRequiredBits <= spec.totalDataCodewords * 8) {
        chosenSpec = spec;
        break;
      }
    }

    if (!chosenSpec) {
      throw new Error(
        `Data exceeds maximum capacity for Error Correction Level ${ecLevel} (${charCount} units in ${mode} mode).`
      );
    }

    const { finalBits, dataBlocks, ecBlocks } = buildCodewords(
      mode,
      payloadBits,
      charCount,
      chosenSpec
    );

    const { size, modules: baseModules, roles } = placeFunctionPatterns(chosenSpec.version);
    const placedBits = placeDataBits(baseModules, roles, size, finalBits);

    // Evaluate all 8 masks (or apply forced mask)
    const maskPenalties = new Array(8);
    let bestMask = 0;
    let bestPenalty = Infinity;
    let bestModules = null;

    for (let mask = 0; mask < 8; mask++) {
      const candidate = cloneGrid(baseModules);
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (roles[r][c] === 'data' && shouldInvertMask(mask, r, c)) {
            candidate[r][c] = !candidate[r][c];
          }
        }
      }
      applyFormatBits(candidate, size, ecLevel, mask);
      const penalty = evaluatePenalty(candidate, size);
      maskPenalties[mask] = penalty;

      const isSelected =
        forcedMask !== null ? mask === forcedMask : penalty < bestPenalty;
      if (isSelected) {
        bestPenalty = penalty;
        bestMask = mask;
        bestModules = candidate;
      }
    }

    return {
      version: chosenSpec.version,
      size,
      ecLevel,
      ecName: EC_LEVELS[ecLevel].name,
      mode,
      modeLabel: MODE_INFO[mode].label,
      modeFallback,
      charCount,
      byteLength: utf8Encoder.encode(text).length,
      totalCodewords: chosenSpec.totalCodewords,
      dataCodewords: chosenSpec.totalDataCodewords,
      ecCodewords: chosenSpec.totalEcCodewords,
      ecPerBlock: chosenSpec.ecPerBlock,
      blocks: {
        total: chosenSpec.totalBlocks,
        g1Blocks: chosenSpec.g1Blocks,
        g1DataCw: chosenSpec.g1DataCw,
        g2Blocks: chosenSpec.g2Blocks,
        g2DataCw: chosenSpec.g2DataCw,
      },
      dataBlocks,
      ecBlocks,
      placedBits,
      maskPattern: bestMask,
      maskPenalty: bestPenalty,
      maskPenalties,
      matrix: bestModules,
      roles,
    };
  }

  // --- Self-Verification Utilities (for test suite & diagnostics) ---
  function verifyTables() {
    const errors = [];
    for (let v = 1; v <= 40; v++) {
      for (const ec of ['L', 'M', 'Q', 'H']) {
        const s = getVersionEcSpec(v, ec);
        const sum =
          s.g1Blocks * (s.g1DataCw + s.ecPerBlock) +
          s.g2Blocks * (s.g2DataCw + s.ecPerBlock);
        if (sum !== s.totalCodewords) {
          errors.push(`V${v}-${ec}: block sum ${sum} !== ${s.totalCodewords}`);
        }
        if (s.totalDataCodewords <= 0 || s.totalEcCodewords <= 0) {
          errors.push(`V${v}-${ec}: invalid codewords`);
        }
        // Verify matrix data slot count matches totalRawBits
        const { size, roles } = placeFunctionPatterns(v);
        let dataSlotCount = 0;
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (roles[r][c] === 'data') dataSlotCount++;
          }
        }
        if (dataSlotCount !== s.totalRawBits) {
          errors.push(
            `V${v}-${ec}: matrix data slots ${dataSlotCount} !== formula ${s.totalRawBits}`
          );
        }
      }
    }
    return { ok: errors.length === 0, errors };
  }

  root.QREngine = {
    encode,
    verifyTables,
    getVersionEcSpec,
    getMatrixSize,
    computeFormatBits,
    computeVersionBits,
    computeRsRemainder,
    EC_LEVELS,
    MODE_INFO,
  };
})(typeof window !== 'undefined' ? window : globalThis);
