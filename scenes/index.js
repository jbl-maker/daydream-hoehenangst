/**
 * Modulares Szenen-Register für die Startseite.
 * Neue Trainingsumgebungen können einfach als weiteres Objekt ergänzt
 * und per dynamischem import() nachgeladen werden.
 */

function drawNycThumbnail(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Himmel-Verlauf (Nachmittagssonne über Manhattan)
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1e4e8c');
  sky.addColorStop(0.5, '#68a7db');
  sky.addColorStop(0.82, '#e8c49b');
  sky.addColorStop(1, '#1a273d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sonne & Wolken
  const sun = ctx.createRadialGradient(w * 0.62, h * 0.25, 4, w * 0.62, h * 0.25, w * 0.28);
  sun.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
  sun.addColorStop(0.3, 'rgba(255, 224, 165, 0.35)');
  sun.addColorStop(1, 'rgba(255, 224, 165, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Hintergrund-Skyline
  const bgTowers = [
    [0.24, 0.34, 0.08], [0.33, 0.26, 0.09], [0.44, 0.19, 0.07],
    [0.52, 0.31, 0.08], [0.61, 0.28, 0.09], [0.71, 0.36, 0.08],
  ];
  bgTowers.forEach(([x, y, bw], i) => {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(38, 66, 102, 0.72)' : 'rgba(54, 88, 128, 0.68)';
    ctx.fillRect(x * w, y * h, bw * w, h - y * h);
  });

  // Tiefe Häuserschlucht / Straße ganz unten
  const canyon = ctx.createLinearGradient(0, h * 0.62, 0, h);
  canyon.addColorStop(0, 'rgba(20, 32, 54, 0)');
  canyon.addColorStop(0.55, 'rgba(12, 20, 35, 0.85)');
  canyon.addColorStop(1, '#090f1b');
  ctx.fillStyle = canyon;
  ctx.fillRect(w * 0.22, h * 0.55, w * 0.56, h * 0.45);

  // Winzige gelbe NYC-Taxis unten in der Schlucht
  const taxis = [
    [0.44, 0.86], [0.49, 0.91], [0.54, 0.84], [0.47, 0.95], [0.52, 0.89],
  ];
  taxis.forEach(([tx, ty]) => {
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(tx * w, ty * h, 6, 3);
  });

  // Linker & rechter Haupt-Wolkenkratzer mit Glasraster
  const drawHeroTower = (x, y, bw, bh, tint) => {
    const grad = ctx.createLinearGradient(x, y, x + bw, y + bh);
    grad.addColorStop(0, tint[0]);
    grad.addColorStop(1, tint[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, bw, bh);

    // Glas-Reflexionsstreifen
    ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
    for (let gy = y + 6; gy < h; gy += 10) {
      for (let gx = x + 5; gx < x + bw - 6; gx += 12) {
        ctx.fillRect(gx, gy, 7, 5);
      }
    }
    // Dachkante
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x, y, bw, 4);
  };

  drawHeroTower(0, h * 0.44, w * 0.25, h * 0.56, ['#27496d', '#0f2036']);
  drawHeroTower(w * 0.75, h * 0.42, w * 0.25, h * 0.58, ['#335d82', '#12243b']);

  // Leicht durchhängendes Stahlseil dazwischen
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h * 0.46);
  ctx.quadraticCurveTo(w * 0.5, h * 0.53, w * 0.75, h * 0.44);
  ctx.stroke();

  // Silhouette einer Möwe/Taube in der Mitte
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.46, h * 0.35);
  ctx.quadraticCurveTo(w * 0.485, h * 0.31, w * 0.505, h * 0.345);
  ctx.quadraticCurveTo(w * 0.525, h * 0.31, w * 0.55, h * 0.35);
  ctx.stroke();
}

function drawAlpineThumbnail(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1e3a5f');
  sky.addColorStop(0.55, '#7cb4d8');
  sky.addColorStop(1, '#dcebf7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Ferne Alpengipfel
  ctx.fillStyle = '#6b8ba4';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.75);
  ctx.lineTo(w * 0.28, h * 0.28);
  ctx.lineTo(w * 0.46, h * 0.52);
  ctx.lineTo(w * 0.7, h * 0.22);
  ctx.lineTo(w, h * 0.65);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Schneekappen
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.beginPath();
  ctx.moveTo(w * 0.28, h * 0.28);
  ctx.lineTo(w * 0.22, h * 0.41);
  ctx.lineTo(w * 0.28, h * 0.38);
  ctx.lineTo(w * 0.34, h * 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(w * 0.7, h * 0.22);
  ctx.lineTo(w * 0.63, h * 0.38);
  ctx.lineTo(w * 0.71, h * 0.34);
  ctx.lineTo(w * 0.78, h * 0.39);
  ctx.closePath();
  ctx.fill();

  // Nebel in der Schlucht
  const mist = ctx.createLinearGradient(0, h * 0.62, 0, h);
  mist.addColorStop(0, 'rgba(226, 238, 248, 0)');
  mist.addColorStop(1, 'rgba(226, 238, 248, 0.75)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, h * 0.6, w, h * 0.4);

  // Felsvorsprünge links & rechts
  ctx.fillStyle = '#243447';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.48);
  ctx.lineTo(w * 0.24, h * 0.54);
  ctx.lineTo(w * 0.16, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(w, h * 0.46);
  ctx.lineTo(w * 0.76, h * 0.53);
  ctx.lineTo(w * 0.84, h);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Stahlseil über die Schlucht
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(w * 0.23, h * 0.54);
  ctx.quadraticCurveTo(w * 0.5, h * 0.61, w * 0.77, h * 0.53);
  ctx.stroke();
}

function drawGymThumbnail(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Helle Trainingshalle
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#334155');
  bg.addColorStop(0.58, '#475569');
  bg.addColorStop(0.59, '#b48a60');
  bg.addColorStop(1, '#8c6540');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Deckenleuchten
  ctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
  [0.2, 0.5, 0.8].forEach((lx) => {
    ctx.fillRect(w * lx - 22, h * 0.1, 44, 6);
  });

  // Blaue Sicherheitsmatten am Boden
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(w * 0.2, h * 0.74, w * 0.6, h * 0.14);
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(w * 0.2, h * 0.74, w * 0.6, h * 0.14);

  // Zwei Trainingspodeste (3 m Höhe)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(w * 0.08, h * 0.48, w * 0.16, h * 0.38);
  ctx.fillRect(w * 0.76, h * 0.48, w * 0.16, h * 0.38);

  // Übungsseil
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(w * 0.24, h * 0.52);
  ctx.quadraticCurveTo(w * 0.5, h * 0.57, w * 0.76, h * 0.52);
  ctx.stroke();
}

export const SCENES = [
  {
    id: 'nyc',
    title: 'New York Skyline – Hochhaus-Schlucht',
    description: 'Stahlseil zwischen zwei Wolkenkratzern über einer belebten Manhattan-Avenue.',
    distanceLabel: 'Distanz: 10 Schritte (7,0 m)',
    heightLabel: 'Höhe: ca. 220 m',
    available: true,
    badge: 'Aktiv',
    renderThumbnail: drawNycThumbnail,
    loadModule: () => import('./nyc.js'),
  },
  {
    id: 'alpine',
    title: 'Alpenschlucht',
    description: 'Schwebender Übergang zwischen zwei Bergfelsen mit klarer Höhenluft und Talnebel.',
    distanceLabel: 'Distanz: 10 Schritte',
    heightLabel: 'Höhe: ca. 140 m',
    available: false,
    badge: 'Coming Soon',
    renderThumbnail: drawAlpineThumbnail,
    loadModule: null,
  },
  {
    id: 'gym',
    title: 'Trainingshalle (3 m Höhe)',
    description: 'Sanfter Einstieg in sicherer Hallenumgebung mit Weichbodenmatten zur Eingewöhnung.',
    distanceLabel: 'Distanz: 10 Schritte',
    heightLabel: 'Höhe: 3 m',
    available: false,
    badge: 'Coming Soon',
    renderThumbnail: drawGymThumbnail,
    loadModule: null,
  },
];
