import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const ROPE_LENGTH = 7.0;      // Exakt 10 Schritte * 0,7 m
const TOTAL_STEPS = 10;
const CANYON_DEPTH = 220.0;   // ca. 220 m Tiefe bis zur Straße
const ROPE_ANCHOR_Y = 0.04;   // Seil-Aufhängung knapp über Dachkante
const ROPE_SAG = 0.155;       // Physikalisch glaubwürdiger Kettenlinien-Durchhang

// Freie CORS-fähige 360°-City-Sunset-HDRIs (Poly Haven CDN)
const HDRI_URLS = [
  'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/sunset_jhbcentral_2k.hdr',
  'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/sunset_jhbcentral_1k.hdr',
];

/**
 * Physikalische Kettenlinie (Catenary) normiert auf [0..1] mit exakt 0 an beiden Enden
 * und maximalem Durchhang = ROPE_SAG bei t = 0.5.
 */
function catenarySag(t) {
  const k = 1.65;
  const coshHalf = Math.cosh(0.5 * k);
  const norm = (Math.cosh((t - 0.5) * k) - coshHalf) / (1 - coshHalf);
  return ROPE_SAG * norm;
}

/**
 * Hochauflösendes prozedurales 360°-Golden-Hour-Skyline-Panorama (2048x1024).
 * Dient als sofort sichtbares Start-Environment sowie als nahtloser Offline-Fallback,
 * falls das externe Poly-Haven-HDRI nicht geladen werden kann.
 */
function createProceduralGoldenHourPanorama() {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 1. Golden-Hour-Himmel (tiefes Kobaltblau im Zenit -> warmes Aprikosen-Gold am Horizont)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.54);
  skyGrad.addColorStop(0.0, '#0f2854');
  skyGrad.addColorStop(0.24, '#244e85');
  skyGrad.addColorStop(0.52, '#5c85b5');
  skyGrad.addColorStop(0.76, '#c7a496');
  skyGrad.addColorStop(0.91, '#f3b77d');
  skyGrad.addColorStop(1.0, '#ffd49b');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h * 0.54);

  // 2. Unterer Bereich: Reflektierte Häuserschlucht mit warmem Golden-Hour-Streulicht
  const groundGrad = ctx.createLinearGradient(0, h * 0.53, 0, h);
  groundGrad.addColorStop(0.0, '#8f6b56');
  groundGrad.addColorStop(0.18, '#463f4a');
  groundGrad.addColorStop(0.55, '#1d2433');
  groundGrad.addColorStop(1.0, '#0b1018');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, h * 0.53, w, h * 0.47);

  // 3. Tiefstehende Golden-Hour-Sonne (links-vorn passend zur DirectionalLight-Richtung)
  const sunX = w * 0.22;
  const sunY = h * 0.41;
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 390);
  sunHalo.addColorStop(0.0, 'rgba(255, 253, 238, 1.0)');
  sunHalo.addColorStop(0.07, 'rgba(255, 236, 188, 0.96)');
  sunHalo.addColorStop(0.22, 'rgba(255, 194, 122, 0.55)');
  sunHalo.addColorStop(0.55, 'rgba(244, 152, 92, 0.18)');
  sunHalo.addColorStop(1.0, 'rgba(244, 152, 92, 0)');
  ctx.fillStyle = sunHalo;
  ctx.fillRect(0, 0, w, h * 0.72);

  // 4. Beleuchtete Abendwolken (warme goldene Unterseiten, kühle schieferblaue Oberseiten)
  const drawCloudBank = (cx, cy, rx, ry, warmTint, alpha) => {
    for (let i = 0; i < 8; i++) {
      const ox = (i - 3.5) * rx * 0.34;
      const oy = Math.sin(i * 1.4) * ry * 0.25;
      const r = rx * (0.34 + (i % 3) * 0.11);

      // Kühle Wolken-Oberseite
      const gTop = ctx.createRadialGradient(cx + ox, cy + oy - r * 0.12, r * 0.1, cx + ox, cy + oy, r);
      gTop.addColorStop(0, `rgba(176, 190, 212, ${alpha * 0.7})`);
      gTop.addColorStop(1, 'rgba(176, 190, 212, 0)');
      ctx.fillStyle = gTop;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy - r * 0.1, r, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Goldene Unterseite
      const gBot = ctx.createRadialGradient(cx + ox, cy + oy + r * 0.1, r * 0.08, cx + ox, cy + oy + r * 0.08, r * 0.92);
      gBot.addColorStop(0, `rgba(${warmTint}, ${alpha})`);
      gBot.addColorStop(0.55, `rgba(${warmTint}, ${alpha * 0.4})`);
      gBot.addColorStop(1, `rgba(${warmTint}, 0)`);
      ctx.fillStyle = gBot;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy + r * 0.08, r * 0.95, r * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawCloudBank(320, 315, 220, 48, '255, 214, 158', 0.68);
  drawCloudBank(780, 260, 260, 56, '255, 198, 152', 0.6);
  drawCloudBank(1280, 295, 240, 50, '240, 178, 154', 0.52);
  drawCloudBank(1760, 275, 250, 54, '255, 196, 148', 0.58);
  drawCloudBank(1020, 385, 310, 42, '255, 212, 165', 0.42);

  // 5. Ferne 360°-Manhattan-Skyline-Silhouetten am Horizont (für gestochen scharfe Glas-Spiegelungen)
  const horizonY = h * 0.535;
  let seed = 4201;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Hintere ferne Skyline-Schicht (dunstig warm)
  for (let x = 0; x < w; x += 18) {
    const bw = 12 + Math.floor(rand() * 24);
    const bh = 28 + Math.floor(rand() * 98);
    ctx.fillStyle = 'rgba(84, 78, 96, 0.58)';
    ctx.fillRect(x, horizonY - bh, bw, bh + 18);
  }

  // Vordere Skyline-Schicht mit Setbacks, Spitzen & beleuchteten Fensterpunkten
  for (let x = 0; x < w; x += 26) {
    const bw = 16 + Math.floor(rand() * 26);
    const bh = 42 + Math.floor(rand() * 125);
    const nearSun = Math.abs(x - sunX) < 380;
    ctx.fillStyle = nearSun ? 'rgba(52, 46, 58, 0.92)' : 'rgba(30, 42, 62, 0.92)';
    ctx.fillRect(x, horizonY - bh, bw, bh + 70);

    // Manhattan-Setback-Krone
    if (rand() > 0.45) {
      const cw = bw * 0.58;
      const ch = 14 + rand() * 24;
      ctx.fillRect(x + (bw - cw) / 2, horizonY - bh - ch, cw, ch);
      if (rand() > 0.65) {
        ctx.fillRect(x + bw / 2 - 1, horizonY - bh - ch - 26, 2, 26);
      }
    }

    // Goldene Sonnenkante auf der sonnenzugewandten Gebäudeseite
    ctx.fillStyle = 'rgba(255, 206, 145, 0.35)';
    ctx.fillRect(x, horizonY - bh, 2.5, bh);

    // Vereinzelte warme Bürofenster in der Umgebungskarte
    for (let wy = horizonY - bh + 8; wy < horizonY + 36; wy += 9) {
      if (rand() > 0.55) {
        ctx.fillStyle = rand() > 0.35 ? 'rgba(255, 224, 165, 0.52)' : 'rgba(186, 224, 255, 0.38)';
        ctx.fillRect(x + 3, wy, Math.max(4, bw - 6), 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

/**
 * Erzeugt hochauflösende 2048x2048 Glasfassaden-Texturen (Albedo, Roughness & Emissive)
 * mit realistischen Büro-Innenräumen, Jalousien, Geschossdecken und Aluminium-Rahmen.
 * Wird einmalig beim Laden generiert.
 */
function createPhotorealFacadeTextures(style, size = 2048) {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d');

  const styles = {
    midtownSteel: {
      mullion: '#161f2b',
      mullionHi: '#34465c',
      spandrel: '#1f2e40',
      glassTop: '#365d82',
      glassMid: '#1e3952',
      glassBot: '#101f30',
      cols: 12,
      rows: 16,
      stonePiers: false,
      seedOffset: 101,
    },
    hudsonEmerald: {
      mullion: '#1b2429',
      mullionHi: '#3d4f57',
      spandrel: '#24353d',
      glassTop: '#2c5c6b',
      glassMid: '#183c47',
      glassBot: '#0f2229',
      cols: 12,
      rows: 16,
      stonePiers: false,
      seedOffset: 307,
    },
    artDecoLimestone: {
      mullion: '#9b8d7a',
      mullionHi: '#c4b59f',
      spandrel: '#756858',
      glassTop: '#3b4a56',
      glassMid: '#212d38',
      glassBot: '#131a21',
      cols: 10,
      rows: 14,
      stonePiers: true,
      seedOffset: 719,
    },
  };

  const p = styles[style] || styles.midtownSteel;

  // Basis: Rahmen (matt in Roughness, schwarz in Emissive)
  cCtx.fillStyle = p.mullion;
  cCtx.fillRect(0, 0, size, size);

  // Roughness-Basis für Metall/Stein-Rahmen (~0.68 = 174)
  rCtx.fillStyle = p.stonePiers ? '#d6d6d6' : '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const cellW = size / p.cols;
  const cellH = size / p.rows;

  let seed = p.seedOffset * 997;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < p.rows; row++) {
    const y = row * cellH;
    const spandrelH = cellH * 0.23;

    // Geschossdecke / Brüstungsband (Spandrel) mit subtiler Schattenkante
    const spGrad = cCtx.createLinearGradient(0, y, 0, y + spandrelH);
    spGrad.addColorStop(0, p.mullionHi);
    spGrad.addColorStop(0.2, p.spandrel);
    spGrad.addColorStop(1, p.mullion);
    cCtx.fillStyle = spGrad;
    cCtx.fillRect(0, y, size, spandrelH);

    // Leicht glänzendes Spandrel-Glas bei modernen Türmen
    rCtx.fillStyle = p.stonePiers ? '#cccccc' : '#585858';
    rCtx.fillRect(0, y + 3, size, spandrelH - 6);

    // Etagenweite Bürobeleuchtungswahrscheinlichkeit (wirkt viel realistischer als pures Rauschen)
    const floorActivity = rand();

    for (let col = 0; col < p.cols; col++) {
      const x = col * cellW;
      const padX = p.stonePiers ? cellW * 0.14 : cellW * 0.055;
      const gx = x + padX;
      const gy = y + spandrelH + cellH * 0.03;
      const gw = cellW - padX * 2;
      const gh = cellH - spandrelH - cellH * 0.06;

      // Vertikale Glanzkante am Aluminium-/Stein-Pfeiler
      cCtx.fillStyle = p.mullionHi;
      cCtx.fillRect(x, y, Math.max(2, padX * 0.35), cellH);

      // Basis-Glasverlauf
      const gGrad = cCtx.createLinearGradient(gx, gy, gx, gy + gh);
      gGrad.addColorStop(0, p.glassTop);
      gGrad.addColorStop(0.55, p.glassMid);
      gGrad.addColorStop(1, p.glassBot);
      cCtx.fillStyle = gGrad;
      cCtx.fillRect(gx, gy, gw, gh);

      // Tiefenwirkung hinter der Scheibe: Decke, Zwischenwand, Schreibtisch-Silhouette
      const officeRoll = rand();
      const isLit = officeRoll < (0.16 + floorActivity * 0.34);
      const isWarm = rand() > 0.32;

      // Jalousien (Venetian Blinds) in variierender Höhe
      const blindDrop = rand() > 0.42 ? gh * (0.15 + rand() * 0.45) : 0;
      if (blindDrop > 0) {
        cCtx.fillStyle = 'rgba(205, 214, 224, 0.18)';
        cCtx.fillRect(gx + 2, gy + 2, gw - 4, blindDrop);
        cCtx.fillStyle = 'rgba(18, 25, 36, 0.28)';
        for (let by = gy + 6; by < gy + blindDrop; by += 7) {
          cCtx.fillRect(gx + 2, by, gw - 4, 2);
        }
      }

      // Beleuchtete Büros in Albedo + Emissive-Map (für realistischen Golden-Hour-Kontrast)
      if (isLit) {
        const litTop = gy + blindDrop * 0.55;
        const litH = Math.max(gh * 0.25, gy + gh - litTop);
        const litGrad = cCtx.createLinearGradient(gx, litTop, gx, litTop + litH);
        if (isWarm) {
          litGrad.addColorStop(0, 'rgba(255, 232, 184, 0.62)');
          litGrad.addColorStop(0.6, 'rgba(245, 198, 128, 0.36)');
          litGrad.addColorStop(1, 'rgba(92, 68, 46, 0.22)');
        } else {
          litGrad.addColorStop(0, 'rgba(214, 238, 255, 0.55)');
          litGrad.addColorStop(0.65, 'rgba(155, 200, 235, 0.28)');
          litGrad.addColorStop(1, 'rgba(54, 78, 102, 0.18)');
        }
        cCtx.fillStyle = litGrad;
        cCtx.fillRect(gx + 2, litTop, gw - 4, litH);

        // Emissive-Map: Decken-Lichtbänder & sanfter Raumschein hinter den Jalousien
        const emGrad = eCtx.createLinearGradient(gx, litTop, gx, litTop + litH);
        const strength = 0.45 + rand() * 0.55;
        if (isWarm) {
          emGrad.addColorStop(0, `rgba(255, 218, 152, ${strength})`);
          emGrad.addColorStop(0.35, `rgba(255, 186, 108, ${strength * 0.62})`);
          emGrad.addColorStop(1, `rgba(120, 74, 34, ${strength * 0.18})`);
        } else {
          emGrad.addColorStop(0, `rgba(205, 232, 255, ${strength * 0.85})`);
          emGrad.addColorStop(0.4, `rgba(150, 196, 238, ${strength * 0.48})`);
          emGrad.addColorStop(1, `rgba(60, 88, 118, ${strength * 0.12})`);
        }
        eCtx.fillStyle = emGrad;
        eCtx.fillRect(gx + 3, litTop + 2, gw - 6, litH - 4);

        // Helle Deckenleuchten-Streifen im Büro
        eCtx.fillStyle = isWarm ? 'rgba(255, 246, 224, 0.92)' : 'rgba(232, 246, 255, 0.85)';
        eCtx.fillRect(gx + gw * 0.18, litTop + 4, gw * 0.64, Math.max(3, gh * 0.05));

        // Falls Jalousien halb unten: dunkle Streifen auch in der Emissive-Map maskieren
        if (blindDrop > 0) {
          eCtx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          eCtx.fillRect(gx + 2, gy + 2, gw - 4, blindDrop);
        }
      }

      // Dezente Sprosse / Transom-Linie in jeder Scheibe
      cCtx.fillStyle = 'rgba(12, 18, 28, 0.45)';
      cCtx.fillRect(gx, gy + gh * 0.72, gw, Math.max(2, size / 512));

      // Roughness-Map: Glas extrem glatt (~0.08 = Wert 20), minimale Varianz pro Scheibe
      const paneRough = 18 + Math.floor(rand() * 8);
      rCtx.fillStyle = `rgb(${paneRough},${paneRough},${paneRough})`;
      rCtx.fillRect(gx, gy, gw, gh);
    }
  }

  const configureTex = (canvas, isSRGB) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  };

  return {
    map: configureTex(colorCanvas, true),
    roughnessMap: configureTex(roughCanvas, false),
    emissiveMap: configureTex(emissiveCanvas, true),
  };
}

/**
 * Hilfsfunktion: Wandelt ein Graustufen-Höhenfeld (Canvas) in eine präzise Tangent-Space Normal-Map um.
 */
function heightCanvasToNormalTexture(heightCanvas, strength = 2.2, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);

      let nx = (hL - hR) * strength;
      let ny = (hU - hD) * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Erzeugt hochauflösende Dach-Texturen (Beton, Dachpappe-Bahnen, Fugen & Kies-Struktur)
 * inkl. Normal-Map & Roughness-Map für den kritischen Nahbereich an der Dachkante.
 */
function createRoofDeckTextures() {
  const size = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');

  // Bitumen-/Beton-Grundton
  cCtx.fillStyle = '#53585f';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Dachpappe-Bahnen (Bitumen-Überlappungen mit leichten Teer-Nähten)
  for (let y = 0; y < size; y += 128) {
    cCtx.fillStyle = y % 256 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    cCtx.fillRect(0, y, size, 128);

    // Teer-Naht
    cCtx.fillStyle = '#25282e';
    cCtx.fillRect(0, y, size, 6);
    hCtx.fillStyle = '#a8a8a8';
    hCtx.fillRect(0, y, size, 6);
    // Bitumen-Naht glänzt leicht im Sonnenlicht
    rCtx.fillStyle = '#585858';
    rCtx.fillRect(0, y, size, 6);
  }

  // Querfugen der Betonplatten
  for (let x = 0; x < size; x += 256) {
    cCtx.fillStyle = 'rgba(28, 32, 38, 0.55)';
    cCtx.fillRect(x, 0, 4, size);
    hCtx.fillStyle = '#383838';
    hCtx.fillRect(x, 0, 4, size);
  }

  // Realistische Verwitterungsflecken & leichte Feuchtigkeits-Varianz
  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 65; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pr = 28 + rand() * 85;
    const g = cCtx.createRadialGradient(px, py, 2, px, py, pr);
    const dark = rand() > 0.45;
    g.addColorStop(0, dark ? 'rgba(30, 34, 40, 0.22)' : 'rgba(135, 138, 140, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(px, py, pr, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Feine Mineral-/Beton-Körnung für scharfe Normal-Map im Nahbereich
  for (let i = 0; i < 16000; i++) {
    const gx = Math.floor(rand() * size);
    const gy = Math.floor(rand() * size);
    const sz = rand() > 0.82 ? 3 : 2;
    const bright = rand() > 0.5;
    cCtx.fillStyle = bright ? 'rgba(195, 198, 202, 0.12)' : 'rgba(24, 27, 32, 0.16)';
    cCtx.fillRect(gx, gy, sz, sz);
    hCtx.fillStyle = bright ? '#9e9e9e' : '#646464';
    hCtx.fillRect(gx, gy, sz, sz);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);

  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.9, 3, 3);
  return { map, normalMap, roughnessMap };
}

/**
 * Erzeugt eine realistische Dach-Kies-Textur (Schotterbett entlang der Dachbrüstung) inkl. Normal-Map.
 */
function createRoofGravelTextures() {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');

  cCtx.fillStyle = '#5a5752';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#404040';
  hCtx.fillRect(0, 0, size, size);

  let seed = 31337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const pebbleColors = ['#7f7a72', '#68645e', '#928c82', '#524f4b', '#a39a8e', '#6f6b64'];
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2.2 + rand() * 4.5;
    const ry = 1.8 + rand() * 3.6;
    const rot = rand() * Math.PI;
    cCtx.fillStyle = pebbleColors[Math.floor(rand() * pebbleColors.length)];
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    cCtx.fill();

    const hVal = 135 + Math.floor(rand() * 115);
    hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    hCtx.beginPath();
    hCtx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    hCtx.fill();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 1.5);
  map.anisotropy = 4;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.8, 6, 1.5);
  return { map, normalMap };
}

/**
 * Erzeugt eine realistische Lüftungsgitter-Textur für Dach-Klimageräte (HVAC).
 */
function createVentGrilleTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4e5863';
  ctx.fillRect(0, 0, size, size);

  // Außenrahmen
  ctx.strokeStyle = '#7c8794';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  // Lamellen (Lüftungsschlitze)
  for (let y = 24; y < size - 24; y += 14) {
    ctx.fillStyle = '#141920';
    ctx.fillRect(20, y, size - 40, 7);
    ctx.fillStyle = '#7d8996';
    ctx.fillRect(20, y + 7, size - 40, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Erzeugt verdrillte Stahlseil-Albedo- + Normal-Map (512x512) für physikalisch scharfe Glanzlichter.
 */
function createSteelCableTextures() {
  const size = 512;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');

  cCtx.fillStyle = '#3d4550';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#202020';
  hCtx.fillRect(0, 0, size, size);

  // 6 Hauptlitzen diagonal verdrillt (nahtlos kachelbar)
  const step = size / 8;
  for (let i = -size; i < size * 2; i += step) {
    // Albedo-Verlauf pro Litze
    const grad = cCtx.createLinearGradient(i, 0, i + step, 0);
    grad.addColorStop(0.0, '#2a313a');
    grad.addColorStop(0.25, '#8e9ba9');
    grad.addColorStop(0.5, '#dde5ee');
    grad.addColorStop(0.75, '#7e8a98');
    grad.addColorStop(1.0, '#232931');

    cCtx.strokeStyle = grad;
    cCtx.lineWidth = step * 0.78;
    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i + size, size);
    cCtx.stroke();

    // Feine Einzeldrähte in der Höhenkarte für realistische Normal-Map
    const hGrad = hCtx.createLinearGradient(i, 0, i + step, 0);
    hGrad.addColorStop(0.0, '#101010');
    hGrad.addColorStop(0.5, '#f0f0f0');
    hGrad.addColorStop(1.0, '#101010');

    hCtx.strokeStyle = hGrad;
    hCtx.lineWidth = step * 0.72;
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + size, size);
    hCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(38, 2);
  map.anisotropy = 4;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 3.2, 38, 2);
  return { map, normalMap };
}

/**
 * Erzeugt eine realistische 1024x1024 NYC-Asphaltstraße (Spuren, Zebrastreifen, Gehwege, Abnutzung).
 */
function createManhattanRoadTextures() {
  const size = 1024;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const cCtx = colCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');

  // Verwitterter Manhattan-Asphalt
  cCtx.fillStyle = '#262a31';
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#cfcfcf';
  rCtx.fillRect(0, 0, size, size);

  // Feine Asphalt-Körnung
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    cCtx.fillRect(x, y, 3, 2);
  }

  // Reifenspuren (leicht dunkler & glatter in der Mitte der 4 Fahrspuren)
  [215, 390, 634, 809].forEach((ly) => {
    cCtx.fillStyle = 'rgba(14, 16, 20, 0.25)';
    cCtx.fillRect(0, ly - 32, size, 22);
    cCtx.fillRect(0, ly + 10, size, 22);
    rCtx.fillStyle = '#929292';
    rCtx.fillRect(0, ly - 32, size, 22);
    rCtx.fillRect(0, ly + 10, size, 22);
  });

  // Beton-Gehwege links & rechts mit Plattenfugen
  cCtx.fillStyle = '#6c7077';
  cCtx.fillRect(0, 0, size, 108);
  cCtx.fillRect(0, size - 108, size, 108);

  cCtx.fillStyle = '#9aa0a8';
  cCtx.fillRect(0, 102, size, 10);
  cCtx.fillRect(0, size - 112, size, 10);

  cCtx.strokeStyle = 'rgba(30, 34, 40, 0.45)';
  cCtx.lineWidth = 3;
  for (let x = 0; x < size; x += 64) {
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x, 106);
    cCtx.moveTo(x, size - 106);
    cCtx.lineTo(x, size);
    cCtx.stroke();
  }

  // Doppelte gelbe NYC-Mittellinie
  cCtx.fillStyle = '#f0b418';
  cCtx.fillRect(0, 500, size, 9);
  cCtx.fillRect(0, 516, size, 9);

  // Gestrichelte weiße Fahrspur-Trennlinien
  cCtx.fillStyle = 'rgba(241, 245, 249, 0.84)';
  for (let x = 24; x < size; x += 128) {
    cCtx.fillRect(x, 304, 68, 7);
    cCtx.fillRect(x, 712, 68, 7);
  }

  // Markante weiße Zebrastreifen + Haltelinien (gut sichtbar aus 220 m Höhe!)
  cCtx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  for (let y = 132; y < size - 132; y += 52) {
    cCtx.fillRect(420, y, 108, 30);
  }
  cCtx.fillRect(384, 124, 14, 368);
  cCtx.fillRect(552, 532, 14, 368);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(9, 1);
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(9, 1);

  return { map, roughnessMap };
}

/**
 * Verwitterte gelb-schwarze Sicherheitsstreifen für die Dachkanten-Plattformen.
 */
function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e59f16';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1b1d21';
  for (let x = -64; x < 320; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x + 40, 64);
    ctx.lineTo(x + 24, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

/**
 * Baut einen detaillierten Stahlträger-Spannanker inkl. Sicherheitsgeländer,
 * Verschraubungen, Spannschloss & Kabelkanal an Start- und Zieldachkante.
 */
function createSteelBeamAnchorPlatform(steelMat, darkSteelMat, galvanizedMat, hazardMat, isTarget) {
  const group = new THREE.Group();
  const dir = isTarget ? -1 : 1;

  // Massive verschraubte Stahl-Grundplatte (Riffelblech-Basis)
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 1.75), steelMat);
  plate.position.set(0, 0.04, dir * 0.875);
  plate.receiveShadow = true;
  plate.castShadow = true;
  group.add(plate);

  // Gelb-schwarze Warnkante direkt an der Absturzkante
  const strip = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.088, 0.18), hazardMat);
  strip.position.set(0, 0.044, dir * 0.09);
  strip.receiveShadow = true;
  group.add(strip);

  // Zwei Doppel-T-Stahlträger (I-Beams) als massive Zuganker-Konstruktion
  const webGeo = new THREE.BoxGeometry(0.05, 0.48, 0.72);
  const flangeGeo = new THREE.BoxGeometry(0.18, 0.04, 0.76);
  const boltGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.04, 6);

  [-0.44, 0.44].forEach((sx) => {
    const beam = new THREE.Group();
    const web = new THREE.Mesh(webGeo, darkSteelMat);
    web.position.y = 0.24;
    web.castShadow = true;
    web.receiveShadow = true;
    beam.add(web);

    const topFlange = new THREE.Mesh(flangeGeo, steelMat);
    topFlange.position.y = 0.48;
    topFlange.castShadow = true;
    beam.add(topFlange);

    const botFlange = new THREE.Mesh(flangeGeo, darkSteelMat);
    botFlange.position.y = 0.08;
    botFlange.castShadow = true;
    beam.add(botFlange);

    // Diagonale Zugstrebe nach hinten ins Dach verschraubt
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.05), darkSteelMat);
    strut.position.set(0, 0.28, dir * 0.62);
    strut.rotation.x = dir * 0.42;
    strut.castShadow = true;
    beam.add(strut);

    // Sechskant-Ankerschrauben auf der Grundplatte
    [-0.12, 0.12].forEach((bx) => {
      const bolt = new THREE.Mesh(boltGeo, galvanizedMat);
      bolt.position.set(bx, 0.1, dir * 0.26);
      beam.add(bolt);
    });

    beam.position.set(sx, 0, dir * 0.36);
    group.add(beam);
  });

  // Querachse + schweres Spannschloss (Turnbuckle) & Schäkel fürs Stahlseil
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.02, 14), steelMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 0.11, dir * 0.26);
  axle.castShadow = true;
  group.add(axle);

  const turnbuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.044, 0.42, 12), darkSteelMat);
  turnbuckle.rotation.x = Math.PI / 2;
  turnbuckle.position.set(0, ROPE_ANCHOR_Y + 0.01, dir * 0.15);
  turnbuckle.castShadow = true;
  group.add(turnbuckle);

  // Seitliche Sicherheitsgeländer (Ober-, Mittelholm + Fußleiste)
  const railGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.68, 10);
  const postGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.02, 10);
  const kickGeo = new THREE.BoxGeometry(0.03, 0.12, 1.66);

  [-1.02, 1.02].forEach((rx) => {
    [1.0, 0.56].forEach((ry) => {
      const rail = new THREE.Mesh(railGeo, galvanizedMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(rx, ry, dir * 0.88);
      rail.castShadow = true;
      group.add(rail);
    });

    const kick = new THREE.Mesh(kickGeo, darkSteelMat);
    kick.position.set(rx, 0.14, dir * 0.88);
    kick.castShadow = true;
    group.add(kick);

    [dir * 0.12, dir * 0.88, dir * 1.66].forEach((pz) => {
      const post = new THREE.Mesh(postGeo, darkSteelMat);
      post.position.set(rx, 0.52, pz);
      post.castShadow = true;
      group.add(post);
    });
  });

  // Verzinkte Kabelkanäle auf dem Dach neben dem Spannanker
  const trayGeo = new THREE.BoxGeometry(0.24, 0.07, 4.2);
  const tray = new THREE.Mesh(trayGeo, galvanizedMat);
  tray.position.set(isTarget ? -1.45 : 1.45, 0.045, dir * 2.8);
  tray.castShadow = true;
  tray.receiveShadow = true;
  group.add(tray);

  const conduitGeo = new THREE.CylinderGeometry(0.025, 0.025, 4.4, 8);
  [-0.05, 0.05].forEach((cx) => {
    const pipe = new THREE.Mesh(conduitGeo, steelMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set((isTarget ? -1.45 : 1.45) + cx, 0.09, dir * 2.9);
    pipe.castShadow = true;
    group.add(pipe);
  });

  return group;
}

/**
 * Erzeugt eine realistisch proportionierte, animierbare Möwe/Taube mit zweigliedrigen Flügeln.
 */
function createAnimatedBird() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f6,
    roughness: 0.62,
    metalness: 0.05,
  });
  const mantleMat = new THREE.MeshStandardMaterial({
    color: 0x76899c,
    roughness: 0.58,
    metalness: 0.08,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x1e252e,
    roughness: 0.55,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.38,
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), bodyMat);
  body.scale.set(0.75, 0.68, 2.25);
  root.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bodyMat);
  head.position.set(0, 0.045, 0.25);
  root.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.095, 8), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.036, 0.34);
  root.add(beak);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.19), bodyMat);
  tail.position.set(0, 0.01, -0.28);
  tail.rotation.x = 0.08;
  root.add(tail);

  const buildWing = (side) => {
    const innerPivot = new THREE.Group();
    innerPivot.position.set(side * 0.075, 0.03, 0.04);

    const innerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.022, 0.16), mantleMat);
    innerMesh.position.set(side * 0.145, 0, -0.01);
    innerPivot.add(innerMesh);

    const outerPivot = new THREE.Group();
    outerPivot.position.set(side * 0.29, 0, 0);

    const outerMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.016, 0.12), tipMat);
    outerMesh.position.set(side * 0.14, 0, -0.025);
    outerPivot.add(outerMesh);

    innerPivot.add(outerPivot);
    root.add(innerPivot);
    return { innerPivot, outerPivot };
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);

  root.visible = false;
  return {
    root,
    leftWing,
    rightWing,
    active: false,
    triggered: false,
    elapsed: 0,
    duration: 4.3,
  };
}

/**
 * Erzeugt die fotorealistisch überarbeitete Szene 1:
 * New York City Wolkenkratzer-Schlucht bei Golden Hour (60+ FPS Mobile-VR optimiert).
 */
export function createScene({ renderer, sound }) {
  const scene = new THREE.Scene();

  // Atmosphärischer Golden-Hour-Großstadt-Tiefendunst für die 220 m tiefe Schlucht
  scene.fog = new THREE.FogExp2(0xd6ae90, 0.0022);

  const disposables = [];
  const track = (res) => {
    disposables.push(res);
    return res;
  };

  let isDisposed = false;

  // ============================================================================
  // 1. 360°-HDRI (Poly Haven via RGBELoader) + sofortiger 2048x1024 Fallback
  // ============================================================================
  const fallbackPanoTex = track(createProceduralGoldenHourPanorama());
  const pmremInit = new THREE.PMREMGenerator(renderer);
  pmremInit.compileEquirectangularShader();
  let activeEnvRT = pmremInit.fromEquirectangular(fallbackPanoTex);
  pmremInit.dispose();

  scene.environment = activeEnvRT.texture;
  scene.background = fallbackPanoTex;

  const loadCityHDRI = (urlIndex = 0) => {
    if (isDisposed || urlIndex >= HDRI_URLS.length) return;
    const loader = new RGBELoader();
    loader.setDataType(THREE.HalfFloatType);
    loader.setCrossOrigin('anonymous');
    loader.load(
      HDRI_URLS[urlIndex],
      (hdrTex) => {
        if (isDisposed) {
          hdrTex.dispose();
          return;
        }
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const nextEnvRT = pmrem.fromEquirectangular(hdrTex);
        pmrem.dispose();

        const oldRT = activeEnvRT;
        activeEnvRT = nextEnvRT;
        scene.environment = nextEnvRT.texture;
        scene.background = hdrTex;
        track(hdrTex);
        if (oldRT) oldRT.dispose();
      },
      undefined,
      () => {
        // Nächstes CDN-Preset versuchen oder still beim prozeduralen 360°-Panorama bleiben
        loadCityHDRI(urlIndex + 1);
      }
    );
  };
  loadCityHDRI(0);

  // ============================================================================
  // 2. Golden-Hour-Beleuchtung & scharfe Dach-Schlagschatten (PCFSoftShadowMap)
  // ============================================================================
  const hemiLight = new THREE.HemisphereLight(0xa3ceff, 0x4a3528, 0.88);
  scene.add(hemiLight);

  // Tiefstehende Nachmittagssonne (warmer Goldton -> lange Schlagschatten auf beiden Dächern)
  const sunLight = new THREE.DirectionalLight(0xffc987, 3.25);
  sunLight.position.set(-42, 23, 18);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 95;
  sunLight.shadow.camera.left = -16;
  sunLight.shadow.camera.right = 16;
  sunLight.shadow.camera.top = 16;
  sunLight.shadow.camera.bottom = -22;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.025;
  sunLight.target.position.set(0, 0, -4);
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Kühles Gegenlicht aus dem offenen Himmel
  const skyRimLight = new THREE.DirectionalLight(0x88bfff, 0.55);
  skyRimLight.position.set(55, 38, -65);
  scene.add(skyRimLight);

  // ============================================================================
  // 3. Einmalig generierte 2048x2048 Glasfassaden-, Dach-, Kabel- & Straßen-Texturen
  // ============================================================================
  const facadeSteelTex = createPhotorealFacadeTextures('midtownSteel', 2048);
  const facadeEmeraldTex = createPhotorealFacadeTextures('hudsonEmerald', 2048);
  const facadeArtDecoTex = createPhotorealFacadeTextures('artDecoLimestone', 1024);
  [facadeSteelTex, facadeEmeraldTex, facadeArtDecoTex].forEach((set) => {
    track(set.map);
    track(set.roughnessMap);
    track(set.emissiveMap);
  });

  // Fotorealistisches MeshPhysicalMaterial für die 2 Haupttürme + 8 direkte Nachbarn
  const makePhysicalFacadeMat = (texSet, repX, repY, { metalness = 0.9, clearcoat = 1.0, envInt = 1.8 } = {}) => {
    const map = texSet.map.clone();
    map.needsUpdate = true;
    map.repeat.set(repX, repY);
    const rMap = texSet.roughnessMap.clone();
    rMap.needsUpdate = true;
    rMap.repeat.set(repX, repY);
    const eMap = texSet.emissiveMap.clone();
    eMap.needsUpdate = true;
    eMap.repeat.set(repX, repY);
    track(map);
    track(rMap);
    track(eMap);

    // Hinweis: Glasflächen sind in rMap mit ~0.08 (Wert 20/255) kodiert, Rahmen mit ~0.68.
    // Dadurch ergeben sich exakt roughness ~0.08 auf den Scheiben und matte Aluminium-Rahmen.
    return track(
      new THREE.MeshPhysicalMaterial({
        map,
        roughnessMap: rMap,
        roughness: 1.0,
        metalness,
        clearcoat,
        clearcoatRoughness: 0.08,
        clearcoatRoughnessMap: rMap,
        envMapIntensity: envInt,
        emissive: new THREE.Color(0xffe1b8),
        emissiveMap: eMap,
        emissiveIntensity: 0.72,
      })
    );
  };

  // Performance-optimiertes MeshStandardMaterial für die fernen Hintergrund-Wolkenkratzer
  const makeDistantFacadeMat = (texSet, repX, repY) => {
    const map = texSet.map.clone();
    map.needsUpdate = true;
    map.repeat.set(repX, repY);
    const rMap = texSet.roughnessMap.clone();
    rMap.needsUpdate = true;
    rMap.repeat.set(repX, repY);
    const eMap = texSet.emissiveMap.clone();
    eMap.needsUpdate = true;
    eMap.repeat.set(repX, repY);
    track(map);
    track(rMap);
    track(eMap);

    return track(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap: rMap,
        roughness: 1.0,
        metalness: 0.85,
        envMapIntensity: 1.45,
        emissive: new THREE.Color(0xffdfb0),
        emissiveMap: eMap,
        emissiveIntensity: 0.55,
      })
    );
  };

  // Dach-Nahbereich-Materialien
  const roofDeckTex = createRoofDeckTextures();
  track(roofDeckTex.map);
  track(roofDeckTex.normalMap);
  track(roofDeckTex.roughnessMap);

  const roofDeckMat = track(
    new THREE.MeshStandardMaterial({
      map: roofDeckTex.map,
      normalMap: roofDeckTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: roofDeckTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.08,
    })
  );

  const gravelTex = createRoofGravelTextures();
  track(gravelTex.map);
  track(gravelTex.normalMap);
  const gravelMat = track(
    new THREE.MeshStandardMaterial({
      map: gravelTex.map,
      normalMap: gravelTex.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.94,
      metalness: 0.02,
    })
  );

  const ventGrilleTex = track(createVentGrilleTexture());
  const ventGrilleMat = track(
    new THREE.MeshStandardMaterial({
      map: ventGrilleTex,
      roughness: 0.55,
      metalness: 0.65,
    })
  );

  const parapetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x484f59,
      roughness: 0.78,
      metalness: 0.18,
    })
  );

  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaab5c2,
      roughness: 0.28,
      metalness: 0.9,
      envMapIntensity: 1.5,
    })
  );

  const darkSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262f3b,
      roughness: 0.44,
      metalness: 0.84,
      envMapIntensity: 1.3,
    })
  );

  const galvanizedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4ae,
      roughness: 0.38,
      metalness: 0.82,
      envMapIntensity: 1.35,
    })
  );

  const hazardTex = track(createHazardStripeTexture());
  const hazardMat = track(
    new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.6,
      metalness: 0.14,
    })
  );

  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  const beaconMeshes = [];

  // Sammelliste für InstancedMesh-Fassaden-Lisenen/Stahlrippen (1 Draw Call für alle Türme!)
  const finMatrices = [];
  const finHelper = new THREE.Object3D();
  const pushFacadeFins = (cx, cz, w, d, bottomY, height, countPerSide) => {
    const midY = bottomY + height / 2;
    for (let i = 0; i <= countPerSide; i++) {
      const f = i / countPerSide - 0.5;
      // Nord- & Süd-Fassade
      [-1, 1].forEach((sideZ) => {
        finHelper.position.set(cx + f * (w - 0.4), midY, cz + sideZ * (d / 2 + 0.08));
        finHelper.rotation.set(0, 0, 0);
        finHelper.scale.set(0.22, height, 0.22);
        finHelper.updateMatrix();
        finMatrices.push(finHelper.matrix.clone());
      });
      // West- & Ost-Fassade
      [-1, 1].forEach((sideX) => {
        finHelper.position.set(cx + sideX * (w / 2 + 0.08), midY, cz + f * (d - 0.4));
        finHelper.rotation.set(0, 0, 0);
        finHelper.scale.set(0.22, height, 0.22);
        finHelper.updateMatrix();
        finMatrices.push(finHelper.matrix.clone());
      });
    }
  };

  // ============================================================================
  // 4. Die zwei Haupt-Wolkenkratzer (Start- & Zieldach, exakt 7,0 m Abstand)
  // ============================================================================
  const buildHeroSkyscraper = ({ zCenter, width, depth, facadeMat, isTarget }) => {
    const group = new THREE.Group();
    const dir = isTarget ? -1 : 1;

    // Mehrteiliges Manhattan-Setback-Volumen:
    // Oberer Schaft (y = 0 bis -32 m), darunter leicht breiterer Hauptkörper bis -220 m
    const upperH = 32;
    const upperBody = new THREE.Mesh(
      track(new THREE.BoxGeometry(width, upperH, depth)),
      facadeMat
    );
    upperBody.position.set(0, -upperH / 2, zCenter);
    upperBody.receiveShadow = true;
    group.add(upperBody);

    const lowerH = CANYON_DEPTH - upperH;
    const lowerBody = new THREE.Mesh(
      track(new THREE.BoxGeometry(width + 2.6, lowerH, depth + 1.8)),
      facadeMat
    );
    lowerBody.position.set(0, -upperH - lowerH / 2, zCenter + dir * 0.9);
    group.add(lowerBody);

    // Metall-Gesimsband am Rücksprung & an der Dachkrone
    const setbackTrim = new THREE.Mesh(
      track(new THREE.BoxGeometry(width + 3.0, 0.85, depth + 2.2)),
      darkSteelMat
    );
    setbackTrim.position.set(0, -upperH + 0.4, zCenter + dir * 0.9);
    group.add(setbackTrim);

    const roofCornice = new THREE.Mesh(
      track(new THREE.BoxGeometry(width + 0.5, 0.45, depth + 0.5)),
      darkSteelMat
    );
    roofCornice.position.set(0, -0.22, zCenter);
    group.add(roofCornice);

    // Vertikale 3D-Fassadenrippen über InstancedMesh
    pushFacadeFins(0, zCenter, width, depth, -upperH, upperH, 5);

    // Hochauflösende Dachfläche (Beton + Bitumenbahnen)
    const roofDeck = new THREE.Mesh(
      track(new THREE.BoxGeometry(width - 0.5, 0.14, depth - 0.5)),
      roofDeckMat
    );
    roofDeck.position.set(0, -0.05, zCenter);
    roofDeck.receiveShadow = true;
    group.add(roofDeck);

    // Kiesbett-Streifen entlang der seitlichen Brüstungen
    const gravelStripGeo = track(new THREE.BoxGeometry(1.5, 0.06, depth - 1.2));
    [-width / 2 + 1.15, width / 2 - 1.15].forEach((gx) => {
      const strip = new THREE.Mesh(gravelStripGeo, gravelMat);
      strip.position.set(gx, 0.03, zCenter);
      strip.receiveShadow = true;
      group.add(strip);
    });

    // Brüstungsmauern mit Metall-Abdeckblech & 2,2 m Öffnung in der Mitte
    const pH = 0.86;
    const pT = 0.36;
    const halfW = width / 2;
    const halfD = depth / 2;

    const addParapet = (w, d, px, pz) => {
      const wall = new THREE.Mesh(track(new THREE.BoxGeometry(w, pH, d)), parapetMat);
      wall.position.set(px, pH / 2, pz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);

      const cap = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.08, 0.06, d + 0.08)), galvanizedMat);
      cap.position.set(px, pH + 0.03, pz);
      cap.castShadow = true;
      group.add(cap);
    };

    addParapet(pT, depth, -halfW + pT / 2, zCenter);
    addParapet(pT, depth, halfW - pT / 2, zCenter);
    addParapet(width, pT, 0, zCenter + dir * (halfD - pT / 2));

    const frontZ = zCenter - dir * (halfD - pT / 2);
    const segW = (width - 2.3) / 2;
    addParapet(segW, pT, -halfW + segW / 2, frontZ);
    addParapet(segW, pT, halfW - segW / 2, frontZ);

    // Detaillierte Dachaufbauten (HVAC mit Lüftungsgittern, Rohre, Zugangstür, Warnleuchte)
    const hvacZ = zCenter + dir * 4.4;
    const hvacX = isTarget ? -4.3 : 4.3;

    const hvacBox = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 2.0, 3.4)), galvanizedMat);
    hvacBox.position.set(hvacX, 1.0, hvacZ);
    hvacBox.castShadow = true;
    hvacBox.receiveShadow = true;
    group.add(hvacBox);

    // Lüftungsgitter vorn & seitlich am Klimagerät
    const grilleFront = new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 1.35)), ventGrilleMat);
    grilleFront.position.set(hvacX, 1.02, hvacZ - dir * 1.71);
    if (!isTarget) grilleFront.rotation.y = Math.PI;
    group.add(grilleFront);

    // Zwei Ventilator-Trommeln oben auf dem Klimagerät
    [-1.0, 1.0].forEach((fx) => {
      const fanDrum = new THREE.Mesh(track(new THREE.CylinderGeometry(0.65, 0.7, 0.42, 16)), darkSteelMat);
      fanDrum.position.set(hvacX + fx, 2.21, hvacZ);
      fanDrum.castShadow = true;
      group.add(fanDrum);
    });

    // Verzinkter Lüftungskanal entlang des Dachs
    const duct = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.55, 5.2)), galvanizedMat);
    duct.position.set(hvacX - Math.sign(hvacX) * 1.6, 0.42, hvacZ - dir * 2.2);
    duct.castShadow = true;
    duct.receiveShadow = true;
    group.add(duct);

    // Treppenhaus-Dachausstieg auf der gegenüberliegenden Dachseite
    const accessX = -hvacX;
    const bulkhead = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 2.5, 3.8)), parapetMat);
    bulkhead.position.set(accessX, 1.25, hvacZ + dir * 0.5);
    bulkhead.castShadow = true;
    bulkhead.receiveShadow = true;
    group.add(bulkhead);

    const door = new THREE.Mesh(track(new THREE.BoxGeometry(1.05, 2.05, 0.08)), darkSteelMat);
    door.position.set(accessX, 1.02, hvacZ + dir * 0.5 - dir * 1.92);
    group.add(door);

    // Dachantenne mit pulsierender roter Flugwarnleuchte
    const mastX = isTarget ? 6.8 : -6.8;
    const mastZ = zCenter + dir * 6.4;
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.09, 5.2, 8)), steelMat);
    mast.position.set(mastX, 2.6, mastZ);
    mast.castShadow = true;
    group.add(mast);

    const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 10, 8)), beaconMat);
    beacon.position.set(mastX, 5.25, mastZ);
    group.add(beacon);
    beaconMeshes.push(beacon);

    // Ziel-Landemarkierung auf dem gegenüberliegenden Hochhausdach
    if (isTarget) {
      const ring = new THREE.Mesh(
        track(new THREE.RingGeometry(0.95, 1.18, 36)),
        track(
          new THREE.MeshBasicMaterial({
            color: 0x34d399,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
          })
        )
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.035, -ROPE_LENGTH - 1.65);
      group.add(ring);
    }

    scene.add(group);
  };

  const heroStartMat = makePhysicalFacadeMat(facadeSteelTex, 1.8, 18, { metalness: 0.9, clearcoat: 1.0, envInt: 1.8 });
  const heroTargetMat = makePhysicalFacadeMat(facadeEmeraldTex, 1.8, 18, { metalness: 0.9, clearcoat: 1.0, envInt: 1.8 });

  // Start-Wolkenkratzer: Vorderkante exakt bei z = 0
  buildHeroSkyscraper({
    zCenter: 8.0,
    width: 17.0,
    depth: 16.0,
    facadeMat: heroStartMat,
    isTarget: false,
  });

  // Ziel-Wolkenkratzer: Vorderkante exakt bei z = -7,0
  buildHeroSkyscraper({
    zCenter: -ROPE_LENGTH - 8.0,
    width: 17.0,
    depth: 16.0,
    facadeMat: heroTargetMat,
    isTarget: true,
  });

  // Stahlträger-Spannanker-Plattformen an beiden Dachkanten
  const startAnchor = createSteelBeamAnchorPlatform(steelMat, darkSteelMat, galvanizedMat, hazardMat, false);
  startAnchor.position.set(0, 0, 0);
  scene.add(startAnchor);

  const targetAnchor = createSteelBeamAnchorPlatform(steelMat, darkSteelMat, galvanizedMat, hazardMat, true);
  targetAnchor.position.set(0, 0, -ROPE_LENGTH);
  scene.add(targetAnchor);

  // ============================================================================
  // 5. Realistisches 7,0 m Drahtseil (Kettenlinie + verdrillte Normal-Map)
  // ============================================================================
  const cableTex = createSteelCableTextures();
  track(cableTex.map);
  track(cableTex.normalMap);

  const cableMat = track(
    new THREE.MeshStandardMaterial({
      map: cableTex.map,
      normalMap: cableTex.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughness: 0.2,
      metalness: 0.96,
      envMapIntensity: 1.9,
    })
  );

  const ropeSegments = 42;
  const ropeRadial = 12;
  const ropeRadius = 0.024;

  const buildRopeGeometry = () => {
    const geom = new THREE.BufferGeometry();
    const vertCount = (ropeSegments + 1) * (ropeRadial + 1);
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices = [];

    for (let i = 0; i <= ropeSegments; i++) {
      const t = i / ropeSegments;
      for (let j = 0; j <= ropeRadial; j++) {
        const u = j / ropeRadial;
        const idx = i * (ropeRadial + 1) + j;
        uvs[idx * 2] = t;
        uvs[idx * 2 + 1] = u;
      }
    }

    for (let i = 0; i < ropeSegments; i++) {
      for (let j = 0; j < ropeRadial; j++) {
        const a = i * (ropeRadial + 1) + j;
        const b = (i + 1) * (ropeRadial + 1) + j;
        const c = (i + 1) * (ropeRadial + 1) + (j + 1);
        const d = i * (ropeRadial + 1) + (j + 1);
        indices.push(a, d, b, b, d, c);
      }
    }

    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    return geom;
  };

  const ropeGeo = track(buildRopeGeometry());
  const ropeMesh = new THREE.Mesh(ropeGeo, cableMat);
  ropeMesh.castShadow = true;
  ropeMesh.frustumCulled = false;
  scene.add(ropeMesh);

  const getRopePoint = (t, swayX = 0, out = new THREE.Vector3()) => {
    const clamped = Math.max(0, Math.min(1, t));
    const sag = catenarySag(clamped);
    const lateral = swayX * Math.sin(clamped * Math.PI);
    return out.set(lateral, ROPE_ANCHOR_Y - sag, -ROPE_LENGTH * clamped);
  };

  const updateRopeMesh = (swayX) => {
    const pos = ropeGeo.attributes.position.array;
    const norm = ropeGeo.attributes.normal.array;
    for (let i = 0; i <= ropeSegments; i++) {
      const t = i / ropeSegments;
      const sag = catenarySag(t);
      const cx = swayX * Math.sin(t * Math.PI);
      const cy = ROPE_ANCHOR_Y - sag;
      const cz = -ROPE_LENGTH * t;

      for (let j = 0; j <= ropeRadial; j++) {
        const theta = (j / ropeRadial) * Math.PI * 2;
        const nx = Math.cos(theta);
        const ny = Math.sin(theta);
        const idx = (i * (ropeRadial + 1) + j) * 3;
        pos[idx] = cx + nx * ropeRadius;
        pos[idx + 1] = cy + ny * ropeRadius;
        pos[idx + 2] = cz;
        norm[idx] = nx;
        norm[idx + 1] = ny;
        norm[idx + 2] = 0;
      }
    }
    ropeGeo.attributes.position.needsUpdate = true;
    ropeGeo.attributes.normal.needsUpdate = true;
  };
  updateRopeMesh(0);

  // ============================================================================
  // 6. 8 Detaillierte Manhattan-Nachbar-Wolkenkratzer (Setbacks + MeshPhysicalMaterial)
  //    + 18 ferne Skyline-Türme
  // ============================================================================
  const neighborMats = [
    makePhysicalFacadeMat(facadeSteelTex, 2.2, 22, { metalness: 0.9, clearcoat: 1.0, envInt: 1.8 }),
    makePhysicalFacadeMat(facadeEmeraldTex, 2.2, 22, { metalness: 0.9, clearcoat: 1.0, envInt: 1.8 }),
    makePhysicalFacadeMat(facadeArtDecoTex, 2.0, 20, { metalness: 0.55, clearcoat: 0.65, envInt: 1.4 }),
  ];

  const distantMats = [
    makeDistantFacadeMat(facadeSteelTex, 2.6, 26),
    makeDistantFacadeMat(facadeEmeraldTex, 2.6, 26),
    makeDistantFacadeMat(facadeArtDecoTex, 2.2, 24),
  ];

  const unitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const spireGeo = track(new THREE.CylinderGeometry(0.1, 0.72, 28, 8));
  const waterTankGeo = track(new THREE.CylinderGeometry(1.55, 1.55, 3.6, 12));
  const waterRoofGeo = track(new THREE.ConeGeometry(1.72, 1.35, 12));
  const woodTankMat = track(new THREE.MeshStandardMaterial({ color: 0x6f5540, roughness: 0.88 }));

  // Die 8 direkten Nachbar-Wolkenkratzer rund um die Schlucht (mehrteilige Manhattan-Setbacks!)
  const neighborSpecs = [
    // [x, z, baseW, baseD, totalH, matIdx, hasSpire, hasWaterTank]
    [-26, 11, 19, 19, 256, 1, false, true],
    [-25, -18, 18, 20, 278, 2, true, false],
    [-27, -46, 21, 21, 248, 0, false, false],
    [-27, 40, 21, 21, 238, 2, false, true],
    [26, 11, 19, 19, 270, 2, true, false],
    [25, -18, 18, 20, 252, 0, false, true],
    [27, -46, 21, 21, 294, 1, true, false],
    [27, 40, 21, 21, 242, 0, false, false],
  ];

  neighborSpecs.forEach(([x, z, w, d, h, matIdx, hasSpire, hasWaterTank]) => {
    const mat = neighborMats[matIdx];
    const tier1H = h * 0.68;
    const tier2H = h * 0.22;
    const tier3H = h * 0.10;

    // 1. Breiter Haupt-Schaft
    const t1 = new THREE.Mesh(unitBoxGeo, mat);
    t1.scale.set(w, tier1H, d);
    t1.position.set(x, -CANYON_DEPTH + tier1H / 2, z);
    scene.add(t1);

    // 2. Erster Manhattan-Rücksprung (Setback) + Terrassenband
    const t2W = w * 0.82;
    const t2D = d * 0.82;
    const t2 = new THREE.Mesh(unitBoxGeo, mat);
    t2.scale.set(t2W, tier2H, t2D);
    t2.position.set(x, -CANYON_DEPTH + tier1H + tier2H / 2, z);
    scene.add(t2);

    const ledge1 = new THREE.Mesh(unitBoxGeo, darkSteelMat);
    ledge1.scale.set(w + 0.5, 0.9, d + 0.5);
    ledge1.position.set(x, -CANYON_DEPTH + tier1H, z);
    scene.add(ledge1);

    // 3. Oberer Glas-Turmabschluss (Crown) + Technik-Penthouse
    const t3W = w * 0.62;
    const t3D = d * 0.62;
    const t3 = new THREE.Mesh(unitBoxGeo, mat);
    t3.scale.set(t3W, tier3H, t3D);
    t3.position.set(x, -CANYON_DEPTH + tier1H + tier2H + tier3H / 2, z);
    scene.add(t3);

    const topY = -CANYON_DEPTH + h;
    const cornice = new THREE.Mesh(unitBoxGeo, darkSteelMat);
    cornice.scale.set(t3W + 0.6, 0.75, t3D + 0.6);
    cornice.position.set(x, topY, z);
    scene.add(cornice);

    // Technik-Dachaufbau (HVAC-Screen)
    const mech = new THREE.Mesh(unitBoxGeo, parapetMat);
    mech.scale.set(t3W * 0.58, 4.4, t3D * 0.58);
    mech.position.set(x, topY + 2.2, z);
    scene.add(mech);

    // Fassaden-Lisenen über InstancedMesh für 3D-Plastizität im Golden-Hour-Streiflicht
    pushFacadeFins(x, z, t2W, t2D, -CANYON_DEPTH + tier1H, tier2H, 3);

    // Klassischer NYC-Holz-Wasserturm auf ausgewählten Nachbardächern
    if (hasWaterTank) {
      const tank = new THREE.Mesh(waterTankGeo, woodTankMat);
      tank.position.set(x + t3W * 0.22, topY + 3.2, z - t3D * 0.18);
      scene.add(tank);
      const tRoof = new THREE.Mesh(waterRoofGeo, darkSteelMat);
      tRoof.position.set(x + t3W * 0.22, topY + 5.65, z - t3D * 0.18);
      scene.add(tRoof);
    }

    // Art-Deco-Spitze / Antenne + Warnleuchte
    if (hasSpire) {
      const spire = new THREE.Mesh(spireGeo, steelMat);
      spire.position.set(x, topY + 4.4 + 14, z);
      scene.add(spire);

      const bLight = new THREE.Mesh(track(new THREE.SphereGeometry(0.46, 8, 6)), beaconMat);
      bLight.position.set(x, topY + 4.4 + 28.3, z);
      scene.add(bLight);
      beaconMeshes.push(bLight);
    }
  });

  // Alle Fassaden-Stahlrippen in einem einzigen InstancedMesh bündeln (1 Draw Call!)
  const finsInstanced = new THREE.InstancedMesh(unitBoxGeo, darkSteelMat, finMatrices.length);
  finMatrices.forEach((m, idx) => finsInstanced.setMatrixAt(idx, m));
  finsInstanced.instanceMatrix.needsUpdate = true;
  scene.add(finsInstanced);

  // 18 ferne Skyline-Türme für gewaltige Tiefe (Standard-Material = ultraleicht)
  const distantSpecs = [
    [-58, 10, 24, 24, 298, 0, true],
    [-56, -24, 22, 22, 225, 1, false],
    [-58, -56, 26, 24, 322, 2, true],
    [-60, 46, 25, 25, 268, 1, false],
    [-95, -18, 30, 30, 342, 0, true],
    [-92, 26, 28, 28, 254, 2, false],
    [58, 10, 24, 24, 236, 1, false],
    [56, -24, 22, 22, 314, 0, true],
    [58, -56, 26, 24, 262, 2, false],
    [60, 46, 25, 25, 280, 1, false],
    [95, -16, 30, 30, 336, 2, true],
    [92, 28, 28, 28, 250, 0, false],
    [0, -52, 22, 20, 308, 0, true],
    [-18, -82, 26, 24, 358, 1, true],
    [22, -86, 26, 24, 324, 2, false],
    [0, -118, 30, 28, 392, 0, true], // Supertall-Nadel am Horizont
    [0, 48, 22, 20, 272, 1, false],
    [-24, 82, 26, 24, 302, 2, false],
  ];

  distantSpecs.forEach(([x, z, w, d, h, matIdx, hasSpire]) => {
    const b = new THREE.Mesh(unitBoxGeo, distantMats[matIdx]);
    b.scale.set(w, h, d);
    b.position.set(x, -CANYON_DEPTH + h / 2, z);
    scene.add(b);

    const crownH = 12 + (h % 9);
    const crown = new THREE.Mesh(unitBoxGeo, distantMats[matIdx]);
    crown.scale.set(w * 0.66, crownH, d * 0.66);
    crown.position.set(x, -CANYON_DEPTH + h + crownH / 2, z);
    scene.add(crown);

    if (hasSpire) {
      const spire = new THREE.Mesh(spireGeo, steelMat);
      spire.position.set(x, -CANYON_DEPTH + h + crownH + 14, z);
      scene.add(spire);
    }
  });

  // ============================================================================
  // 7. Lebendige Straßenschlucht 220 m tiefer (Asphalt, Zebrastreifen, Laternen, 72 Fahrzeuge)
  // ============================================================================
  const groundBase = new THREE.Mesh(
    track(new THREE.PlaneGeometry(460, 460)),
    track(new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.96 }))
  );
  groundBase.rotation.x = -Math.PI / 2;
  groundBase.position.y = -CANYON_DEPTH - 0.16;
  scene.add(groundBase);

  const roadTex = createManhattanRoadTextures();
  track(roadTex.map);
  track(roadTex.roughnessMap);

  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: roadTex.map,
      roughnessMap: roadTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
    })
  );

  // Haupt-Avenue direkt unterhalb des Stahlseils (z = -3,5 m)
  const mainAvenue = new THREE.Mesh(track(new THREE.PlaneGeometry(250, 19)), roadMat);
  mainAvenue.rotation.x = -Math.PI / 2;
  mainAvenue.position.set(0, -CANYON_DEPTH, -ROPE_LENGTH / 2);
  scene.add(mainAvenue);

  // Querstraßen für authentisches Manhattan-Gitter
  [-13.5, 13.5].forEach((cx) => {
    const cross = new THREE.Mesh(track(new THREE.PlaneGeometry(210, 12)), roadMat);
    cross.rotation.x = -Math.PI / 2;
    cross.rotation.z = Math.PI / 2;
    cross.position.set(cx, -CANYON_DEPTH - 0.04, -3.5);
    scene.add(cross);
  });

  // Straßenlaternen entlang der Gehwege (InstancedMesh = 2 Draw Calls!)
  const lampCount = 44;
  const lampPoleMesh = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.12, 0.16, 6.4, 6)),
    darkSteelMat,
    lampCount
  );
  const lampBulbMesh = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.38, 8, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xffd993 })),
    lampCount
  );

  const dummy = new THREE.Object3D();
  let lampIdx = 0;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < lampCount / 2; i++) {
      const lx = -120 + i * 11.4;
      const lz = -ROPE_LENGTH / 2 + side * 8.2;
      dummy.position.set(lx, -CANYON_DEPTH + 3.2, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPoleMesh.setMatrixAt(lampIdx, dummy.matrix);

      dummy.position.set(lx, -CANYON_DEPTH + 6.5, lz - side * 0.55);
      dummy.updateMatrix();
      lampBulbMesh.setMatrixAt(lampIdx, dummy.matrix);
      lampIdx++;
    }
  }
  lampPoleMesh.instanceMatrix.needsUpdate = true;
  lampBulbMesh.instanceMatrix.needsUpdate = true;
  scene.add(lampPoleMesh, lampBulbMesh);

  // 72 animierte Fahrzeuge (gelbe NYC-Taxis, Limousinen, Lieferwagen) über InstancedMesh
  const carCount = 72;
  const carBodyGeo = track(new THREE.BoxGeometry(4.4, 1.08, 1.98));
  const carCabinGeo = track(new THREE.BoxGeometry(2.25, 0.74, 1.68));
  const carLightGeo = track(new THREE.BoxGeometry(0.18, 0.3, 1.54));

  const carBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.45,
    })
  );
  const carCabinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2433,
      roughness: 0.12,
      metalness: 0.88,
    })
  );
  const headlightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff6d6 }));
  const taillightMat = track(new THREE.MeshBasicMaterial({ color: 0xff2626 }));

  const carBodies = new THREE.InstancedMesh(carBodyGeo, carBodyMat, carCount);
  const carCabins = new THREE.InstancedMesh(carCabinGeo, carCabinMat, carCount);
  const carHeadlights = new THREE.InstancedMesh(carLightGeo, headlightMat, carCount);
  const carTaillights = new THREE.InstancedMesh(carLightGeo, taillightMat, carCount);

  const carColors = [
    0xf5b800, // Gelbes NYC-Taxi
    0xf5b800,
    0xf5b800,
    0xfacc15, // Helles NYC-Taxi
    0x181f2a, // Schwarze Limousine
    0xdce2e8, // Weißer Lieferwagen / Limousine
    0x334155, // Dunkelblaue Limousine
    0x881d22, // Dunkelrot
    0x64748b, // Silber-Grau
  ];

  const lanes = [
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 - 4.4, dir: 1, min: -122, max: 122 },
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 - 1.65, dir: 1, min: -122, max: 122 },
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 + 1.65, dir: -1, min: -122, max: 122 },
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 + 4.4, dir: -1, min: -122, max: 122 },
    { axis: 'z', lanePos: -15.3, dir: 1, min: -100, max: 100 },
    { axis: 'z', lanePos: -11.7, dir: -1, min: -100, max: 100 },
    { axis: 'z', lanePos: 11.7, dir: 1, min: -100, max: 100 },
    { axis: 'z', lanePos: 15.3, dir: -1, min: -100, max: 100 },
  ];

  const vehicles = [];
  const tempColor = new THREE.Color();

  for (let i = 0; i < carCount; i++) {
    // 48 Fahrzeuge direkt auf der Haupt-Avenue unter dem Seil, 24 auf den Querstraßen
    const laneIdx = i < 48 ? i % 4 : 4 + (i % 4);
    const lane = lanes[laneIdx];
    const span = lane.max - lane.min;
    const pos = lane.min + ((i * 31.3) % span);
    const speed = 9.0 + (i % 7) * 1.45;
    const isVan = i % 7 === 0;
    const scaleLen = isVan ? 1.38 : 1.0;
    const scaleH = isVan ? 1.42 : 1.0;

    vehicles.push({ lane, pos, speed, scaleLen, scaleH, isVan });

    tempColor.setHex(isVan ? 0xe5e7eb : carColors[i % carColors.length]);
    carBodies.setColorAt(i, tempColor);
  }
  if (carBodies.instanceColor) carBodies.instanceColor.needsUpdate = true;

  const updateTraffic = (dt) => {
    const roadY = -CANYON_DEPTH + 0.56;
    for (let i = 0; i < carCount; i++) {
      const v = vehicles[i];
      v.pos += v.lane.dir * v.speed * dt;
      if (v.lane.dir > 0 && v.pos > v.lane.max) v.pos = v.lane.min;
      if (v.lane.dir < 0 && v.pos < v.lane.min) v.pos = v.lane.max;

      const isX = v.lane.axis === 'x';
      const x = isX ? v.pos : v.lane.lanePos;
      const z = isX ? v.lane.lanePos : v.pos;
      const yaw = isX ? (v.lane.dir > 0 ? 0 : Math.PI) : (v.lane.dir > 0 ? -Math.PI / 2 : Math.PI / 2);

      // Karosserie
      dummy.position.set(x, roadY + (v.scaleH - 1) * 0.45, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(v.scaleLen, v.scaleH, 1);
      dummy.updateMatrix();
      carBodies.setMatrixAt(i, dummy.matrix);

      // Kabine (bei Lieferwagen flacher auf dem Dach)
      dummy.position.set(x, roadY + (v.isVan ? 1.25 : 0.84), z);
      dummy.scale.set(v.isVan ? 0.65 : 0.96, v.isVan ? 0.5 : 1, 1);
      dummy.updateMatrix();
      carCabins.setMatrixAt(i, dummy.matrix);

      // Scheinwerfer & Rücklichter
      const frontOff = 2.22 * v.scaleLen;
      const dx = isX ? v.lane.dir * frontOff : 0;
      const dz = isX ? 0 : v.lane.dir * frontOff;

      dummy.position.set(x + dx, roadY + 0.05, z + dz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carHeadlights.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x - dx, roadY + 0.09, z - dz);
      dummy.updateMatrix();
      carTaillights.setMatrixAt(i, dummy.matrix);
    }

    carBodies.instanceMatrix.needsUpdate = true;
    carCabins.instanceMatrix.needsUpdate = true;
    carHeadlights.instanceMatrix.needsUpdate = true;
    carTaillights.instanceMatrix.needsUpdate = true;
  };

  updateTraffic(0);
  scene.add(carBodies, carCabins, carHeadlights, carTaillights);

  // ============================================================================
  // 8. Mittelpunkt-Event: Animierte Möwe/Taube bei Schritt 5 (3,5 m)
  // ============================================================================
  const bird = createAnimatedBird();
  scene.add(bird.root);

  const birdCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-11.5, 0.9, -7.2),
    new THREE.Vector3(-4.2, 1.55, -6.1),
    new THREE.Vector3(0.0, 1.95, -5.85), // ~2,35 m direkt vor dem Spieler
    new THREE.Vector3(4.5, 2.25, -6.4),
    new THREE.Vector3(12.5, 3.1, -8.5),
  ]);
  const birdPos = new THREE.Vector3();
  const birdLook = new THREE.Vector3();

  const triggerBird = () => {
    if (bird.triggered) return;
    bird.triggered = true;
    bird.active = true;
    bird.elapsed = 0;
    bird.root.visible = true;
    sound?.playBirdFlyby(bird.duration);
  };

  const updateBird = (dt) => {
    if (!bird.active) return;
    bird.elapsed += dt;
    const t = bird.elapsed / bird.duration;
    if (t >= 1) {
      bird.active = false;
      bird.root.visible = false;
      return;
    }

    birdCurve.getPointAt(t, birdPos);
    birdCurve.getPointAt(Math.min(0.999, t + 0.02), birdLook);
    bird.root.position.copy(birdPos);
    bird.root.lookAt(birdLook);

    const isGliding = t > 0.44 && t < 0.62;
    const flapFreq = 6.8;
    const phase = bird.elapsed * flapFreq * Math.PI * 2;
    const flapAmp = isGliding ? 0.1 : 0.62;
    const innerAngle = isGliding ? 0.14 : Math.sin(phase) * flapAmp + 0.08;
    const outerAngle = isGliding ? -0.06 : Math.sin(phase - 0.65) * 0.48;

    bird.leftWing.innerPivot.rotation.z = -innerAngle;
    bird.leftWing.outerPivot.rotation.z = -outerAngle;
    bird.rightWing.innerPivot.rotation.z = innerAngle;
    bird.rightWing.outerPivot.rotation.z = outerAngle;

    bird.root.position.y += isGliding ? 0 : -Math.sin(phase) * 0.035;
    bird.root.rotateZ(Math.sin(t * Math.PI) * -0.22);
  };

  let lastRopeSway = 999;

  return {
    scene,
    ropeLength: ROPE_LENGTH,
    totalSteps: TOTAL_STEPS,
    getRopePoint,

    update(dt, elapsed, state) {
      const swayX = state.swayX || 0;
      if (Math.abs(swayX - lastRopeSway) > 0.0002) {
        updateRopeMesh(swayX);
        lastRopeSway = swayX;
      }

      updateTraffic(dt);

      const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.4);
      beaconMat.color.setRGB(pulse, 0.08 * pulse, 0.06 * pulse);

      if (!bird.triggered && (state.step >= 5 || state.progress >= 0.48)) {
        triggerBird();
      }
      updateBird(dt);
    },

    reset() {
      bird.active = false;
      bird.triggered = false;
      bird.elapsed = 0;
      bird.root.visible = false;
      updateRopeMesh(0);
      lastRopeSway = 0;
    },

    dispose() {
      isDisposed = true;
      if (activeEnvRT) {
        activeEnvRT.dispose();
        activeEnvRT = null;
      }
      disposables.forEach((res) => {
        if (res && typeof res.dispose === 'function') res.dispose();
      });
    },
  };
}
