import * as THREE from 'three';

const ROPE_LENGTH = 7.0;      // Exakt 10 Schritte * 0,7 m
const TOTAL_STEPS = 10;
const CANYON_DEPTH = 220.0;   // ca. 220 m Tiefe bis zur Straße
const ROPE_ANCHOR_Y = 0.03;   // Seil-Aufhängung knapp über Dachkante
const ROPE_SAG = 0.15;        // Realistischer leichter Durchhang in der Mitte

/**
 * Erzeugt ein prozedurales Equirectangular Himmel-/Stadt-Environment für THREE.PMREMGenerator,
 * damit alle Glasfassaden realistische Himmel-, Wolken- und Hochhaus-Reflexionen erhalten.
 */
function createProceduralSkyCityTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Oberer Bereich: Klarer Manhattan-Nachmittagshimmel mit warmem Horizont
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 265);
  skyGrad.addColorStop(0.0, '#0f3870');
  skyGrad.addColorStop(0.32, '#2d6eb3');
  skyGrad.addColorStop(0.68, '#7eb4e2');
  skyGrad.addColorStop(0.9, '#dce8f5');
  skyGrad.addColorStop(1.0, '#f3d8b8');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 1024, 265);

  // Unterer Bereich: Reflektierte Häuserschlucht & urbane Schatten
  const groundGrad = ctx.createLinearGradient(0, 265, 0, 512);
  groundGrad.addColorStop(0.0, '#4d6078');
  groundGrad.addColorStop(0.25, '#253447');
  groundGrad.addColorStop(0.65, '#131c29');
  groundGrad.addColorStop(1.0, '#0b1019');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, 265, 1024, 247);

  // Helle Nachmittagssonne (erzeugt brillante Spiegelungen auf den Glasfassaden)
  const sunX = 240;
  const sunY = 148;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 155);
  sunGlow.addColorStop(0.0, 'rgba(255, 253, 240, 1.0)');
  sunGlow.addColorStop(0.14, 'rgba(255, 241, 200, 0.85)');
  sunGlow.addColorStop(0.45, 'rgba(255, 224, 175, 0.25)');
  sunGlow.addColorStop(1.0, 'rgba(255, 224, 175, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, 1024, 300);

  // Weiche Cumulus-Wolkenbänder
  const drawCloud = (cx, cy, rx, ry, alpha) => {
    for (let i = 0; i < 6; i++) {
      const ox = (i - 2.5) * rx * 0.36;
      const oy = Math.sin(i * 1.3) * ry * 0.28;
      const r = rx * (0.42 + (i % 3) * 0.14);
      const g = ctx.createRadialGradient(cx + ox, cy + oy, r * 0.1, cx + ox, cy + oy, r);
      g.addColorStop(0, `rgba(255, 252, 248, ${alpha})`);
      g.addColorStop(0.55, `rgba(232, 241, 252, ${alpha * 0.55})`);
      g.addColorStop(1, 'rgba(232, 241, 252, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, r, r * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  drawCloud(150, 118, 80, 26, 0.52);
  drawCloud(410, 96, 110, 30, 0.58);
  drawCloud(680, 126, 95, 25, 0.48);
  drawCloud(890, 104, 85, 24, 0.55);
  drawCloud(530, 168, 120, 22, 0.35);

  // Stadt-Silhouetten am Horizont für glaubwürdige Hochhaus-Spiegelungen in den Scheiben
  for (let x = 0; x < 1024; x += 22) {
    const h = 18 + ((Math.sin(x * 0.09) + 1) * 28) + ((x * 37) % 36);
    const w = 14 + (x % 12);
    ctx.fillStyle = x % 44 === 0 ? 'rgba(56, 78, 106, 0.85)' : 'rgba(34, 49, 71, 0.88)';
    ctx.fillRect(x, 265 - h * 0.45, w, h + 45);
    // Helle Fenster-Reflexpunkte für die Umgebungskarte
    ctx.fillStyle = 'rgba(255, 232, 185, 0.32)';
    for (let wy = 265 - h * 0.38; wy < 310; wy += 8) {
      if (((x + wy) % 16) < 6) {
        ctx.fillRect(x + 3, wy, w - 6, 2.5);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

/**
 * Erzeugt detaillierte Wolkenkratzer-Fassaden-Texturen (Farbe + Roughness-Map),
 * damit Glas hochglänzend reflektiert und Aluminium-Rahmen matt bleiben.
 */
function createFacadeMaterialSet(style) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const palettes = {
    glassBlue: {
      mullion: '#1b2636',
      spandrel: '#25384f',
      glassBase: '#2c5478',
      glassLight: '#4b7ea6',
      interiorWarm: 'rgba(255, 224, 175, 0.26)',
      interiorCool: 'rgba(186, 224, 255, 0.22)',
      cols: 8,
      rows: 12,
    },
    steelEmerald: {
      mullion: '#222b33',
      spandrel: '#364652',
      glassBase: '#224b5c',
      glassLight: '#427b8c',
      interiorWarm: 'rgba(255, 230, 185, 0.22)',
      interiorCool: 'rgba(195, 240, 245, 0.25)',
      cols: 8,
      rows: 10,
    },
    artDecoBronze: {
      mullion: '#8e8474',
      spandrel: '#6d6356',
      glassBase: '#2a3742',
      glassLight: '#495f70',
      interiorWarm: 'rgba(255, 214, 150, 0.30)',
      interiorCool: 'rgba(190, 215, 235, 0.18)',
      cols: 6,
      rows: 10,
    },
  };

  const p = palettes[style] || palettes.glassBlue;

  // Grundfläche = Rahmen (matt)
  cCtx.fillStyle = p.mullion;
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8'; // ~0.78 Roughness für Rahmen/Beton
  rCtx.fillRect(0, 0, size, size);

  const cellW = size / p.cols;
  const cellH = size / p.rows;

  // Deterministischer Pseudo-Zufallsgenerator für natürliche Bürobeleuchtung
  let seed = style.length * 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < p.rows; row++) {
    const y = row * cellH;
    // Geschossdecke / Brüstung (Spandrel)
    cCtx.fillStyle = p.spandrel;
    cCtx.fillRect(0, y, size, cellH * 0.24);
    rCtx.fillStyle = '#8a8a8a';
    rCtx.fillRect(0, y, size, cellH * 0.24);

    for (let col = 0; col < p.cols; col++) {
      const x = col * cellW;
      const padX = style === 'artDecoBronze' ? 7 : 3;
      const glassX = x + padX;
      const glassY = y + cellH * 0.26;
      const glassW = cellW - padX * 2;
      const glassH = cellH * 0.68;

      // Vertikaler Glas-Verlauf
      const gGrad = cCtx.createLinearGradient(glassX, glassY, glassX, glassY + glassH);
      gGrad.addColorStop(0, p.glassLight);
      gGrad.addColorStop(0.55, p.glassBase);
      gGrad.addColorStop(1, '#16283b');
      cCtx.fillStyle = gGrad;
      cCtx.fillRect(glassX, glassY, glassW, glassH);

      // Subtile Innenraum-Beleuchtung & Jalousien
      const r = rand();
      if (r > 0.55) {
        cCtx.fillStyle = r > 0.78 ? p.interiorWarm : p.interiorCool;
        const blindH = glassH * (0.4 + rand() * 0.55);
        cCtx.fillRect(glassX + 2, glassY + glassH - blindH, glassW - 4, blindH);
      }

      // Glas in der Roughness-Map fast spiegelglatt (~0.08 Roughness)
      rCtx.fillStyle = '#141414';
      rCtx.fillRect(glassX, glassY, glassW, glassH);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

/**
 * Erzeugt eine feine gedrehte Drahtseil-Textur für das 7 m Stahlseil.
 */
function createSteelCableTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#6f7c8a';
  ctx.fillRect(0, 0, 256, 256);

  // Diagonale verdrillte Stahl-Litzen
  for (let i = -256; i < 512; i += 16) {
    const grad = ctx.createLinearGradient(i, 0, i + 16, 16);
    grad.addColorStop(0, '#363f4a');
    grad.addColorStop(0.35, '#9eaab8');
    grad.addColorStop(0.55, '#e2e8f0');
    grad.addColorStop(0.8, '#586473');
    grad.addColorStop(1, '#2d3540');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Erzeugt eine realistische Dach-Beton-Textur mit leichter Verwitterung.
 */
function createRoofConcreteTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#5e6670';
  ctx.fillRect(0, 0, 512, 512);

  // Betonplatten-Raster
  ctx.strokeStyle = 'rgba(30, 36, 44, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Feine Körnung
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 151) % 512;
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/**
 * Erzeugt eine mehrspurige NYC-Asphaltstraße inkl. gelber Mittellinie, Spurmarkierungen & Zebrastreifen.
 */
function createRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Dunkler Asphalt
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, 512, 512);

  // Leichte Asphalt-Texturierung
  for (let i = 0; i < 2000; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(x, y, 3, 2);
  }

  // Gehwege oben & unten
  ctx.fillStyle = '#5f656e';
  ctx.fillRect(0, 0, 512, 52);
  ctx.fillRect(0, 460, 512, 52);

  // Bordstein-Kanten
  ctx.fillStyle = '#8b929c';
  ctx.fillRect(0, 50, 512, 5);
  ctx.fillRect(0, 457, 512, 5);

  // Doppelte gelbe NYC-Mittellinie
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 249, 512, 5);
  ctx.fillRect(0, 258, 512, 5);

  // Gestrichelte weiße Fahrspur-Markierungen (4 Spuren)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
  for (let x = 16; x < 512; x += 64) {
    ctx.fillRect(x, 152, 34, 4);
    ctx.fillRect(x, 356, 34, 4);
  }

  // Zebrastreifen (gut sichtbar beim Blick 220 m nach unten!)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
  for (let y = 66; y < 444; y += 26) {
    ctx.fillRect(210, y, 52, 15);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Erzeugt gelb-schwarze Sicherheitsstreifen für die Dachkanten-Spannanker-Plattformen.
 */
function createHazardStripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#18181b';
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
 * Baut eine detaillierte Spannanker-Plattform an einer Dachkante.
 */
function createAnchorPlatform(steelMat, darkSteelMat, hazardMat, isTarget) {
  const group = new THREE.Group();

  // Stahl-Grundplatte (rutschfeste Plattform)
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 1.5), steelMat);
  plate.position.set(0, 0.04, isTarget ? -0.75 : 0.75);
  group.add(plate);

  // Sicherheitskante vorn
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.085, 0.16), hazardMat);
  strip.position.set(0, 0.042, isTarget ? -0.08 : 0.08);
  group.add(strip);

  // Zwei massive Stahl-Spannböcke links & rechts des Seilankers
  const stanchionGeo = new THREE.BoxGeometry(0.11, 0.42, 0.48);
  [-0.36, 0.36].forEach((sx) => {
    const stanchion = new THREE.Mesh(stanchionGeo, darkSteelMat);
    stanchion.position.set(sx, 0.21, isTarget ? -0.26 : 0.26);
    group.add(stanchion);
  });

  // Querachse + Seil-Spannschloss (Turnbuckle)
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.82, 12), steelMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 0.09, isTarget ? -0.22 : 0.22);
  group.add(axle);

  const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.34, 12), darkSteelMat);
  clamp.rotation.x = Math.PI / 2;
  clamp.position.set(0, ROPE_ANCHOR_Y + 0.015, isTarget ? -0.14 : 0.14);
  group.add(clamp);

  // Seitliche niedrige Schutzbügel (lassen Blick aufs Seil völlig frei)
  const railGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8);
  const postGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.92, 8);
  [-0.92, 0.92].forEach((rx) => {
    const rail = new THREE.Mesh(railGeo, steelMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(rx, 0.92, isTarget ? -0.75 : 0.75);
    group.add(rail);

    [isTarget ? -0.12 : 0.12, isTarget ? -1.4 : 1.4].forEach((pz) => {
      const post = new THREE.Mesh(postGeo, darkSteelMat);
      post.position.set(rx, 0.46, pz);
      group.add(post);
    });
  });

  return group;
}

/**
 * Erzeugt eine realistisch proportionierte, animierbare Möwe/Taube mit zweigliedrigen Flügeln.
 */
function createAnimatedBird() {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    roughness: 0.65,
    metalness: 0.05,
  });
  const mantleMat = new THREE.MeshStandardMaterial({
    color: 0x7c8fa3, // typisches Möwen-/Taubengrau auf Rücken & Flügeln
    roughness: 0.6,
    metalness: 0.08,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x1e252e, // dunkle Flügelspitzen
    roughness: 0.55,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
  });

  // Stromlinienförmiger Körper (fliegt Richtung +Z lokal)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), bodyMat);
  body.scale.set(0.75, 0.68, 2.25);
  root.add(body);

  // Kopf
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), bodyMat);
  head.position.set(0, 0.045, 0.25);
  root.add(head);

  // Schnabel
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.095, 8), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.036, 0.34);
  root.add(beak);

  // Aufgefächerter Schwanz
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.19), bodyMat);
  tail.position.set(0, 0.01, -0.28);
  tail.rotation.x = 0.08;
  root.add(tail);

  // Zweigliedrige Flügel (Schulter + äußere Handschwingen)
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
 * Erzeugt Szene 1: New York City Wolkenkratzer-Schlucht (60+ FPS Mobile-VR optimiert).
 */
export function createScene({ renderer, sound }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x9ec0de, 0.0021);

  const disposables = [];
  const track = (res) => {
    disposables.push(res);
    return res;
  };

  // 1. Prozedurales Sky-/City-Environment über THREE.PMREMGenerator
  const skyEnvTex = track(createProceduralSkyCityTexture());
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = track(pmrem.fromEquirectangular(skyEnvTex));
  pmrem.dispose();

  scene.environment = envRT.texture;
  scene.background = skyEnvTex;

  // 2. Beleuchtung (Nachmittagssonne + kühles Himmelslicht + warmer Straßen-Bounce)
  const hemiLight = new THREE.HemisphereLight(0xcbe5ff, 0x2d3c52, 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sunLight.position.set(-55, 95, 40);
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0x8ec5ff, 0.65);
  rimLight.position.set(60, 45, -75);
  scene.add(rimLight);

  // 3. Gemeinsame Materialien & Texturen (geringe Draw Calls, hohe Reflexionsqualität)
  const facadeBlue = createFacadeMaterialSet('glassBlue');
  const facadeEmerald = createFacadeMaterialSet('steelEmerald');
  const facadeBronze = createFacadeMaterialSet('artDecoBronze');
  [facadeBlue, facadeEmerald, facadeBronze].forEach((f) => {
    track(f.map);
    track(f.roughnessMap);
  });

  const makeFacadeMat = (set, repX, repY, metalness = 0.76, envInt = 1.45) => {
    const map = set.map.clone();
    map.needsUpdate = true;
    map.repeat.set(repX, repY);
    const rMap = set.roughnessMap.clone();
    rMap.needsUpdate = true;
    rMap.repeat.set(repX, repY);
    track(map);
    track(rMap);
    return track(
      new THREE.MeshStandardMaterial({
        map,
        roughnessMap: rMap,
        roughness: 1.0,
        metalness,
        envMapIntensity: envInt,
      })
    );
  };

  const roofTex = track(createRoofConcreteTexture());
  const roofMat = track(
    new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.88,
      metalness: 0.08,
    })
  );

  const parapetMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4554,
      roughness: 0.65,
      metalness: 0.35,
    })
  );

  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb0bcc9,
      roughness: 0.3,
      metalness: 0.88,
      envMapIntensity: 1.3,
    })
  );

  const darkSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x26303d,
      roughness: 0.48,
      metalness: 0.78,
    })
  );

  const hazardTex = track(createHazardStripeTexture());
  const hazardMat = track(
    new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.55,
      metalness: 0.15,
    })
  );

  const beaconMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff3b30,
    })
  );
  const beaconMeshes = [];

  // 4. Die zwei Haupt-Wolkenkratzer (Abstand exakt 7,0 m: Startkante z = 0, Zielkante z = -7,0)
  const buildHeroSkyscraper = ({ zCenter, width, depth, facadeMat, isTarget }) => {
    const group = new THREE.Group();

    // Hauptkörper (220 m tief bis zur Straße)
    const bodyGeo = track(new THREE.BoxGeometry(width, CANYON_DEPTH, depth));
    const body = new THREE.Mesh(bodyGeo, facadeMat);
    body.position.set(0, -CANYON_DEPTH / 2, zCenter);
    group.add(body);

    // Dachbelag
    const roofDeck = new THREE.Mesh(track(new THREE.BoxGeometry(width - 0.5, 0.12, depth - 0.5)), roofMat);
    roofDeck.position.set(0, -0.04, zCenter);
    group.add(roofDeck);

    // Brüstungsmauern (mit 2,2 m breiter Öffnung an der Seil-Kante)
    const pH = 0.88;
    const pT = 0.35;
    const halfW = width / 2;
    const halfD = depth / 2;

    // Seitliche Brüstungen
    const sideParaGeo = track(new THREE.BoxGeometry(pT, pH, depth));
    [-halfW + pT / 2, halfW - pT / 2].forEach((px) => {
      const m = new THREE.Mesh(sideParaGeo, parapetMat);
      m.position.set(px, pH / 2, zCenter);
      group.add(m);
    });

    // Rückseitige Brüstung
    const backZ = isTarget ? zCenter - halfD + pT / 2 : zCenter + halfD - pT / 2;
    const backPara = new THREE.Mesh(track(new THREE.BoxGeometry(width, pH, pT)), parapetMat);
    backPara.position.set(0, pH / 2, backZ);
    group.add(backPara);

    // Vordere Brüstung links & rechts neben dem Spannanker (Öffnung = 2,2 m)
    const frontZ = isTarget ? zCenter + halfD - pT / 2 : zCenter - halfD + pT / 2;
    const segW = (width - 2.2) / 2;
    const frontSegGeo = track(new THREE.BoxGeometry(segW, pH, pT));
    [-halfW + segW / 2, halfW - segW / 2].forEach((px) => {
      const m = new THREE.Mesh(frontSegGeo, parapetMat);
      m.position.set(px, pH / 2, frontZ);
      group.add(m);
    });

    // Dachaufbauten (HVAC-Technik, Lüftungsturm, rote Warnleuchten)
    const hvacOffsetZ = isTarget ? zCenter - 4.6 : zCenter + 4.8;
    const hvac = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 2.2, 3.6)), parapetMat);
    hvac.position.set(isTarget ? -4.2 : 4.2, 1.1, hvacOffsetZ);
    group.add(hvac);

    const hvac2 = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 1.4, 2.6)), darkSteelMat);
    hvac2.position.set(isTarget ? 4.6 : -4.6, 0.7, hvacOffsetZ + (isTarget ? -0.4 : 0.4));
    group.add(hvac2);

    // Rote Flugwarnleuchte auf kleiner Dachantenne
    const mastX = isTarget ? 6.5 : -6.5;
    const mastZ = isTarget ? zCenter - 6.2 : zCenter + 6.2;
    const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.08, 4.2, 8)), steelMat);
    mast.position.set(mastX, 2.1, mastZ);
    group.add(mast);

    const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 10, 8)), beaconMat);
    beacon.position.set(mastX, 4.25, mastZ);
    group.add(beacon);
    beaconMeshes.push(beacon);

    // Ziel-Landemarkierung auf dem gegenüberliegenden Dach
    if (isTarget) {
      const ringGeo = track(new THREE.RingGeometry(0.95, 1.18, 32));
      const ringMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.82,
        })
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.03, -ROPE_LENGTH - 1.55);
      group.add(ring);
    }

    scene.add(group);
  };

  // Start-Wolkenkratzer: Vorderkante exakt bei z = 0 (Tiefe 16 m -> Zentrum z = +8)
  buildHeroSkyscraper({
    zCenter: 8.0,
    width: 17.0,
    depth: 16.0,
    facadeMat: makeFacadeMat(facadeBlue, 2.4, 22, 0.78, 1.55),
    isTarget: false,
  });

  // Ziel-Wolkenkratzer: Vorderkante exakt bei z = -7,0 (Tiefe 16 m -> Zentrum z = -15)
  buildHeroSkyscraper({
    zCenter: -ROPE_LENGTH - 8.0,
    width: 17.0,
    depth: 16.0,
    facadeMat: makeFacadeMat(facadeEmerald, 2.4, 22, 0.8, 1.6),
    isTarget: true,
  });

  // Spannanker-Plattformen an beiden Dachkanten
  const startAnchor = createAnchorPlatform(steelMat, darkSteelMat, hazardMat, false);
  startAnchor.position.set(0, 0, 0);
  scene.add(startAnchor);

  const targetAnchor = createAnchorPlatform(steelMat, darkSteelMat, hazardMat, true);
  targetAnchor.position.set(0, 0, -ROPE_LENGTH);
  scene.add(targetAnchor);

  // 5. Realistisches, leicht durchhängendes Stahlseil (7,0 m) mit dynamischem Wackeln
  const cableTex = track(createSteelCableTexture());
  const cableMat = track(
    new THREE.MeshStandardMaterial({
      map: cableTex,
      roughness: 0.28,
      metalness: 0.92,
      envMapIntensity: 1.5,
    })
  );

  const ropeSegments = 36;
  const ropeRadial = 10;
  const ropeRadius = 0.024;

  // Wir bauen eine zylindrische Seil-Geometrie entlang Z, die sich pro Frame flüssig verbiegen lässt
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
  ropeMesh.frustumCulled = false;
  scene.add(ropeMesh);

  const getRopePoint = (t, swayX = 0, out = new THREE.Vector3()) => {
    const clamped = Math.max(0, Math.min(1, t));
    const sag = ROPE_SAG * 4 * clamped * (1 - clamped);
    const lateral = swayX * Math.sin(clamped * Math.PI);
    return out.set(lateral, ROPE_ANCHOR_Y - sag, -ROPE_LENGTH * clamped);
  };

  const updateRopeMesh = (swayX) => {
    const pos = ropeGeo.attributes.position.array;
    const norm = ropeGeo.attributes.normal.array;
    for (let i = 0; i <= ropeSegments; i++) {
      const t = i / ropeSegments;
      const sag = ROPE_SAG * 4 * t * (1 - t);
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

  // 6. Umliegende Wolkenkratzer (tiefe Manhattan-Häuserschlucht)
  const surroundingMats = [
    makeFacadeMat(facadeBlue, 3, 26, 0.78, 1.5),
    makeFacadeMat(facadeEmerald, 3, 24, 0.8, 1.55),
    makeFacadeMat(facadeBronze, 2.5, 22, 0.55, 1.25),
  ];

  // [x, z, w, d, heightAboveStreet, matIndex, hasSpire]
  const skylineSpecs = [
    // Linke Schlucht-Wand (x < -15)
    [-26, 12, 18, 18, 255, 1, false],
    [-25, -18, 17, 19, 275, 2, true],
    [-27, -46, 20, 20, 245, 0, false],
    [-27, 42, 20, 22, 235, 2, false],
    [-56, 8, 22, 22, 290, 0, true],
    [-55, -22, 22, 20, 215, 1, false],
    [-56, -54, 24, 22, 310, 2, true],
    [-58, 44, 24, 24, 260, 1, false],
    [-92, -16, 28, 28, 330, 0, true],
    [-90, 24, 26, 26, 240, 2, false],

    // Rechte Schlucht-Wand (x > +15)
    [26, 12, 18, 18, 268, 2, true],
    [25, -18, 17, 19, 248, 0, false],
    [27, -46, 20, 20, 288, 1, true],
    [27, 42, 20, 22, 240, 0, false],
    [56, 8, 22, 22, 228, 1, false],
    [55, -22, 22, 20, 305, 0, true],
    [56, -54, 24, 22, 252, 2, false],
    [58, 44, 24, 24, 272, 1, false],
    [92, -14, 28, 28, 325, 2, true],
    [90, 26, 26, 26, 245, 0, false],

    // Ferne Skyline vor & hinter den beiden Haupttürmen (frei für klare Tiefensicht!)
    [0, -48, 20, 18, 295, 0, true],
    [-16, -78, 24, 22, 345, 1, true],
    [20, -82, 24, 24, 315, 2, false],
    [0, -112, 28, 26, 375, 0, true], // Supertall-Nadel am Horizont
    [0, 44, 20, 18, 265, 1, false],
    [-22, 76, 24, 22, 290, 2, false],
    [22, 78, 24, 22, 310, 0, true],
  ];

  const unitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const spireGeo = track(new THREE.CylinderGeometry(0.08, 0.65, 24, 6));

  skylineSpecs.forEach(([x, z, w, d, h, matIdx, hasSpire]) => {
    const b = new THREE.Mesh(unitBoxGeo, surroundingMats[matIdx]);
    b.scale.set(w, h, d);
    b.position.set(x, -CANYON_DEPTH + h / 2, z);
    scene.add(b);

    // Gestuftes Penthouse-Dach für typische NYC-Silhouette
    const crownH = 5 + (h % 7);
    const crown = new THREE.Mesh(unitBoxGeo, parapetMat);
    crown.scale.set(w * 0.62, crownH, d * 0.62);
    crown.position.set(x, -CANYON_DEPTH + h + crownH / 2, z);
    scene.add(crown);

    if (hasSpire) {
      const spire = new THREE.Mesh(spireGeo, steelMat);
      spire.position.set(x, -CANYON_DEPTH + h + crownH + 12, z);
      scene.add(spire);

      const bLight = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 8, 6)), beaconMat);
      bLight.position.set(x, -CANYON_DEPTH + h + crownH + 24.2, z);
      scene.add(bLight);
      beaconMeshes.push(bLight);
    }
  });

  // 7. Straßennetz & Straßenlaternen in 220 m Tiefe
  const groundBase = new THREE.Mesh(
    track(new THREE.PlaneGeometry(420, 420)),
    track(new THREE.MeshStandardMaterial({ color: 0x1a1f28, roughness: 0.95 }))
  );
  groundBase.rotation.x = -Math.PI / 2;
  groundBase.position.y = -CANYON_DEPTH - 0.15;
  scene.add(groundBase);

  const roadTex = track(createRoadTexture());
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.85,
      metalness: 0.05,
    })
  );

  // Haupt-Avenue direkt unterhalb der Häuserschlucht (entlang X, z = -3,5)
  const mainAvenue = new THREE.Mesh(track(new THREE.PlaneGeometry(240, 18)), roadMat);
  mainAvenue.rotation.x = -Math.PI / 2;
  mainAvenue.position.set(0, -CANYON_DEPTH, -ROPE_LENGTH / 2);
  scene.add(mainAvenue);

  // Querstraßen links & rechts für realistisches Manhattan-Gitter
  const crossRoadMat = roadMat.clone();
  track(crossRoadMat);
  [-13.5, 13.5].forEach((cx) => {
    const cross = new THREE.Mesh(track(new THREE.PlaneGeometry(200, 11)), crossRoadMat);
    cross.rotation.x = -Math.PI / 2;
    cross.rotation.z = Math.PI / 2;
    cross.position.set(cx, -CANYON_DEPTH - 0.03, -3.5);
    scene.add(cross);
  });

  // Straßenlaternen entlang der Haupt-Avenue (InstancedMesh -> nur 2 Draw Calls!)
  const lampCount = 40;
  const lampPoleMesh = new THREE.InstancedMesh(
    track(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6)),
    darkSteelMat,
    lampCount
  );
  const lampBulbMesh = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(0.36, 8, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xffe4a3 })),
    lampCount
  );

  const dummy = new THREE.Object3D();
  let lampIdx = 0;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < lampCount / 2; i++) {
      const lx = -114 + i * 12;
      const lz = -ROPE_LENGTH / 2 + side * 7.8;
      dummy.position.set(lx, -CANYON_DEPTH + 3.1, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampPoleMesh.setMatrixAt(lampIdx, dummy.matrix);

      dummy.position.set(lx, -CANYON_DEPTH + 6.3, lz - side * 0.5);
      dummy.updateMatrix();
      lampBulbMesh.setMatrixAt(lampIdx, dummy.matrix);
      lampIdx++;
    }
  }
  lampPoleMesh.instanceMatrix.needsUpdate = true;
  lampBulbMesh.instanceMatrix.needsUpdate = true;
  scene.add(lampPoleMesh, lampBulbMesh);

  // 8. Lebendiger Verkehr (84 Autos & gelbe NYC-Taxis via InstancedMesh = 4 Draw Calls!)
  const carCount = 84;
  const carBodyGeo = track(new THREE.BoxGeometry(4.3, 1.05, 1.95));
  const carCabinGeo = track(new THREE.BoxGeometry(2.15, 0.72, 1.65));
  const carLightGeo = track(new THREE.BoxGeometry(0.18, 0.3, 1.52));

  const carBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.4,
    })
  );
  const carCabinMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.15,
      metalness: 0.85,
    })
  );
  const headlightMat = track(new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  const taillightMat = track(new THREE.MeshBasicMaterial({ color: 0xff2a2a }));

  const carBodies = new THREE.InstancedMesh(carBodyGeo, carBodyMat, carCount);
  const carCabins = new THREE.InstancedMesh(carCabinGeo, carCabinMat, carCount);
  const carHeadlights = new THREE.InstancedMesh(carLightGeo, headlightMat, carCount);
  const carTaillights = new THREE.InstancedMesh(carLightGeo, taillightMat, carCount);

  const carColors = [
    0xf5b800, // Gelbes NYC-Taxi
    0xf5b800,
    0xf5b800,
    0xfacc15, // Helles NYC-Taxi
    0x1e293b, // Schwarz/Anthrazit
    0xe2e8f0, // Silber/Weiß
    0x334155, // Dunkelblau
    0x991b1b, // Dunkelrot
    0x64748b, // Grau
  ];

  // Fahrspuren: 4 Haupt-Spuren (entlang X direkt unterm Seil) + 2 Querstraßen-Spuren (entlang Z)
  const lanes = [
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 - 4.3, dir: 1, min: -118, max: 118 },
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 - 1.6, dir: 1, min: -118, max: 118 },
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 + 1.6, dir: -1, min: -118, max: 118 },
    { axis: 'x', lanePos: -ROPE_LENGTH / 2 + 4.3, dir: -1, min: -118, max: 118 },
    { axis: 'z', lanePos: -15.2, dir: 1, min: -96, max: 96 },
    { axis: 'z', lanePos: -11.8, dir: -1, min: -96, max: 96 },
    { axis: 'z', lanePos: 11.8, dir: 1, min: -96, max: 96 },
    { axis: 'z', lanePos: 15.2, dir: -1, min: -96, max: 96 },
  ];

  const vehicles = [];
  const tempColor = new THREE.Color();

  for (let i = 0; i < carCount; i++) {
    // 65 % der Autos auf der Haupt-Avenue direkt unter dem Spieler für maximales Tiefengefühl
    const laneIdx = i < 56 ? i % 4 : 4 + (i % 4);
    const lane = lanes[laneIdx];
    const span = lane.max - lane.min;
    const pos = lane.min + ((i * 29.7) % span);
    const speed = 9.5 + (i % 7) * 1.45;
    const scaleLen = i % 9 === 0 ? 1.32 : 1.0; // gelegentliche Lieferwagen

    vehicles.push({ lane, pos, speed, scaleLen });

    tempColor.setHex(carColors[i % carColors.length]);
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
      dummy.position.set(x, roadY, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(v.scaleLen, 1, 1);
      dummy.updateMatrix();
      carBodies.setMatrixAt(i, dummy.matrix);

      // Kabine
      dummy.position.set(x, roadY + 0.82, z);
      dummy.scale.set(v.scaleLen * 0.96, 1, 1);
      dummy.updateMatrix();
      carCabins.setMatrixAt(i, dummy.matrix);

      // Scheinwerfer (vorn in Fahrtrichtung) & Rücklichter (hinten)
      const frontOff = 2.16 * v.scaleLen;
      const dx = isX ? v.lane.dir * frontOff : 0;
      const dz = isX ? 0 : v.lane.dir * frontOff;

      dummy.position.set(x + dx, roadY + 0.04, z + dz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carHeadlights.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x - dx, roadY + 0.08, z - dz);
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

  // 9. Mittelpunkt-Event: Realistisch animierte Möwe/Taube bei Schritt 5 (3,5 m)
  const bird = createAnimatedBird();
  scene.add(bird.root);

  // Sanfte 3D-Flugkurve ca. 2,3–2,8 m vor dem Spieler bei Schritt 5 (Spieler bei z = -3,5 m)
  const birdCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-11.5, 0.9, -7.2),
    new THREE.Vector3(-4.2, 1.55, -6.1),
    new THREE.Vector3(0.0, 1.95, -5.85), // ~2,35 m direkt vor dem Nutzer!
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

    // Leichte Schräglage in der Kurve + natürlicher Wechsel aus Flügelschlag & Gleitphase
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

    // Sanftes Auf/Ab des Körpers beim Flügelschlag & natürliche Kurven-Schräglage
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
      // Seil-Wackeln nur neu schreiben, wenn es sich relevant verändert
      const swayX = state.swayX || 0;
      if (Math.abs(swayX - lastRopeSway) > 0.0002) {
        updateRopeMesh(swayX);
        lastRopeSway = swayX;
      }

      // Lebendiger Verkehr tief unten in der Straßenschlucht
      updateTraffic(dt);

      // Pulsierende rote Flugwarnleuchten auf den Hochhäusern
      const pulse = 0.55 + 0.45 * Math.sin(elapsed * 2.4);
      beaconMat.color.setRGB(pulse, 0.08 * pulse, 0.06 * pulse);

      // Mittelpunkt-Event (Vogel bei Schritt 5 / 3,5 m)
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
      disposables.forEach((res) => {
        if (res && typeof res.dispose === 'function') res.dispose();
      });
    },
  };
}
