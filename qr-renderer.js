/**
 * Canvas & SVG Renderer for ISO/IEC 18004 QR Code Matrices.
 * Supports custom module shapes, finder eye shapes, gradients,
 * transparent backgrounds, logo cutouts, and structural anatomy inspection.
 */
(function (root) {
  'use strict';

  const ANATOMY_COLORS = {
    finder: { dark: '#2563eb', light: '#dbeafe' },
    separator: { dark: '#93c5fd', light: '#eff6ff' },
    timing: { dark: '#7c3aed', light: '#ede9fe' },
    alignment: { dark: '#059669', light: '#d1fae5' },
    format: { dark: '#d97706', light: '#fef3c7' },
    version: { dark: '#db2777', light: '#fce7f3' },
    dark: { dark: '#dc2626', light: '#fee2e2' },
    data: { dark: '#0f172a', light: '#f8fafc' },
  };

  const SAFE_RASTER_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

  function sanitizeHex(val, fallback) {
    return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val.toLowerCase() : fallback;
  }

  function isSafeRasterDataUrl(url) {
    return typeof url === 'string' && SAFE_RASTER_DATA_URL_RE.test(url);
  }

  function sanitizeLogoToPngDataUrl(img, maxDim) {
    const limit = maxDim || 384;
    const nw = img.naturalWidth || 0;
    const nh = img.naturalHeight || 0;
    if (nw <= 0 || nh <= 0) {
      throw new Error('Image has invalid dimensions.');
    }
    const scale = Math.min(1, limit / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * scale));
    const h = Math.max(1, Math.round(nh * scale));
    const offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return offscreen.toDataURL('image/png');
  }

  function isFinderModule(r, c, size) {
    return (
      (r < 7 && c < 7) ||
      (r < 7 && c >= size - 7) ||
      (r >= size - 7 && c < 7)
    );
  }

  function getLogoBounds(size, style) {
    if (!isSafeRasterDataUrl(style.logoDataUrl)) return null;
    const pct = Math.max(0.12, Math.min(0.28, (style.logoSizePct || 20) / 100));
    const spanModules = Math.max(3, Math.round(size * pct));
    // Keep odd/even alignment centered
    const start = (size - spanModules) / 2;
    const end = start + spanModules;
    return { start, end, spanModules };
  }

  function isUnderLogo(r, c, logoBounds, marginModules) {
    if (!logoBounds) return false;
    const pad = marginModules || 0.45;
    return (
      r + 0.5 >= logoBounds.start - pad &&
      r + 0.5 <= logoBounds.end + pad &&
      c + 0.5 >= logoBounds.start - pad &&
      c + 0.5 <= logoBounds.end + pad
    );
  }

  function createGradientCoords(angleDeg, sizePx) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const cx = sizePx / 2;
    const cy = sizePx / 2;
    const r = sizePx / 2;
    return {
      x1: cx - Math.cos(rad) * r,
      y1: cy - Math.sin(rad) * r,
      x2: cx + Math.cos(rad) * r,
      y2: cy + Math.sin(rad) * r,
    };
  }

  function drawRoundedRectPath(ctx, x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawFinderEyeCanvas(ctx, originX, originY, cell, eyeStyle, fgFill, bgFill, isTransparent) {
    const outerSize = 7 * cell;
    const midSize = 5 * cell;
    const innerSize = 3 * cell;

    if (eyeStyle === 'circle') {
      const cx = originX + outerSize / 2;
      const cy = originY + outerSize / 2;
      ctx.fillStyle = fgFill;
      ctx.beginPath();
      ctx.arc(cx, cy, outerSize / 2, 0, Math.PI * 2);
      ctx.arc(cx, cy, midSize / 2, 0, Math.PI * 2, true);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, innerSize / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (eyeStyle === 'rounded') {
      const outerR = cell * 1.65;
      const midR = cell * 1.1;
      const innerR = cell * 0.75;

      // Outer ring with evenodd hole
      ctx.fillStyle = fgFill;
      ctx.beginPath();
      const appendRound = (x, y, w, h, rad, ccw) => {
        const r = Math.min(rad, w / 2, h / 2);
        if (!ccw) {
          ctx.moveTo(x + r, y);
          ctx.lineTo(x + w - r, y);
          ctx.quadraticCurveTo(x + w, y, x + w, y + r);
          ctx.lineTo(x + w, y + h - r);
          ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
          ctx.lineTo(x + r, y + h);
          ctx.quadraticCurveTo(x, y + h, x, y + h - r);
          ctx.lineTo(x, y + r);
          ctx.quadraticCurveTo(x, y, x + r, y);
        } else {
          ctx.moveTo(x + r, y);
          ctx.quadraticCurveTo(x, y, x, y + r);
          ctx.lineTo(x, y + h - r);
          ctx.quadraticCurveTo(x, y + h, x + r, y + h);
          ctx.lineTo(x + w - r, y + h);
          ctx.quadraticCurveTo(x + w, y + h, x + w, y + h - r);
          ctx.lineTo(x + w, y + r);
          ctx.quadraticCurveTo(x + w, y, x + w - r, y);
          ctx.lineTo(x + r, y);
        }
        ctx.closePath();
      };
      appendRound(originX, originY, outerSize, outerSize, outerR, false);
      appendRound(originX + cell, originY + cell, midSize, midSize, midR, true);
      ctx.fill('evenodd');

      drawRoundedRectPath(
        ctx,
        originX + 2 * cell,
        originY + 2 * cell,
        innerSize,
        innerSize,
        innerR
      );
      ctx.fill();
      return;
    }

    // Classic square eye
    ctx.fillStyle = fgFill;
    ctx.fillRect(originX, originY, outerSize, outerSize);
    if (isTransparent) {
      ctx.clearRect(originX + cell, originY + cell, midSize, midSize);
    } else {
      ctx.fillStyle = bgFill;
      ctx.fillRect(originX + cell, originY + cell, midSize, midSize);
    }
    ctx.fillStyle = fgFill;
    ctx.fillRect(originX + 2 * cell, originY + 2 * cell, innerSize, innerSize);
  }

  function renderToCanvas(canvas, qr, style, targetSizePx, logoImgElement) {
    const size = qr.size;
    const quietZone = Math.max(0, Math.min(8, typeof style.quietZone === 'number' ? Math.round(style.quietZone) : 4));
    const totalModules = size + quietZone * 2;
    const pixelSize = targetSizePx || 640;

    // Snap cell size cleanly for sharp square rendering when exporting high-res
    const cell = pixelSize / totalModules;
    canvas.width = pixelSize;
    canvas.height = pixelSize;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, pixelSize, pixelSize);

    const isAnatomy = Boolean(style.anatomyMode);
    const isTransparent = !isAnatomy && Boolean(style.transparentBg);
    const bgColor = sanitizeHex(style.bgColor, '#ffffff');
    const fgColor = sanitizeHex(style.fgColor, '#161615');
    const fgColor2 = sanitizeHex(style.fgColor2, '#c2410c');

    if (!isTransparent) {
      ctx.fillStyle = isAnatomy ? '#ffffff' : bgColor;
      ctx.fillRect(0, 0, pixelSize, pixelSize);
    }

    let fgFill = fgColor;
    if (!isAnatomy && style.useGradient) {
      const angle = Number.isFinite(style.gradientAngle) ? style.gradientAngle : 135;
      const g = createGradientCoords(angle, pixelSize);
      const grad = ctx.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
      grad.addColorStop(0, fgColor);
      grad.addColorStop(1, fgColor2);
      fgFill = grad;
    }

    const offset = quietZone * cell;
    const logoBounds = !isAnatomy ? getLogoBounds(size, style) : null;

    if (isAnatomy) {
      // Anatomy inspection mode: color-code every ISO/IEC 18004 region
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const role = qr.roles[r][c];
          const palette = ANATOMY_COLORS[role] || ANATOMY_COLORS.data;
          const x = Math.floor(offset + c * cell);
          const y = Math.floor(offset + r * cell);
          const w = Math.ceil(offset + (c + 1) * cell) - x;
          const h = Math.ceil(offset + (r + 1) * cell) - y;
          ctx.fillStyle = qr.matrix[r][c] ? palette.dark : palette.light;
          ctx.fillRect(x, y, w, h);
        }
      }
      return;
    }

    const eyeStyle = style.eyeStyle || 'square';
    const moduleStyle = style.moduleStyle || 'square';

    // Draw 3 Finder Patterns as cohesive eyes
    const finderOrigins = [
      [0, 0],
      [0, size - 7],
      [size - 7, 0],
    ];
    for (const [fr, fc] of finderOrigins) {
      drawFinderEyeCanvas(
        ctx,
        offset + fc * cell,
        offset + fr * cell,
        cell,
        eyeStyle,
        fgFill,
        bgColor,
        isTransparent
      );
    }

    // Draw remaining dark modules
    ctx.fillStyle = fgFill;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!qr.matrix[r][c]) continue;
        if (isFinderModule(r, c, size)) continue;
        if (isUnderLogo(r, c, logoBounds, 0.55)) continue;

        const cx = offset + (c + 0.5) * cell;
        const cy = offset + (r + 0.5) * cell;

        if (moduleStyle === 'dots') {
          ctx.beginPath();
          ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else if (moduleStyle === 'rounded') {
          const pad = cell * 0.06;
          drawRoundedRectPath(
            ctx,
            offset + c * cell + pad,
            offset + r * cell + pad,
            cell - pad * 2,
            cell - pad * 2,
            cell * 0.28
          );
          ctx.fill();
        } else if (moduleStyle === 'diamond') {
          const d = cell * 0.48;
          ctx.beginPath();
          ctx.moveTo(cx, cy - d);
          ctx.lineTo(cx + d, cy);
          ctx.lineTo(cx, cy + d);
          ctx.lineTo(cx - d, cy);
          ctx.closePath();
          ctx.fill();
        } else {
          // Crisp square grid aligned to avoid subpixel hairlines
          const x = Math.floor(offset + c * cell);
          const y = Math.floor(offset + r * cell);
          const w = Math.ceil(offset + (c + 1) * cell) - x;
          const h = Math.ceil(offset + (r + 1) * cell) - y;
          ctx.fillRect(x, y, w, h);
        }
      }
    }

    // Draw Center Logo
    if (logoBounds && logoImgElement && logoImgElement.complete && logoImgElement.naturalWidth > 0) {
      const lx = offset + logoBounds.start * cell;
      const ly = offset + logoBounds.start * cell;
      const lw = logoBounds.spanModules * cell;
      const lh = lw;
      const radius = lw * 0.16;

      if (!isTransparent) {
        ctx.fillStyle = bgColor;
        drawRoundedRectPath(
          ctx,
          lx - cell * 0.35,
          ly - cell * 0.35,
          lw + cell * 0.7,
          lh + cell * 0.7,
          radius + cell * 0.15
        );
        ctx.fill();
      }

      ctx.save();
      drawRoundedRectPath(ctx, lx, ly, lw, lh, radius);
      ctx.clip();
      // Preserve aspect ratio centered inside square box
      const ratio = logoImgElement.naturalWidth / logoImgElement.naturalHeight;
      let dw = lw;
      let dh = lh;
      if (ratio > 1) dh = lw / ratio;
      else if (ratio < 1) dw = lh * ratio;
      ctx.drawImage(logoImgElement, lx + (lw - dw) / 2, ly + (lh - dh) / 2, dw, dh);
      ctx.restore();
    }
  }

  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildFinderEyeSvg(ox, oy, eyeStyle, fillRef) {
    if (eyeStyle === 'circle') {
      const cx = ox + 3.5;
      const cy = oy + 3.5;
      return (
        `<path d="M ${cx} ${cy - 3.5} A 3.5 3.5 0 1 0 ${cx} ${cy + 3.5} A 3.5 3.5 0 1 0 ${cx} ${cy - 3.5} Z ` +
        `M ${cx} ${cy - 2.5} A 2.5 2.5 0 1 1 ${cx} ${cy + 2.5} A 2.5 2.5 0 1 1 ${cx} ${cy - 2.5} Z" fill="${fillRef}" fill-rule="evenodd"/>` +
        `<circle cx="${cx}" cy="${cy}" r="1.5" fill="${fillRef}"/>`
      );
    }

    if (eyeStyle === 'rounded') {
      // Rounded outer ring + inner rounded square via path/rect
      const outer = `M ${ox + 1.65} ${oy} h 3.7 a 1.65 1.65 0 0 1 1.65 1.65 v 3.7 a 1.65 1.65 0 0 1 -1.65 1.65 h -3.7 a 1.65 1.65 0 0 1 -1.65 -1.65 v -3.7 a 1.65 1.65 0 0 1 1.65 -1.65 Z`;
      const ix = ox + 1;
      const iy = oy + 1;
      const innerCut = `M ${ix + 1.1} ${iy} h 2.8 a 1.1 1.1 0 0 1 1.1 1.1 v 2.8 a 1.1 1.1 0 0 1 -1.1 1.1 h -2.8 a 1.1 1.1 0 0 1 -1.1 -1.1 v -2.8 a 1.1 1.1 0 0 1 1.1 -1.1 Z`;
      return (
        `<path d="${outer} ${innerCut}" fill="${fillRef}" fill-rule="evenodd"/>` +
        `<rect x="${ox + 2}" y="${oy + 2}" width="3" height="3" rx="0.75" fill="${fillRef}"/>`
      );
    }

    // Classic square eye using evenodd path so transparent background stays transparent!
    return (
      `<path d="M ${ox} ${oy} h 7 v 7 h -7 Z M ${ox + 1} ${oy + 1} v 5 h 5 v -5 Z" fill="${fillRef}" fill-rule="evenodd"/>` +
      `<rect x="${ox + 2}" y="${oy + 2}" width="3" height="3" fill="${fillRef}"/>`
    );
  }

  function buildSVGString(qr, style) {
    const size = qr.size;
    const quietZone = Math.max(0, Math.min(8, typeof style.quietZone === 'number' ? Math.round(style.quietZone) : 4));
    const totalModules = size + quietZone * 2;
    const isAnatomy = Boolean(style.anatomyMode);
    const isTransparent = !isAnatomy && Boolean(style.transparentBg);
    const bgColor = sanitizeHex(style.bgColor, '#ffffff');
    const fgColor = sanitizeHex(style.fgColor, '#161615');
    const fgColor2 = sanitizeHex(style.fgColor2, '#c2410c');
    const useGradient = !isAnatomy && Boolean(style.useGradient);
    const fillRef = useGradient ? 'url(#qr-fg-grad)' : fgColor;

    const parts = [];
    parts.push(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${totalModules}" shape-rendering="${
        style.moduleStyle === 'square' || isAnatomy ? 'crispEdges' : 'geometricPrecision'
      }" role="img" aria-label="Generated QR Code">`
    );

    const defs = [];
    if (useGradient) {
      const angle = Number.isFinite(style.gradientAngle) ? style.gradientAngle : 135;
      const g = createGradientCoords(angle, totalModules);
      defs.push(
        `<linearGradient id="qr-fg-grad" gradientUnits="userSpaceOnUse" x1="${g.x1.toFixed(3)}" y1="${g.y1.toFixed(3)}" x2="${g.x2.toFixed(3)}" y2="${g.y2.toFixed(3)}">` +
          `<stop offset="0%" stop-color="${fgColor}"/>` +
          `<stop offset="100%" stop-color="${fgColor2}"/>` +
        `</linearGradient>`
      );
    }

    const logoBounds = !isAnatomy ? getLogoBounds(size, style) : null;
    if (logoBounds) {
      const lx = quietZone + logoBounds.start;
      const ly = quietZone + logoBounds.start;
      const lw = logoBounds.spanModules;
      const r = +(lw * 0.16).toFixed(3);
      defs.push(
        `<clipPath id="qr-logo-clip"><rect x="${lx}" y="${ly}" width="${lw}" height="${lw}" rx="${r}"/></clipPath>`
      );
    }

    if (defs.length > 0) {
      parts.push(`<defs>${defs.join('')}</defs>`);
    }

    if (!isTransparent) {
      parts.push(
        `<rect width="${totalModules}" height="${totalModules}" fill="${escapeXml(
          isAnatomy ? '#ffffff' : bgColor
        )}"/>`
      );
    }

    if (isAnatomy) {
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const role = qr.roles[r][c];
          const palette = ANATOMY_COLORS[role] || ANATOMY_COLORS.data;
          const color = qr.matrix[r][c] ? palette.dark : palette.light;
          parts.push(
            `<rect x="${quietZone + c}" y="${quietZone + r}" width="1" height="1" fill="${color}"/>`
          );
        }
      }
      parts.push('</svg>');
      return parts.join('');
    }

    const eyeStyle = style.eyeStyle || 'square';
    const moduleStyle = style.moduleStyle || 'square';

    // Finder eyes
    const finderOrigins = [
      [0, 0],
      [0, size - 7],
      [size - 7, 0],
    ];
    for (const [fr, fc] of finderOrigins) {
      parts.push(buildFinderEyeSvg(quietZone + fc, quietZone + fr, eyeStyle, fillRef));
    }

    // Data & remaining modules combined into one clean <path> when possible for compact SVG
    const pathCmds = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!qr.matrix[r][c]) continue;
        if (isFinderModule(r, c, size)) continue;
        if (isUnderLogo(r, c, logoBounds, 0.55)) continue;

        const x = quietZone + c;
        const y = quietZone + r;

        if (moduleStyle === 'dots') {
          const cx = x + 0.5;
          const cy = y + 0.5;
          const rad = 0.42;
          pathCmds.push(
            `M${cx},${cy - rad}a${rad},${rad} 0 1,0 0,${rad * 2}a${rad},${rad} 0 1,0 0,-${rad * 2}Z`
          );
        } else if (moduleStyle === 'rounded') {
          const p = 0.06;
          const s = 0.88;
          const rad = 0.26;
          pathCmds.push(
            `M${(x + p + rad).toFixed(3)},${(y + p).toFixed(3)}h${(s - 2 * rad).toFixed(3)}` +
              `a${rad},${rad} 0 0 1 ${rad},${rad}v${(s - 2 * rad).toFixed(3)}` +
              `a${rad},${rad} 0 0 1 -${rad},${rad}h-${(s - 2 * rad).toFixed(3)}` +
              `a${rad},${rad} 0 0 1 -${rad},-${rad}v-${(s - 2 * rad).toFixed(3)}` +
              `a${rad},${rad} 0 0 1 ${rad},-${rad}Z`
          );
        } else if (moduleStyle === 'diamond') {
          const cx = x + 0.5;
          const cy = y + 0.5;
          const d = 0.48;
          pathCmds.push(`M${cx},${cy - d}L${cx + d},${cy}L${cx},${cy + d}L${cx - d},${cy}Z`);
        } else {
          pathCmds.push(`M${x},${y}h1v1h-1Z`);
        }
      }
    }

    if (pathCmds.length > 0) {
      parts.push(`<path d="${pathCmds.join('')}" fill="${fillRef}"/>`);
    }

    if (logoBounds) {
      const lx = quietZone + logoBounds.start;
      const ly = quietZone + logoBounds.start;
      const lw = logoBounds.spanModules;
      const pad = 0.35;
      if (!isTransparent) {
        parts.push(
          `<rect x="${lx - pad}" y="${ly - pad}" width="${lw + pad * 2}" height="${
            lw + pad * 2
          }" rx="${(lw * 0.16 + 0.15).toFixed(3)}" fill="${escapeXml(bgColor)}"/>`
        );
      }
      parts.push(
        `<image href="${escapeXml(
          style.logoDataUrl
        )}" x="${lx}" y="${ly}" width="${lw}" height="${lw}" preserveAspectRatio="xMidYMid meet" clip-path="url(#qr-logo-clip)"/>`
      );
    }

    parts.push('</svg>');
    return parts.join('');
  }

  root.QRRenderer = {
    renderToCanvas,
    buildSVGString,
    sanitizeLogoToPngDataUrl,
    isSafeRasterDataUrl,
    ANATOMY_COLORS,
  };
})(typeof window !== 'undefined' ? window : globalThis);
