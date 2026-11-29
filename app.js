import * as THREE from 'three';
import { DaydreamController } from './daydream.js';
import { SoundEngine } from './audio.js';
import { SCENES } from './scenes/index.js';

const STEP_LENGTH = 0.7; // 10 Schritte = 7,0 Meter
const TOTAL_STEPS = 10;
const ROPE_LENGTH = STEP_LENGTH * TOTAL_STEPS; // 7,0 m
const LANDING_EXTRA_Z = 0.85; // Sanftes Weitergehen auf die sichere Ziel-Dachplattform

/**
 * Erzeugt eine prozedurale Carbon-/Holz-Textur mit 40-cm-Kalibrierungsmarkierungen
 * für die 2,4 Meter lange virtuelle Balancierstange.
 */
function createPoleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Dunkle Carbon-Basis mit feiner diagonaler Webstruktur
  ctx.fillStyle = '#1b222c';
  ctx.fillRect(0, 0, 1024, 128);
  for (let x = -128; x < 1152; x += 12) {
    ctx.strokeStyle = x % 24 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 128, 128);
    ctx.stroke();
  }

  // Warme Holz-Griffzone in der Mitte
  const woodGrad = ctx.createLinearGradient(390, 0, 634, 0);
  woodGrad.addColorStop(0, '#6b4423');
  woodGrad.addColorStop(0.5, '#9c6639');
  woodGrad.addColorStop(1, '#6b4423');
  ctx.fillStyle = woodGrad;
  ctx.fillRect(412, 0, 200, 128);

  // Feine Holzmaserung
  ctx.strokeStyle = 'rgba(42, 22, 8, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 10; y < 128; y += 14) {
    ctx.beginPath();
    ctx.moveTo(412, y);
    ctx.lineTo(612, y + Math.sin(y) * 4);
    ctx.stroke();
  }

  // Kontrastreiche Balance-Markierungen links & rechts (alle ~40 cm)
  const stripes = [
    [70, 24, '#f59e0b'],
    [175, 16, '#f8fafc'],
    [300, 14, '#38bdf8'],
    [710, 14, '#38bdf8'],
    [833, 16, '#f8fafc'],
    [930, 24, '#f59e0b'],
  ];
  stripes.forEach(([sx, sw, col]) => {
    ctx.fillStyle = col;
    ctx.fillRect(sx, 0, sw, 128);
  });

  // Mittlere Null-Markierung
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(508, 0, 8, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Baut die 2,4 Meter lange virtuelle Balancierstange inkl. Controller-Halterung & Balance-Indikatorring.
 */
function createBalancingPole() {
  const pivot = new THREE.Group();

  const poleTex = createPoleTexture();
  const poleMat = new THREE.MeshStandardMaterial({
    map: poleTex,
    roughness: 0.36,
    metalness: 0.38,
  });

  // Hauptstange (2,4 m entlang X)
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.4, 20), poleMat);
  rod.rotation.z = Math.PI / 2;
  rod.castShadow = true;
  pivot.add(rod);

  // Gewichtete Endkappen (Gummi / Messing)
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xd4a259,
    roughness: 0.28,
    metalness: 0.85,
  });
  const capGeo = new THREE.CylinderGeometry(0.022, 0.017, 0.08, 16);
  [-1.21, 1.21].forEach((cx) => {
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = cx;
    cap.castShadow = true;
    pivot.add(cap);
  });

  // Mittige Halterung für den Daydream-Controller
  const mountMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.5,
    metalness: 0.5,
  });
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.042, 0.11), mountMat);
  mount.position.set(0, 0.016, 0);
  mount.castShadow = true;
  pivot.add(mount);

  // Leuchtender Balance-Statusring in der Mitte (Grün = waagerecht, Gelb = leicht schräg, Rot = stark geneigt)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 10, 24), ringMat);
  ring.rotation.y = Math.PI / 2;
  pivot.add(ring);

  return { pivot, ringMat };
}

/**
 * Hilfsklasse für gestochen scharfe 3D-Canvas-UI-Panels direkt in der VR-Szene
 * (kein HTML-Overlay außerhalb des Headsets).
 */
class SpatialPanel {
  constructor({ widthPx, heightPx, widthM, heightM }) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = widthPx;
    this.canvas.height = heightPx;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;

    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, heightM), this.material);
  }

  drawRoundRect(x, y, w, h, r) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  markUpdated() {
    this.texture.needsUpdate = true;
  }
}

/**
 * Zeichnet das schwebende 3D-Fortschritts- & Hinweis-HUD in der VR-Szene.
 */
function renderHudPanel(panel, { step, totalSteps, balanceNorm, goalReached, isDesktop }) {
  const ctx = panel.ctx;
  const w = panel.canvas.width;
  const h = panel.canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Transluzenter Glas-Hintergrund
  panel.drawRoundRect(12, 12, w - 24, h - 24, 28);
  ctx.fillStyle = 'rgba(10, 18, 34, 0.80)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = goalReached ? 'rgba(16, 185, 129, 0.85)' : 'rgba(56, 189, 248, 0.55)';
  ctx.stroke();

  // Titel: Schritt X / 10
  ctx.textAlign = 'center';
  ctx.fillStyle = goalReached ? '#34d399' : '#f8fafc';
  ctx.font = '700 50px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const headline = goalReached ? 'Ziel erreicht! (10 / 10)' : `Schritt ${step} / ${totalSteps}`;
  ctx.fillText(headline, w / 2, 74);

  // 10 Fortschritts-Segmente
  const segCount = totalSteps;
  const barX = 68;
  const barW = w - 136;
  const gap = 8;
  const segW = (barW - gap * (segCount - 1)) / segCount;
  const barY = 98;
  for (let i = 0; i < segCount; i++) {
    const filled = i < step;
    panel.drawRoundRect(barX + i * (segW + gap), barY, segW, 18, 6);
    ctx.fillStyle = filled ? (goalReached ? '#10b981' : '#38bdf8') : 'rgba(148, 163, 184, 0.25)';
    ctx.fill();
  }

  // Live Balance-Anzeige (Mitte = optimal)
  const gY = 142;
  const gW = 340;
  const gX = (w - gW) / 2;
  panel.drawRoundRect(gX, gY, gW, 14, 7);
  ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.fill();

  // Mittelmarkierung
  ctx.fillStyle = 'rgba(248, 250, 252, 0.7)';
  ctx.fillRect(w / 2 - 2, gY - 4, 4, 22);

  // Balance-Punkt
  const clampedB = Math.max(-1, Math.min(1, balanceNorm));
  const dotX = w / 2 + clampedB * (gW * 0.44);
  const absB = Math.abs(clampedB);
  ctx.fillStyle = absB < 0.35 ? '#10b981' : absB < 0.7 ? '#f59e0b' : '#f43f5e';
  ctx.beginPath();
  ctx.arc(dotX, gY + 7, 10, 0, Math.PI * 2);
  ctx.fill();

  // Kontext-Hinweis in der VR-Szene
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 25px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  let hint = '';
  if (goalReached) {
    hint = isDesktop
      ? 'Leertaste oder Klick für erneuten Durchgang'
      : 'Klick auf Touchpad oder App-Taste für Neustart';
  } else if (step === 0) {
    hint = isDesktop
      ? 'W = Schritt · A/D = Balance · R = Zentrieren'
      : 'Schritt gehen oder Touchpad halten · Home = Zentrieren';
  } else if (step === 5) {
    hint = 'Halbzeit (3,5 m) – ruhig weiteratmen & geradeaus blicken';
  } else {
    hint = isDesktop
      ? 'Stange waagerecht halten (A/D) · W = nächster Schritt'
      : 'Stange waagerecht halten · App-Taste zum Neustart';
  }
  ctx.fillText(hint, w / 2, 206);

  panel.markUpdated();
}

/**
 * Zeichnet das 3D-Abschluss-Panel auf der Zielplattform (Schritt 10).
 */
function renderGoalPanel(panel) {
  const ctx = panel.ctx;
  const w = panel.canvas.width;
  const h = panel.canvas.height;
  ctx.clearRect(0, 0, w, h);

  panel.drawRoundRect(16, 16, w - 32, h - 32, 34);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, 'rgba(6, 38, 36, 0.92)');
  bg.addColorStop(1, 'rgba(11, 24, 46, 0.92)');
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.lineWidth = 5;
  ctx.strokeStyle = '#34d399';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('ZIELPLATTFORM ERREICHT', w / 2, 82);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Geschafft! 10/10 Schritte', w / 2, 162);

  ctx.fillStyle = '#e0f2fe';
  ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Klick auf Touchpad für erneuten Durchgang', w / 2, 232);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('App-Taste = Neustart  ·  Home-Taste = Ausrichtung zentrieren', w / 2, 290);

  panel.markUpdated();
}

/**
 * Zeichnet ein kurzes 3D-Hinweis-Banner (z. B. beim Rezentrieren).
 */
function renderToastPanel(panel, message) {
  const ctx = panel.ctx;
  const w = panel.canvas.width;
  const h = panel.canvas.height;
  ctx.clearRect(0, 0, w, h);

  panel.drawRoundRect(10, 10, w - 20, h - 20, 24);
  ctx.fillStyle = 'rgba(14, 116, 144, 0.90)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#7dd3fc';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 38px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(message, w / 2, 74);

  panel.markUpdated();
}

// ============================================================================
// Haupt-Anwendung
// ============================================================================
class SkylineBalanceApp {
  constructor() {
    this.controller = new DaydreamController();
    this.sound = new SoundEngine();

    this.selectedSceneId = 'nyc';
    this.activeSceneModule = null;

    // Three.js Kernobjekte
    this.renderer = null;
    this.camera = null;
    this.playerRig = null;
    this.cameraPivot = null;
    this.pole = null;

    // 3D-Spatial-UI
    this.hudPanel = null;
    this.goalPanel = null;
    this.toastPanel = null;
    this.toastTimer = 0;
    this._hudLastStep = -1;
    this._hudLastGoal = false;
    this._hudLastBalanceBucket = 999;

    // Laufzeit-Zustand
    this.mode = 'landing'; // 'landing' | 'vr' | 'desktop'
    this.xrSession = null;
    this.distance = 0;        // Aktuelle Position entlang des Seils (0..7.0 + landing)
    this.targetDistance = 0;   // Ziel-Distanz durch Schritte oder Touchpad
    this.currentStep = 0;      // 0..10
    this.goalReached = false;

    // Balance & Wind-Physik
    this.poleRoll = 0;
    this.polePitch = 0;
    this.swayX = 0;
    this.swayVelocity = 0;
    this.stepBobPhase = 0;
    this.camTiltZ = 0;
    this.yawOffset = 0;

    // Desktop-Debug-Steuerung
    this.keys = new Set();
    this.desktopYaw = 0;
    this.desktopPitch = -0.06;
    this.desktopPoleTilt = 0;
    this.isPointerDragging = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.lastDesktopStepAt = 0;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this._ropeVec = new THREE.Vector3();

    this._cacheDom();
    this._renderSceneCards();
    this._bindEvents();
    this._checkWebXRSupport();
  }

  _cacheDom() {
    this.dom = {
      xrContainer: document.getElementById('xr-container'),
      sceneGrid: document.getElementById('scene-grid'),
      btnConnect: document.getElementById('btn-connect-daydream'),
      btnConnectLabel: document.getElementById('btn-connect-label'),
      btnCalibrate: document.getElementById('btn-calibrate'),
      statusPill: document.getElementById('controller-status-pill'),
      telemetryState: document.getElementById('telemetry-state'),
      telemetryBattery: document.getElementById('telemetry-battery'),
      telemetryLevelBar: document.getElementById('telemetry-level-bar'),
      controllerMessage: document.getElementById('controller-message'),
      btnStartVR: document.getElementById('btn-start-vr'),
      btnStartDesktop: document.getElementById('btn-start-desktop'),
      vrSupportNote: document.getElementById('vr-support-note'),
      desktopBar: document.getElementById('desktop-bar'),
      desktopStepLabel: document.getElementById('desktop-step-label'),
      btnDesktopRestart: document.getElementById('btn-desktop-restart'),
      btnDesktopExit: document.getElementById('btn-desktop-exit'),
    };
  }

  _renderSceneCards() {
    this.dom.sceneGrid.innerHTML = '';

    SCENES.forEach((sc) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'scene-card';
      if (sc.id === this.selectedSceneId) card.classList.add('is-selected');
      if (!sc.available) card.classList.add('is-disabled');
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', sc.id === this.selectedSceneId ? 'true' : 'false');
      if (!sc.available) card.setAttribute('aria-disabled', 'true');

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'scene-thumb-wrap';

      const canvas = document.createElement('canvas');
      canvas.className = 'scene-thumb-canvas';
      canvas.width = 480;
      canvas.height = 300;
      sc.renderThumbnail(canvas);
      thumbWrap.appendChild(canvas);

      const badge = document.createElement('span');
      badge.className = `scene-badge ${sc.available ? 'scene-badge-active' : 'scene-badge-soon'}`;
      badge.textContent = sc.badge;
      thumbWrap.appendChild(badge);

      const body = document.createElement('div');
      body.className = 'scene-card-body';
      body.innerHTML = `
        <h3 class="scene-card-title">${sc.title}</h3>
        <p class="scene-card-desc">${sc.description}</p>
        <div class="scene-meta">
          <span class="scene-chip">${sc.distanceLabel}</span>
          <span class="scene-chip">${sc.heightLabel}</span>
        </div>
      `;

      card.appendChild(thumbWrap);
      card.appendChild(body);

      card.addEventListener('click', () => {
        if (!sc.available) return;
        this.selectedSceneId = sc.id;
        this._renderSceneCards();
      });

      this.dom.sceneGrid.appendChild(card);
    });
  }

  async _checkWebXRSupport() {
    if (!DaydreamController.isSupported()) {
      this.dom.controllerMessage.textContent =
        'Hinweis: Web Bluetooth ist in diesem Browser nicht verfügbar (auf dem Pixel 9 Pro bitte Google Chrome über HTTPS nutzen).';
    }

    if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
      try {
        const supported = await navigator.xr.isSessionSupported('immersive-vr');
        if (supported) {
          this.dom.vrSupportNote.textContent =
            'WebXR (immersive-vr) erkannt – bereit für Google Daydream VR.';
          this.dom.vrSupportNote.style.color = '#6ee7b7';
        } else {
          this.dom.vrSupportNote.textContent =
            'Kein VR-Headset erkannt. Nutze ein Daydream-fähiges Smartphone oder starte den Desktop-Vorschau-Modus.';
        }
      } catch {
        this.dom.vrSupportNote.textContent =
          'WebXR-Prüfung nicht möglich (HTTPS erforderlich). Desktop-Vorschau-Modus ist sofort bereit.';
      }
    } else {
      this.dom.vrSupportNote.textContent =
        'WebXR wird auf diesem Gerät nicht gemeldet – du kannst die App direkt im Desktop-/Vorschau-Modus testen.';
    }
  }

  _bindEvents() {
    // Daydream Controller verbinden / trennen
    this.dom.btnConnect.addEventListener('click', async () => {
      if (this.controller.connected) {
        this.controller.disconnect();
        return;
      }
      try {
        await this.controller.connect();
      } catch {
        // Fehlermeldung wird bereits über das status-Event angezeigt
      }
    });

    // Manuelle Kalibrierung auf der Startseite
    this.dom.btnCalibrate.addEventListener('click', () => {
      if (!this.controller.connected) return;
      this.controller.calibrate();
      this.dom.controllerMessage.textContent = 'Ausrichtung kalibriert (waagerechte Nullstellung gespeichert).';
    });

    // Controller-Events
    this.controller.addEventListener('status', (e) => {
      const { state, message } = e.detail;
      this.dom.controllerMessage.textContent = message || '';
      this.dom.statusPill.className = `status-pill status-${state}`;

      if (state === 'connected') {
        this.dom.statusPill.textContent = 'Verbunden';
        this.dom.telemetryState.textContent = 'Aktiv (60 Hz)';
        this.dom.btnConnectLabel.textContent = 'Daydream Controller trennen';
        this.dom.btnCalibrate.disabled = false;
      } else if (state === 'connecting') {
        this.dom.statusPill.textContent = 'Verbinde…';
        this.dom.telemetryState.textContent = 'Kopple via Bluetooth…';
      } else if (state === 'error') {
        this.dom.statusPill.textContent = 'Fehler';
        this.dom.telemetryState.textContent = 'Nicht verbunden';
        this.dom.btnConnectLabel.textContent = 'Daydream Controller verbinden (Web Bluetooth)';
        this.dom.btnCalibrate.disabled = true;
      } else {
        this.dom.statusPill.textContent = 'Nicht verbunden';
        this.dom.telemetryState.textContent = 'Warte auf Verbindung';
        this.dom.telemetryBattery.textContent = '–';
        this.dom.btnConnectLabel.textContent = 'Daydream Controller verbinden (Web Bluetooth)';
        this.dom.btnCalibrate.disabled = true;
      }
    });

    this.controller.addEventListener('battery', (e) => {
      const lvl = e.detail.level;
      this.dom.telemetryBattery.textContent = lvl !== null && lvl !== undefined ? `${lvl} %` : '–';
    });

    this.controller.addEventListener('data', (e) => {
      // Live-Neigungsanzeige auf der Startseite aktualisieren
      if (this.mode === 'landing') {
        const rollNorm = Math.max(-1, Math.min(1, e.detail.roll / 0.75));
        const leftPct = 50 + rollNorm * 36;
        this.dom.telemetryLevelBar.style.left = `${leftPct}%`;
        const absR = Math.abs(rollNorm);
        this.dom.telemetryLevelBar.style.background =
          absR < 0.3 ? '#10b981' : absR < 0.65 ? '#f59e0b' : '#f43f5e';
      }
    });

    // Primäre Schritt-Erkennung (Beschleunigungsimpuls)
    this.controller.addEventListener('step', () => {
      if (this.mode === 'landing' || this.goalReached) return;
      this._advanceOneStep();
    });

    // Touchpad-Klick am Ziel -> Neustart
    this.controller.addEventListener('touchclick', () => {
      if (this.mode === 'landing') return;
      if (this.goalReached) {
        this._restartRun();
      }
    });

    // App-Taste -> jederzeit Neustart
    this.controller.addEventListener('appbutton', () => {
      if (this.mode === 'landing') return;
      this._restartRun();
    });

    // Home-Taste (Langdruck / Doppelklick) -> Recenter
    this.controller.addEventListener('recenter', () => {
      if (this.mode === 'landing') return;
      this._recenterView();
    });

    // Start-Buttons
    this.dom.btnStartVR.addEventListener('click', () => this.startVR());
    this.dom.btnStartDesktop.addEventListener('click', () => this.startDesktop());

    // Desktop-Steuerungsbalken
    this.dom.btnDesktopRestart.addEventListener('click', () => this._restartRun());
    this.dom.btnDesktopExit.addEventListener('click', () => this.exitToLanding());

    // Fenstergröße
    window.addEventListener('resize', () => {
      if (!this.renderer || !this.camera || this.renderer.xr.isPresenting) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Desktop-Tastatur & Maus
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'desktop') return;
      const code = e.code;
      this.keys.add(code);

      if (code === 'KeyW' || code === 'ArrowUp') {
        e.preventDefault();
        const now = performance.now();
        if (!this.goalReached && now - this.lastDesktopStepAt >= 450) {
          this.lastDesktopStepAt = now;
          this._advanceOneStep();
        }
      } else if (code === 'KeyR') {
        if (this.controller.connected) {
          this.controller.calibrate();
        } else {
          this._recenterView();
        }
      } else if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        this._restartRun();
      } else if (code === 'Escape') {
        this.exitToLanding();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  _initRendererIfNeeded() {
    if (this.renderer) return;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    // Exakte Vorgabe: konstante 60+ FPS auf Smartphone-VR (Pixel 9 Pro)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = true;

    this.dom.xrContainer.appendChild(this.renderer.domElement);

    // Mausblick für Desktop-Debug-Modus
    const domEl = this.renderer.domElement;
    domEl.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'desktop') return;
      this.isPointerDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isPointerDragging || this.mode !== 'desktop') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.desktopYaw -= dx * 0.004;
      this.desktopPitch = Math.max(-1.42, Math.min(1.15, this.desktopPitch - dy * 0.004));
    });
    window.addEventListener('pointerup', () => {
      this.isPointerDragging = false;
    });
  }

  async _loadSelectedScene() {
    const spec = SCENES.find((s) => s.id === this.selectedSceneId && s.available) || SCENES[0];

    if (this.activeSceneModule) {
      this.activeSceneModule.dispose();
      this.activeSceneModule = null;
    }

    const mod = await spec.loadModule();
    this.activeSceneModule = mod.createScene({
      renderer: this.renderer,
      sound: this.sound,
    });

    const scene = this.activeSceneModule.scene;

    // Kamera & Spieler-Rig
    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 600);

    this.playerRig = new THREE.Group();
    this.cameraPivot = new THREE.Group();
    this.cameraPivot.add(this.camera);
    this.playerRig.add(this.cameraPivot);

    // 2,4 m virtuelle Balancierstange (Hüft-/Brusthöhe vor dem Spieler)
    this.pole = createBalancingPole();
    this.pole.pivot.position.set(0, 1.08, -0.48);
    this.playerRig.add(this.pole.pivot);

    scene.add(this.playerRig);

    // 3D-Spatial-UI direkt in der VR-Szene (kein HTML-Overlay im Headset!)
    this.hudPanel = new SpatialPanel({
      widthPx: 920,
      heightPx: 250,
      widthM: 1.65,
      heightM: 0.45,
    });
    this.hudPanel.mesh.position.set(0, 2.48, -3.6);
    this.hudPanel.mesh.rotation.x = 0.16;
    scene.add(this.hudPanel.mesh);

    this.goalPanel = new SpatialPanel({
      widthPx: 1024,
      heightPx: 340,
      widthM: 2.35,
      heightM: 0.78,
    });
    renderGoalPanel(this.goalPanel);
    this.goalPanel.mesh.position.set(0, 1.98, -ROPE_LENGTH - 2.65);
    this.goalPanel.mesh.visible = false;
    scene.add(this.goalPanel.mesh);

    this.toastPanel = new SpatialPanel({
      widthPx: 640,
      heightPx: 112,
      widthM: 1.15,
      heightM: 0.2,
    });
    this.toastPanel.mesh.visible = false;
    scene.add(this.toastPanel.mesh);

    this._resetSimulationState();
  }

  async startVR() {
    this.sound.init();
    this._initRendererIfNeeded();

    if (!navigator.xr) {
      this.dom.vrSupportNote.textContent =
        'WebXR wird in diesem Browser nicht unterstützt. Starte stattdessen den Desktop-/Vorschau-Modus.';
      this.dom.vrSupportNote.style.color = '#fbbf24';
      return;
    }

    try {
      const supported = await navigator.xr.isSessionSupported('immersive-vr');
      if (!supported) {
        this.dom.vrSupportNote.textContent =
          'Keine immersive-vr Session auf diesem Gerät verfügbar. Nutze den Desktop-/Vorschau-Modus zum Testen.';
        this.dom.vrSupportNote.style.color = '#fbbf24';
        return;
      }

      await this._loadSelectedScene();

      // VR-Session anfordern (local-floor bevorzugt für natürliche Stehhöhe auf dem Seil)
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'local'],
      });

      this.xrSession = session;
      this.mode = 'vr';

      // Landing-UI & Desktop-Balken in VR komplett ausblenden
      document.body.classList.add('vr-active');
      document.body.classList.remove('desktop-active');
      this.dom.xrContainer.setAttribute('aria-hidden', 'false');
      this.dom.desktopBar.classList.add('hidden');
      this.dom.desktopBar.setAttribute('aria-hidden', 'true');

      session.addEventListener('end', () => {
        this.xrSession = null;
        this.exitToLanding();
      });

      this.renderer.xr.setReferenceSpaceType('local-floor');
      await this.renderer.xr.setSession(session);

      // In WebXR setzt das Headset die Kamerahöhe automatisch
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);

      this.clock.start();
      this.renderer.setAnimationLoop(() => this._frame());
    } catch (err) {
      this.dom.vrSupportNote.textContent = `VR-Start fehlgeschlagen: ${err?.message || err}`;
      this.dom.vrSupportNote.style.color = '#fb7185';
    }
  }

  async startDesktop() {
    try {
      this.sound.init();
      this._initRendererIfNeeded();
      await this._loadSelectedScene();

      this.mode = 'desktop';
      document.body.classList.add('desktop-active');
      document.body.classList.remove('vr-active');
      this.dom.xrContainer.setAttribute('aria-hidden', 'false');
      this.dom.desktopBar.classList.remove('hidden');
      this.dom.desktopBar.setAttribute('aria-hidden', 'false');

      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);

      // Augenhöhe im Desktop-Testmodus
      this.camera.position.set(0, 1.65, 0);
      this.desktopYaw = 0;
      this.desktopPitch = -0.14; // Leichter Blick auf Seil, Stange und Hochhaus-Schlucht

      this.clock.start();
      this.renderer.setAnimationLoop(() => this._frame());
    } catch (err) {
      console.error('Desktop-Modus Fehler:', err);
      this.dom.vrSupportNote.textContent = `Fehler beim Starten der 3D-Szene: ${err?.message || err}`;
      this.dom.vrSupportNote.style.color = '#fb7185';
    }
  }

  exitToLanding() {
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
    }
    if (this.xrSession) {
      const s = this.xrSession;
      this.xrSession = null;
      s.end().catch(() => {});
    }

    this.sound.muteAmbient();
    this.mode = 'landing';
    document.body.classList.remove('vr-active', 'desktop-active');
    this.dom.xrContainer.setAttribute('aria-hidden', 'true');
    this.dom.desktopBar.classList.add('hidden');
    this.dom.desktopBar.setAttribute('aria-hidden', 'true');
  }

  _resetSimulationState() {
    this.distance = 0;
    this.targetDistance = 0;
    this.currentStep = 0;
    this.goalReached = false;
    this.poleRoll = 0;
    this.polePitch = 0;
    this.swayX = 0;
    this.swayVelocity = 0;
    this.camTiltZ = 0;
    this.desktopPoleTilt = 0;
    this.stepBobPhase = 0;

    if (this.activeSceneModule) {
      this.activeSceneModule.reset();
    }
    if (this.goalPanel) {
      this.goalPanel.mesh.visible = false;
    }
    if (this.hudPanel) {
      this.hudPanel.mesh.visible = true;
    }

    this._hudLastStep = -1;
    this._refreshHud(true);
    this._updateDesktopLabel();
  }

  _restartRun() {
    this._resetSimulationState();
    this._showToast('Neuer Durchgang – Schritt 0 / 10');
    this.sound.playRecenterTick();
  }

  _recenterView() {
    if (this.mode === 'desktop') {
      this.desktopYaw = 0;
      this.desktopPitch = -0.1;
      this.desktopPoleTilt = 0;
    } else if (this.camera) {
      // Blickrichtung in VR auf die Seil-Achse (-Z) rezentrieren
      const headEuler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yawOffset = -headEuler.y;
    }

    this._showToast('Ausrichtung & Stange zentriert');
    this.sound.playRecenterTick();
  }

  _showToast(message) {
    if (!this.toastPanel) return;
    renderToastPanel(this.toastPanel, message);
    this.toastPanel.mesh.visible = true;
    this.toastTimer = 2.0;
  }

  _advanceOneStep() {
    if (this.goalReached) return;
    const nextStepDist = Math.min(ROPE_LENGTH, (this.currentStep + 1) * STEP_LENGTH);
    this.targetDistance = Math.max(this.targetDistance, nextStepDist);

    // Realistischer kleiner Seil-Impuls beim Auftreten
    const side = this.currentStep % 2 === 0 ? 1 : -1;
    this.swayVelocity += side * 0.085;
  }

  _updateDesktopLabel() {
    if (this.dom.desktopStepLabel) {
      this.dom.desktopStepLabel.textContent = this.goalReached
        ? 'Geschafft! 10 / 10 Schritte'
        : `Schritt ${this.currentStep} / ${TOTAL_STEPS}`;
    }
  }

  _refreshHud(force = false) {
    if (!this.hudPanel) return;
    const balanceNorm = Math.max(-1, Math.min(1, this.poleRoll / 0.55));
    const bucket = Math.round(balanceNorm * 12);

    if (
      force ||
      this.currentStep !== this._hudLastStep ||
      this.goalReached !== this._hudLastGoal ||
      bucket !== this._hudLastBalanceBucket
    ) {
      renderHudPanel(this.hudPanel, {
        step: this.currentStep,
        totalSteps: TOTAL_STEPS,
        balanceNorm,
        goalReached: this.goalReached,
        isDesktop: this.mode === 'desktop',
      });
      this._hudLastStep = this.currentStep;
      this._hudLastGoal = this.goalReached;
      this._hudLastBalanceBucket = bucket;
    }
  }

  _frame() {
    if (!this.activeSceneModule || this.mode === 'landing') return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // 1. Sekundäre Steuerung: Daydream Touchpad-Fallback (gedrückt halten = ruhiges Vorwärtsgehen)
    if (!this.goalReached && this.controller.isForwardTouchActive()) {
      const walkSpeed = 0.92; // m/s (kontrolliertes, angenehmes Tempo)
      this.targetDistance = Math.min(ROPE_LENGTH, this.targetDistance + walkSpeed * dt);
    }

    // 2. Sanfte Vorwärtsbewegung Richtung targetDistance (inkl. sicherem Schritt aufs Ziel-Dach)
    const desiredZDist = this.goalReached ? ROPE_LENGTH + LANDING_EXTRA_Z : this.targetDistance;
    const prevDist = this.distance;
    const lerpRate = 1 - Math.exp(-6.5 * dt);
    this.distance += (desiredZDist - this.distance) * lerpRate;
    const moveSpeed = Math.abs(this.distance - prevDist) / Math.max(dt, 0.001);

    // Schritt-Zähler prüfen (0..10)
    const computedStep = Math.min(TOTAL_STEPS, Math.floor((this.distance + 0.14) / STEP_LENGTH));
    if (computedStep > this.currentStep) {
      this.currentStep = computedStep;
      this.sound.playCableCreak(this.currentStep);
      this._updateDesktopLabel();

      if (this.currentStep >= TOTAL_STEPS && !this.goalReached) {
        this.goalReached = true;
        this.sound.playGoalChime();
        if (this.hudPanel) {
          this.hudPanel.mesh.visible = false;
        }
        if (this.goalPanel) {
          this.goalPanel.mesh.visible = true;
        }
        this._updateDesktopLabel();
      }
    }

    // 3. Höhenwind & Balance-Physik (auf dem Seil zwischen 0 und 7 m)
    const ropeProgress = Math.max(0, Math.min(1, this.distance / ROPE_LENGTH));
    const exposure = this.goalReached ? 0 : Math.sin(ropeProgress * Math.PI); // 0 an den Dächern, 1 in der Mitte
    this.sound.setWindExposure(exposure);

    // Sanfter böiger Höhenwind
    const windGust =
      (Math.sin(this.elapsed * 0.85) * 0.6 + Math.sin(this.elapsed * 2.15 + 1.2) * 0.4) *
      exposure;

    // Balancierstangen-Winkel (1:1 vom Daydream-Controller oder Desktop A/D)
    let rawRoll = 0;
    let rawPitch = 0;

    if (this.controller.connected) {
      // 1:1 Neigung des physischen Controllers + subtiler Wind-Einfluss
      rawRoll = THREE.MathUtils.clamp(this.controller.roll + windGust * 0.045, -0.95, 0.95);
      rawPitch = THREE.MathUtils.clamp(this.controller.pitch, -0.55, 0.55);
    } else {
      // Desktop-Steuerung: A / D oder Pfeil links/rechts neigt die Stange
      const steer =
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);

      if (steer !== 0) {
        this.desktopPoleTilt += steer * 1.45 * dt;
      } else {
        // Leichtes Wind-Driften auf dem Seil, sanfte Rückstellung nahe Mitte
        this.desktopPoleTilt += windGust * 0.22 * dt;
        this.desktopPoleTilt *= Math.exp(-1.8 * dt);
      }
      this.desktopPoleTilt = THREE.MathUtils.clamp(this.desktopPoleTilt, -0.75, 0.75);
      rawRoll = this.desktopPoleTilt;
      rawPitch = Math.sin(this.elapsed * 1.6) * 0.015 * exposure;
    }

    // Weiche Dämpfung ohne spürbare Latenz
    const poleSmooth = 1 - Math.exp(-18 * dt);
    this.poleRoll += (rawRoll - this.poleRoll) * poleSmooth;
    this.polePitch += (rawPitch - this.polePitch) * poleSmooth;

    // Seil-Wackeln (Feder-Dämpfer gekoppelt an Wind & Stangen-Neigung)
    const swayTarget = (windGust * 0.032 - this.poleRoll * 0.045) * exposure;
    const springAcc = (swayTarget - this.swayX) * 18.0 - this.swayVelocity * 4.2;
    this.swayVelocity += springAcc * dt;
    this.swayX = THREE.MathUtils.clamp(this.swayX + this.swayVelocity * dt, -0.075, 0.075);

    // 4. Spieler-Position entlang des durchhängenden Stahlseils (oder auf Zielplattform)
    if (this.distance <= ROPE_LENGTH) {
      this.activeSceneModule.getRopePoint(ropeProgress, this.swayX, this._ropeVec);
    } else {
      // Sicherer Stand auf dem gegenüberliegenden Hochhausdach
      const landT = (this.distance - ROPE_LENGTH) / LANDING_EXTRA_Z;
      this._ropeVec.set(
        this.swayX * (1 - landT),
        0.04,
        -ROPE_LENGTH - (this.distance - ROPE_LENGTH)
      );
    }

    // Dezentes natürliches Schritt-Wippen beim Laufen
    if (moveSpeed > 0.08) {
      this.stepBobPhase += dt * 9.5;
    }
    const footBobY = moveSpeed > 0.08 ? Math.abs(Math.sin(this.stepBobPhase)) * 0.016 : 0;

    this.playerRig.position.set(this._ropeVec.x, this._ropeVec.y + footBobY, this._ropeVec.z);

    // 5. Kamera-Balance-Neigung: Kippt sanft mit, wenn Stange stark geneigt ist – stabilisiert sich sofort waagerecht!
    const deadzone = 0.14; // ca. 8 Grad freie Toleranz
    let targetCamTilt = 0;
    if (!this.goalReached && Math.abs(this.poleRoll) > deadzone) {
      const excess = Math.sign(this.poleRoll) * (Math.abs(this.poleRoll) - deadzone);
      targetCamTilt = THREE.MathUtils.clamp(excess * 0.24, -0.15, 0.15);
    }
    this.camTiltZ += (targetCamTilt - this.camTiltZ) * (1 - Math.exp(-7.5 * dt));

    this.cameraPivot.rotation.set(0, this.yawOffset, this.camTiltZ);

    if (this.mode === 'desktop') {
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.desktopYaw;
      this.camera.rotation.x = this.desktopPitch;
      this.camera.rotation.z = 0;
    }

    // 6. Virtuelle 2,4 m Balancierstange aktualisieren (Hüft-/Brusthöhe, auch im Geradeausblick sichtbar)
    const headY = this.mode === 'vr' ? this.camera.position.y || 1.62 : 1.65;
    const poleY = THREE.MathUtils.clamp(headY - 0.38, 0.95, 1.42);
    this.pole.pivot.position.set(0, poleY, -0.62);
    this.pole.pivot.rotation.set(this.polePitch, 0, this.poleRoll);

    // Farbindikator auf der Stange
    const absRoll = Math.abs(this.poleRoll);
    if (absRoll < 0.18) {
      this.pole.ringMat.color.setHex(0x10b981); // Grün (stabil)
    } else if (absRoll < 0.38) {
      this.pole.ringMat.color.setHex(0xf59e0b); // Amber (leicht schräg)
    } else {
      this.pole.ringMat.color.setHex(0xf43f5e); // Koralle/Rot (stark geneigt)
    }

    // 7. 3D-Spatial-HUD sanft vor dem Spieler in gut lesbarer Distanz positionieren
    if (this.hudPanel.mesh.visible) {
      const hudZ = this.playerRig.position.z - 3.6;
      this.hudPanel.mesh.position.set(
        this.playerRig.position.x * 0.35,
        headY + 0.78,
        hudZ
      );
      this._refreshHud(false);
    }

    // 3D-Toast (z. B. Recenter)
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      this.toastPanel.mesh.position.set(
        this.playerRig.position.x * 0.4,
        headY + 0.32,
        this.playerRig.position.z - 2.4
      );
      if (this.toastTimer <= 0) {
        this.toastPanel.mesh.visible = false;
      }
    }

    // Ziel-Panel sanft animieren
    if (this.goalPanel && this.goalPanel.mesh.visible) {
      this.goalPanel.mesh.position.y = 1.98 + Math.sin(this.elapsed * 1.8) * 0.03;
    }

    // 8. Szene aktualisieren (Verkehr, Seil-Wackeln, Vogel-Event bei Schritt 5)
    this.activeSceneModule.update(dt, this.elapsed, {
      progress: ropeProgress,
      step: this.currentStep,
      swayX: this.swayX,
      windGust,
    });

    this.renderer.render(this.activeSceneModule.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__skylineApp = new SkylineBalanceApp();
});
