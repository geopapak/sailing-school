// What the lap adds to the approved bay: the shadow of a boat and the line.
import * as THREE from 'three';
import { createView, boat } from '../../simulator-2026-12/src/view.js';
import { wave, waveHeight } from '../../simulator-2026-12/src/sim.js';
import { LINE } from './lap.js';

function label(text) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 72; const x = c.getContext('2d');
  x.font = 'bold 40px system-ui,sans-serif'; const w = Math.min(312, x.measureText(text).width + 36);
  x.fillStyle = 'rgba(9,38,51,.82)'; x.beginPath(); x.roundRect(160 - w / 2, 4, w, 64, 16); x.fill(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.fillText(text, 160, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function shadow() {
  const b = boat(), mats = new Set(); b.all.traverse((m) => { if (m.isLine) m.visible = false; if (m.isMesh) { m.castShadow = m.receiveShadow = false; mats.add(m.material); } });
  let solid = false; for (const m of mats) { m.transparent = true; m.forceSinglePass = true; m.userData.own = m.color.clone(); }
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); tag.scale.set(3.1, 0.7, 1); tag.visible = false;
  return { all: b.all, tag, dress({ color, name, real }) { // a real opponent keeps its colours, a shadow is pale
    solid = !!real; b.setColor(color); const tint = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.45); for (const m of mats) m.color.copy(m.userData.own).lerp(tint, solid ? 0 : m.map ? 0.15 : 0.6);
    tag.material.map?.dispose(); tag.material.map = label(name); tag.material.needsUpdate = true;
  }, place(g, s, big) {
    b.all.visible = tag.visible = !!g; if (!g) return;
    const far = Math.hypot(g.x - s.x, g.y - s.y), k = THREE.MathUtils.smoothstep(far, 2, 5), y = wave(g.x, g.y, s.t, waveHeight(s.tws0), s.windBase); // on top of you it would only hide the sail
    b.all.visible = solid || k > 0.02; tag.visible = k > 0.02; for (const m of mats) m.opacity = solid ? 0.3 + 0.68 * k : 0.55 * k; tag.material.opacity = k;
    b.all.position.set(g.x, y + 0.02, -g.y); b.all.rotation.set(0, -g.psi, -g.heel); b.all.scale.setScalar(big ? 1.7 : 1); tag.position.set(g.x, y + (big ? 12 : 7.1), -g.y); tag.scale.set(3.1, 0.7, 1).multiplyScalar(big ? 3.4 : THREE.MathUtils.clamp(far / 11, 1, 3.2));
    b.pose({ rudder: 0, boom: g.boom, alpha: g.alpha, crew: g.crew, heel: g.heel, stall: false, luff: false, capsized: Math.abs(g.heel) > 1.25, aw: { speed: 5, angle: 0 } }, s.t);
  } };
}
function line() {
  const all = new THREE.Group(); // orange flags, as the line has in a race
  const yellow = new THREE.MeshStandardMaterial({ color: '#ffc814', roughness: 0.5, emissive: '#4a3600' }), pole = new THREE.MeshStandardMaterial({ color: '#f7f5ee' }), flag = new THREE.MeshBasicMaterial({ color: '#ff7a1a', side: THREE.DoubleSide }), sign = new THREE.MeshBasicMaterial({ color: '#ffd23c' });
  const ends = [-LINE, LINE].map((at) => {
    const k = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 1.3, 18), yellow), p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 8), pole), f = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.9), flag), ptr = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), sign);
    body.position.y = 0.5; p.position.y = 2.2; f.position.set(0.7, 3.15, 0); ptr.rotation.x = Math.PI; ptr.position.y = 5; k.position.x = at; k.add(body, p, f, ptr); all.add(k); return { k, at, ptr };
  });
  const N = 17, dash = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.03, 0.22), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }), N), M = new THREE.Matrix4(); dash.frustumCulled = false; all.add(dash);
  let eye = null; dash.onBeforeRender = (r, sc, camera) => { eye = camera; }; // drawn in every picture, so it always knows the camera
  return { all, eye: () => eye, place(s, calm, big) {
    const h = waveHeight(s.tws0), up = (px) => wave(px, 0, s.t, h, s.windBase);
    for (const { k, at, ptr } of ends) { k.position.y = up(at) - 0.1; k.scale.setScalar(big ? 2 : THREE.MathUtils.clamp(Math.hypot(at - s.x, s.y) / 32, 1, 2)); ptr.visible = s.next > 0; ptr.position.y = 5 + (calm ? 0 : Math.sin(s.t * 2.5) * 0.25); }
    for (let i = 0; i < N; i++) { const px = (i - (N - 1) / 2) * 2; M.makeTranslation(px, up(px) + 0.06, 0); if (big) M.scale(new THREE.Vector3(1, 1, 3)); dash.setMatrixAt(i, M); } dash.instanceMatrix.needsUpdate = true;
  } };
}

export function createRace(canvas, quality, gl) {
  const at = new THREE.Vector3();
  /** Is the other boat outside the picture, and which way? */
  function where(g, s, top) {
    const eye = gate.eye(); if (!g || !eye || Math.hypot(g.x - s.x, g.y - s.y) < 4) return null; at.set(g.x, 2, -g.y).applyMatrix4(eye.matrixWorldInverse); const x = at.x, y = top ? at.y : -at.z, front = at.z < 0;
    at.applyMatrix4(eye.projectionMatrix); return { out: !front || Math.abs(at.x) > 0.94 || Math.abs(at.y) > 0.98, x, angle: Math.atan2(x, y) * 180 / Math.PI };
  }
  const other = shadow(), gate = line(), v = createView(canvas, quality, gl, (scene) => scene.add(other.all, other.tag, gate.all));
  return { ...v, dress: other.dress, render(s, ghost, cam, calm, dt, idle) { other.place(ghost, s, cam === 'top'); gate.place(s, calm, cam === 'top'); v.render(s, cam, calm, dt, idle); return where(ghost, s, cam === 'top'); } };
}
