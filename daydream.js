import * as THREE from 'three';

export const DAYDREAM_SERVICE_UUID = '0000fe55-0000-1000-8000-00805f9b34fb';
export const DAYDREAM_CHARACTERISTIC_UUID = '00000001-1000-1000-8000-00805f9b34fb';

const ORI_SCALE = (2 * Math.PI) / 4095.0;
const ACC_SCALE = (8 * 9.80665) / 4095.0;
const GYRO_SCALE = ((2048 / 180) * Math.PI) / 4095.0;

/**
 * Google Daydream Controller (BLE 0xFE55) Treiber mit:
 * - Quaternion-Dekodierung & Recenter-Kalibrierung (Home lang / Doppelklick)
 * - Accelerometer, Gyroskop, Touchpad (X/Y + Klick) und App-/Home-Tasten
 * - Tiefpass-gefilterter Schritt-Impuls-Erkennung (450 ms Cooldown)
 */
export class DaydreamController extends EventTarget {
  constructor() {
    super();

    this.device = null;
    this.server = null;
    this.characteristic = null;
    this.connected = false;
    this.batteryLevel = null;

    // Sensordaten
    this.rawQuaternion = new THREE.Quaternion();
    this.calibratedQuaternion = new THREE.Quaternion();
    this.calibrationInverse = new THREE.Quaternion();
    this.hasCalibration = false;

    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this.pitch = 0; // Nick-Winkel (Rad)
    this.roll = 0;  // Roll-Winkel (Rad)
    this.yaw = 0;   // Gier-Winkel (Rad)

    this.accel = new THREE.Vector3(0, 9.81, 0);
    this.gyro = new THREE.Vector3();

    // Touchpad & Buttons
    this.touchX = 0;
    this.touchY = 0;
    this.isTouching = false;
    this.isClickDown = false;
    this.isAppDown = false;
    this.isHomeDown = false;
    this.isVolPlusDown = false;
    this.isVolMinusDown = false;

    // Interner Button-Zustand für Flanken-, Doppelklick- & Langdruck-Erkennung
    this._prevClick = false;
    this._prevApp = false;
    this._prevHome = false;
    this._homeDownAt = 0;
    this._homeLongFired = false;
    this._lastHomeClickAt = 0;

    // Tiefpass-gefilterter Schritt-Detektor (450 ms Cooldown)
    this.stepCooldownMs = 450;
    this.stepThreshold = 1.45; // m/s^2 dynamischer Impuls über Gravitations-Basislinie
    this.stepResetThreshold = 0.45;
    this._lpFast = 9.81;
    this._lpSlow = 9.81;
    this._stepFilterInit = false;
    this._stepArmed = true;
    this._lastStepTime = 0;

    // Wiederverwendbare temporäre Objekte (keine GC-Spikes bei 60 Hz)
    this._axis = new THREE.Vector3();

    this._onCharacteristicValueChanged = this._onCharacteristicValueChanged.bind(this);
    this._onDisconnected = this._onDisconnected.bind(this);
  }

  static isSupported() {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  async connect() {
    if (!DaydreamController.isSupported()) {
      throw new Error('Web Bluetooth wird von diesem Browser nicht unterstützt (Chrome auf Android/Desktop erforderlich).');
    }

    this._emit('status', { state: 'connecting', message: 'Suche nach Daydream Controller…' });

    try {
      this.device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [DAYDREAM_SERVICE_UUID] }],
        optionalServices: [DAYDREAM_SERVICE_UUID, 'battery_service'],
      });

      this.device.addEventListener('gattserverdisconnected', this._onDisconnected);
      this.server = await this.device.gatt.connect();

      const service = await this.server.getPrimaryService(DAYDREAM_SERVICE_UUID);
      this.characteristic = await service.getCharacteristic(DAYDREAM_CHARACTERISTIC_UUID);

      this.characteristic.addEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);
      await this.characteristic.startNotifications();

      this.connected = true;
      this.hasCalibration = false;
      this._stepFilterInit = false;

      // Optional: Akkustand lesen (fällt still zurück, falls nicht unterstützt)
      await this._readBatteryLevel();

      this._emit('connected', {
        name: this.device.name || 'Daydream Controller',
        battery: this.batteryLevel,
      });
      this._emit('status', {
        state: 'connected',
        message: 'Verbunden. Halte die Balancierstange waagerecht und tippe auf „Kalibrieren“ oder halte Home gedrückt.',
      });
    } catch (err) {
      this.connected = false;
      const aborted = err?.name === 'NotFoundError';
      this._emit('status', {
        state: aborted ? 'disconnected' : 'error',
        message: aborted ? 'Verbindung abgebrochen.' : (err?.message || 'Bluetooth-Verbindung fehlgeschlagen.'),
      });
      throw err;
    }
  }

  disconnect() {
    try {
      if (this.characteristic) {
        this.characteristic.removeEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);
      }
      if (this.device) {
        this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
        if (this.device.gatt?.connected) {
          this.device.gatt.disconnect();
        }
      }
    } finally {
      this._resetConnectionState();
    }
  }

  /**
   * Setzt die aktuelle Controller-Orientierung als waagerechte Nullstellung (Recenter).
   */
  calibrate() {
    this.calibrationInverse.copy(this.rawQuaternion).invert();
    this.hasCalibration = true;
    this.pitch = 0;
    this.roll = 0;
    this.yaw = 0;
    this._emit('recenter', { manual: true });
  }

  /**
   * Liefert true, wenn der Nutzer auf dem Touchpad vorwärts gedrückt hält
   * (obere Touchpad-Hälfte berührt oder Touchpad-Klick gedrückt).
   */
  isForwardTouchActive() {
    if (!this.connected) return false;
    if (this.isClickDown) return true;
    // Daydream Touchpad: y=0 ist oben (vorne), y=1 ist unten (hinten); 0 bei beiden = keine Berührung
    return this.isTouching && this.touchY > 0.01 && this.touchY < 0.52;
  }

  async _readBatteryLevel() {
    try {
      const battService = await this.server.getPrimaryService('battery_service');
      const battChar = await battService.getCharacteristic('battery_level');
      const val = await battChar.readValue();
      this.batteryLevel = val.getUint8(0);
      try {
        await battChar.startNotifications();
        battChar.addEventListener('characteristicvaluechanged', (ev) => {
          this.batteryLevel = ev.target.value.getUint8(0);
          this._emit('battery', { level: this.batteryLevel });
        });
      } catch {
        // Manche Geräte unterstützen nur einmaliges Lesen
      }
      this._emit('battery', { level: this.batteryLevel });
    } catch {
      this.batteryLevel = null;
    }
  }

  _onDisconnected() {
    this._resetConnectionState();
    this._emit('disconnected', {});
    this._emit('status', {
      state: 'disconnected',
      message: 'Daydream Controller wurde getrennt.',
    });
  }

  _resetConnectionState() {
    this.connected = false;
    this.characteristic = null;
    this.server = null;
    this.batteryLevel = null;
    this.isTouching = false;
    this.isClickDown = false;
    this.isAppDown = false;
    this.isHomeDown = false;
  }

  _onCharacteristicValueChanged(event) {
    const data = event.target.value;
    if (!data || data.byteLength < 19) return;

    const now = performance.now();

    // 1. Orientierung (3x 13-bit signed Axis-Angle)
    let xOri = ((data.getUint8(1) & 0x03) << 11) | (data.getUint8(2) << 3) | ((data.getUint8(3) & 0xe0) >> 5);
    xOri = ((xOri << 19) >> 19) * ORI_SCALE;

    let yOri = ((data.getUint8(3) & 0x1f) << 8) | data.getUint8(4);
    yOri = ((yOri << 19) >> 19) * ORI_SCALE;

    let zOri = (data.getUint8(5) << 5) | ((data.getUint8(6) & 0xf8) >> 3);
    zOri = ((zOri << 19) >> 19) * ORI_SCALE;

    const angle = Math.hypot(xOri, yOri, zOri);
    if (angle > 1e-6) {
      this._axis.set(xOri / angle, yOri / angle, zOri / angle);
      this.rawQuaternion.setFromAxisAngle(this._axis, angle);
    } else {
      this.rawQuaternion.identity();
    }

    // Automatische Erst-Kalibrierung beim allerersten Datenpaket
    if (!this.hasCalibration) {
      this.calibrationInverse.copy(this.rawQuaternion).invert();
      this.hasCalibration = true;
    }

    this.calibratedQuaternion.copy(this.calibrationInverse).multiply(this.rawQuaternion);
    this.euler.setFromQuaternion(this.calibratedQuaternion, 'YXZ');
    this.yaw = this.euler.y;
    this.pitch = this.euler.x;
    this.roll = this.euler.z;

    // 2. Accelerometer (3x 13-bit signed, +/- 8g)
    let xAcc = ((data.getUint8(6) & 0x07) << 10) | (data.getUint8(7) << 2) | ((data.getUint8(8) & 0xc0) >> 6);
    xAcc = ((xAcc << 19) >> 19) * ACC_SCALE;

    let yAcc = ((data.getUint8(8) & 0x3f) << 7) | ((data.getUint8(9) & 0xfe) >> 1);
    yAcc = ((yAcc << 19) >> 19) * ACC_SCALE;

    let zAcc = ((data.getUint8(9) & 0x01) << 12) | (data.getUint8(10) << 4) | ((data.getUint8(11) & 0xf0) >> 4);
    zAcc = ((zAcc << 19) >> 19) * ACC_SCALE;

    this.accel.set(xAcc, yAcc, zAcc);

    // 3. Gyroskop (3x 13-bit signed, +/- 2048 deg/s)
    let xGyro = ((data.getUint8(11) & 0x0f) << 9) | (data.getUint8(12) << 1) | ((data.getUint8(13) & 0x80) >> 7);
    xGyro = ((xGyro << 19) >> 19) * GYRO_SCALE;

    let yGyro = ((data.getUint8(13) & 0x7f) << 6) | ((data.getUint8(14) & 0xfc) >> 2);
    yGyro = ((yGyro << 19) >> 19) * GYRO_SCALE;

    let zGyro = ((data.getUint8(14) & 0x03) << 11) | (data.getUint8(15) << 3) | ((data.getUint8(16) & 0xe0) >> 5);
    zGyro = ((zGyro << 19) >> 19) * GYRO_SCALE;

    this.gyro.set(xGyro, yGyro, zGyro);

    // 4. Touchpad (8-bit X/Y, normiert 0..1)
    const rawTX = ((data.getUint8(16) & 0x1f) << 3) | ((data.getUint8(17) & 0xe0) >> 5);
    const rawTY = ((data.getUint8(17) & 0x1f) << 3) | ((data.getUint8(18) & 0xe0) >> 5);
    this.touchX = rawTX / 255.0;
    this.touchY = rawTY / 255.0;
    this.isTouching = rawTX > 0 || rawTY > 0;

    // 5. Buttons
    const btnByte = data.getUint8(18);
    this.isClickDown = (btnByte & 0x01) !== 0;
    this.isHomeDown = (btnByte & 0x02) !== 0;
    this.isAppDown = (btnByte & 0x04) !== 0;
    this.isVolMinusDown = (btnByte & 0x08) !== 0;
    this.isVolPlusDown = (btnByte & 0x10) !== 0;

    this._processButtons(now);
    this._processStepDetector(now);

    this._emit('data', {
      pitch: this.pitch,
      roll: this.roll,
      yaw: this.yaw,
      touchX: this.touchX,
      touchY: this.touchY,
      isTouching: this.isTouching,
      isClickDown: this.isClickDown,
    });
  }

  _processButtons(now) {
    // Touchpad-Klick (steigende Flanke)
    if (this.isClickDown && !this._prevClick) {
      this._emit('touchclick', { x: this.touchX, y: this.touchY });
    }

    // App-Button (steigende Flanke -> Neustart)
    if (this.isAppDown && !this._prevApp) {
      this._emit('appbutton', {});
    }

    // Home-Button: Langdruck (>= 550 ms) oder Doppelklick (<= 420 ms) -> Recenter
    if (this.isHomeDown && !this._prevHome) {
      this._homeDownAt = now;
      this._homeLongFired = false;
    } else if (this.isHomeDown && this._prevHome) {
      if (!this._homeLongFired && now - this._homeDownAt >= 550) {
        this._homeLongFired = true;
        this.calibrate();
      }
    } else if (!this.isHomeDown && this._prevHome) {
      if (!this._homeLongFired) {
        if (now - this._lastHomeClickAt <= 420) {
          this._lastHomeClickAt = 0;
          this.calibrate();
        } else {
          this._lastHomeClickAt = now;
        }
      }
    }

    this._prevClick = this.isClickDown;
    this._prevApp = this.isAppDown;
    this._prevHome = this.isHomeDown;
  }

  _processStepDetector(now) {
    // Orientierungsunabhängiger Gesamtbetrag der Beschleunigung
    const mag = this.accel.length();

    if (!this._stepFilterInit) {
      this._lpFast = mag;
      this._lpSlow = mag;
      this._stepFilterInit = true;
      return;
    }

    // Zweistufiger Tiefpassfilter: glättet Sensorrauschen & zieht Gravitation ab
    this._lpFast += 0.24 * (mag - this._lpFast);
    this._lpSlow += 0.03 * (mag - this._lpSlow);
    const dynamicImpulse = this._lpFast - this._lpSlow;

    if (!this._stepArmed && dynamicImpulse < this.stepResetThreshold) {
      this._stepArmed = true;
    }

    if (
      this._stepArmed &&
      dynamicImpulse >= this.stepThreshold &&
      now - this._lastStepTime >= this.stepCooldownMs
    ) {
      this._stepArmed = false;
      this._lastStepTime = now;
      this._emit('step', { impulse: dynamicImpulse });
    }
  }

  _emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
