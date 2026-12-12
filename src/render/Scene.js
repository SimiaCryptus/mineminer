import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getTextures } from './textures.js';
import { themeColour } from './cssColour.js';

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Renderer, scene, lights, camera rig, steel vault, camera tween + shake. */
export class SceneRig {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0c11);
    this.scene.fog = new THREE.FogExp2(0x0a0c11, 0.01);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 500);
    this.camera.position.set(10, 12, 14);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: -1 };
    this.controls.maxPolarAngle = Math.PI * 0.9;

    this.hemi = new THREE.HemisphereLight(0x8fa3c7, 0x3a2a1a, 0.55);
    this.dir = new THREE.DirectionalLight(0xfff1dd, 1.7);
    this.dir.castShadow = true;
    this.dir.shadow.mapSize.set(2048, 2048);
    this.dir.shadow.bias = -0.0005;
    this.dir.shadow.normalBias = 0.02;
    this.warm = new THREE.PointLight(0xff9a3c, 25, 40, 2);
    this.scene.add(this.hemi, this.dir, this.dir.target, this.warm);

    this.vault = null;
    this.wallMat = null;
    this.lidMat = null;
    this.tween = null;
    this.shakeAmt = 0;
    this.classicMode = false;
    this.reducedMotion = false;
    this._lastGrid = null;

    window.addEventListener('resize', () => this.resize());
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(canvas);
    }
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });
    this.resize();
    this.applyTheme();
  }

  setReducedMotion(on) {
    this.reducedMotion = Boolean(on);
    if (this.reducedMotion) this.shakeAmt = 0;
  }

  setClassicMode(on) {
    this.classicMode = Boolean(on);
    if (this.classicMode) {
      this.controls.enableRotate = false;
      this.controls.enablePan = true;
      this.controls.enableZoom = true;
      this.controls.mouseButtons = { LEFT: -1, MIDDLE: THREE.MOUSE.PAN, RIGHT: -1 };
      this.controls.touches = { ONE: -1, TWO: THREE.TOUCH.DOLLY_PAN };
    } else {
      this.controls.enableRotate = true;
      this.controls.enablePan = true;
      this.controls.enableZoom = true;
      this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: -1 };
      this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    }
  }
  /**
   * Pulls the palette out of the CSS custom properties (themes.css) so the vault,
   * fog and lighting follow the selected theme. Called again whenever it changes.
   */
  applyTheme() {
    const canvas = themeColour('--color-canvas', 0x0a0c11);
    const brand = themeColour('--color-brand', 0xff9a3c);
    const border = themeColour('--color-border', 0x6b7280);
    const text = themeColour('--color-text', 0x8fa3c7);
    this.scene.background.setHex(canvas);
    this.scene.fog.color.setHex(canvas);
    this.warm.color.setHex(brand);
    this.hemi.color.setHex(text);
    this.hemi.groundColor.setHex(brand).multiplyScalar(0.45);
    if (this.wallMat) this.wallMat.color.setHex(border);
    if (this.lidMat) this.lidMat.color.setHex(border);
  }

  setEffects(level) {
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(level === 'low' ? 1 : level === 'med' ? 1.5 : 2, dpr));
    this.dir.castShadow = level !== 'low';
    const size = level === 'high' ? 4096 : 2048;
    if (this.dir.shadow.mapSize.x !== size) {
      this.dir.shadow.mapSize.set(size, size);
      this.dir.shadow.map?.dispose();
      this.dir.shadow.map = null;
    }
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  buildVault(grid) {
    if (this.vault) {
      this.scene.remove(this.vault);
      this.vault.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) {
          o.material.map?.dispose?.();
          o.material.dispose();
        }
      });
      this.wallMat = null;
      this.lidMat = null;
    }
    // The steel vault hugs the bounding box of whatever the tessellation fills
    // (centred on x/z = 0, lowest point on y = 0).
    const { min, max } = grid.bounds;
    const w = max[0] - min[0];
    const d = max[2] - min[2];
    const h = max[1] - min[1];
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    const y0 = min[1];
    const tex = getTextures();
    const g = new THREE.Group();

    const floorTex = tex.steel.clone();
    floorTex.repeat.set(Math.ceil(w + 1), Math.ceil(d + 1));
    floorTex.needsUpdate = true;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(w + 1, 1, d + 1),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.6 })
    );
    floor.position.set(cx, y0 - 0.5, cz);
    floor.receiveShadow = true;
    g.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({
      map: tex.steel,
      roughness: 0.5,
      metalness: 0.7,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.wallMat = wallMat;
    const walls = [
      [w + 1, 0.5, 0, -(d / 2 + 0.25)],
      [w + 1, 0.5, 0, d / 2 + 0.25],
      [0.5, d, -(w / 2 + 0.25), 0],
      [0.5, d, w / 2 + 0.25, 0],
    ];
    for (const [sx, sz, x, z] of walls) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), wallMat);
      wall.position.set(cx + x, y0 + h / 2, cz + z);
      g.add(wall);
    }

    // "Lifted lid": the ceiling is drawn as a steel outline so the orbit view can see in.
    const lid = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 1, 0.3, d + 1)),
      new THREE.LineBasicMaterial({ color: 0x6b7280 })
    );
    this.lidMat = lid.material;
    lid.position.set(cx, y0 + h + 0.15, cz);
    g.add(lid);

    this.scene.add(g);
    this.vault = g;
    this.applyTheme(); // the fresh materials have not been tinted yet

    const R = Math.max(w, d);
    this.dir.position.set(cx + w * 0.5, y0 + h + 14, cz + d * 0.35);
    this.dir.target.position.set(cx, y0 + h / 2, cz);
    const cam = this.dir.shadow.camera;
    cam.left = cam.bottom = -(R * 0.8 + 2);
    cam.right = cam.top = R * 0.8 + 2;
    cam.near = 1;
    cam.far = 60;
    cam.updateProjectionMatrix();
    this.warm.position.set(cx, y0 + 0.3, cz);
    this.scene.fog.density = Math.min(0.012, 0.25 / (R + 8));
  }

  frameBoard(grid, animate = false, { classic = this.classicMode } = {}) {
    this._lastGrid = grid;
    this.setClassicMode(classic);
    const { min, max } = grid.bounds;
    const bw = max[0] - min[0];
    const bd = max[2] - min[2];
    const R = Math.max(bw, bd);
    const h = max[1] - min[1];
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    const cy = min[1] + h / 2;
    const target = new THREE.Vector3(cx, cy, cz);
    let pos;
    if (classic) {
      const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
      const tanHalfV = Math.tan(fovRad / 2);
      const tanHalfH = tanHalfV * Math.max(0.4, this.camera.aspect || 1);
      const pad = 1.24;
      const distV = (bd * 0.5 * pad) / tanHalfV;
      const distH = (bw * 0.5 * pad) / tanHalfH;
      const dist = Math.max(distV, distH, 8) + h * 0.5;
      // Tiny +Z offset avoids gimbal ambiguity while keeping -Z cleanly at the top of the screen.
      pos = new THREE.Vector3(cx, cy + dist, cz + 0.001);
      this.controls.minDistance = 4;
      this.controls.maxDistance = dist * 2.5 + 10;
    } else {
      pos = new THREE.Vector3(cx + R * 0.55, min[1] + h + R * 0.8, cz + R * 1.05);
      this.controls.minDistance = 1.5;
      this.controls.maxDistance = R * 4 + 10;
    }
    const doAnimate = animate && !this.reducedMotion;
    if (doAnimate) {
      this.tweenTo(pos, target, 0.7);
    } else {
      this.tween = null;
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.camera.lookAt(target);
      this.controls.update();
    }
  }

  tweenTo(pos, target, dur = 0.6) {
    this.tween = {
      from: this.camera.position.clone(),
      to: pos.clone(),
      fromT: this.controls.target.clone(),
      toT: target.clone(),
      t: 0,
      dur,
    };
  }

  shake(intensity) {
    if (this.reducedMotion) return;
    this.shakeAmt = Math.max(this.shakeAmt, intensity);
  }

  update(dt) {
    if (this.xrActive) {
      if (this.scene.position.lengthSq() > 0) this.scene.position.set(0, 0, 0);
      this.shakeAmt = 0;
      return;
    }
    if (this.tween) {
      const tw = this.tween;
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = easeInOut(tw.t);
      this.camera.position.lerpVectors(tw.from, tw.to, k);
      this.controls.target.lerpVectors(tw.fromT, tw.toT, k);
      this.camera.lookAt(this.controls.target);
      if (tw.t >= 1) {
        this.tween = null;
        this.controls.update();
      }
    } else if (this.controls.enabled) {
      this.controls.update();
    }
    if (this.shakeAmt > 0.002) {
      const a = this.shakeAmt;
      this.scene.position.set(
        (Math.random() - 0.5) * a,
        (Math.random() - 0.5) * a,
        (Math.random() - 0.5) * a
      );
      this.shakeAmt *= Math.pow(0.01, dt);
    } else if (this.scene.position.lengthSq() > 0) {
      this.scene.position.set(0, 0, 0);
      this.shakeAmt = 0;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
