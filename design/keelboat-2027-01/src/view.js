// Scene, light and cameras around the keelboat. The simulation is never changed from here.
import * as THREE from 'three';
import { wave, waveHeight } from './sim.js';
import { SUN, V, water, skyDome, land, wake, buoy } from './bay.js';
import { yacht } from './yacht.js';

/** What the cameras and the water need to know about a boat. */
export const CRUISER = { make: yacht, k: 1, stern: 4.3, wake: 0.55, eye: [0.72, 3.05, 5.35], back: [20, 23], up: [5.8, 6.6], look: [5.3, 3.6, 5.0], ahead: 4, top: [150, 210] };
/** `kept` is the renderer of the previous view, when only the graphics level changes: a phone may refuse a second 3D context. */
export function createView(canvas, quality, kept, B = CRUISER) {
  const high = quality === 'high', gl = kept ?? new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
  gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, 0.25, 6000);
  scene.fog = new THREE.Fog(new THREE.Color(0.55, 0.72, 0.85), 350, 3600);
  scene.add(new THREE.HemisphereLight('#cfe6ff', '#4d6a70', 1.7)); const sun = new THREE.DirectionalLight('#fff0d6', 3.1); scene.add(sun, sun.target);
  gl.shadowMap.enabled = sun.castShadow = quality !== 'low'; sun.shadow.mapSize.setScalar(high ? 2048 : 1536); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0008;
  let span = 0; const reach = (k) => { if (k === span) return; span = k; const c = sun.shadow.camera; c.left = c.bottom = -11.5 * k * B.k; c.right = c.top = 11.5 * k * B.k; c.near = 1; c.far = 130; c.updateProjectionMatrix(); };
  const sea = water(quality, high, B.k), dome = skyDome(high), b = B.make(), wk = wake(B.stern, B.wake); land(scene, high); scene.add(sea, dome, b.all, wk.mesh);
  let marks = [], pr = Math.min(devicePixelRatio || 1, quality === 'low' ? 1 : 2), w = 1, h = 1, yaw = null, swing = 0, near = 0, lee = 0; const look = V(0, 1, 0), eye = V(0, 0, 0), inv = new THREE.Quaternion();
  // The shaders are built in the background: one long first frame can make a busy device switch 3D off.
  let built = false; const go = () => { built = true; }; gl.compileAsync(scene, cam).then(go, go); setTimeout(go, 8000);
  let lifted = 0; const trim = (s, dt) => { lifted = THREE.MathUtils.damp(lifted, B.k < 1 ? THREE.MathUtils.clamp((s.u - 3.6) / 1.8, 0, 1) : 0, 1.5, dt); return lifted * 0.055; }; // a planing hull lifts its bow
  const size = () => { gl.setPixelRatio(pr); gl.setSize(w, h, false); }, fov = (f) => { if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); } };
  return {
    /** Empties the bay and hands the renderer to the next view. */
    clear() { scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); o.dispose?.(); }); gl.renderLists.dispose(); return gl; },
    info: () => ({ built, pr, calls: gl.info.render.calls, tris: gl.info.render.triangles }),
    resize(W, H) { w = Math.max(1, W); h = Math.max(1, H); cam.aspect = w / h; cam.updateProjectionMatrix(); size(); },
    /** Fewer pixels when the phone is slow: how many of them for each point of the screen. */
    pixels(k) { pr = Math.max(0.75, k); size(); },
    reset(list) { for (const m of marks) scene.remove(m.k); marks = list.map(([x, y], i) => { const m = buoy(i + 1); m.k.position.set(x, 0, -y); m.x = x; m.y = y; scene.add(m.k); return m; }); wk.reset(); b.reset(); yaw = null; swing = 0; near = lee = 0; },
    turn(d) { swing = THREE.MathUtils.clamp(swing + d, -2.8, 2.8); }, release(dt) { swing *= Math.exp(-dt * 1.2); },
    render(s, mode, still, dt, panel) {
      if (panel && w > 900) cam.setViewOffset(w, h, -230, 0, w, h); else cam.clearViewOffset();
      const hgt = waveHeight(s.tws0), u = sea.material.uniforms, W = (dx, dy) => wave(s.x + dx, s.y + dy, s.t, hgt, s.windBase), si = Math.sin(s.psi), co = Math.cos(s.psi), tall = w < h;
      u.uT.value = s.t; u.uH.value = hgt; u.uDir.value = s.windBase; u.uWind.value = s.tws0; u.uC.value.set(s.x, -s.y); u.uB.value.set(s.x, s.y, s.psi, mode === 'top' ? 0 : s.u); dome.material.uniforms.uT.value = s.t;
      s.gusts.forEach((g, i) => u.uG.value[i].set(g.x, g.y, g.r, g.k * 1.35));
      const n = 4 * B.k, m = 1.4 * B.k, bow = W(si * n, co * n), stern = W(-si * n, -co * n), mid = (bow + stern + W(0, 0) + W(co * m, -si * m) + W(-co * m, si * m)) / 5;
      b.all.position.set(s.x, mid * 0.8 - 0.02, -s.y); b.all.rotation.set(Math.atan2(bow - stern, 2 * n) * 0.75 + trim(s, dt), -s.psi, -s.heel); b.pose(s, s.t, dt, mode === 'deck');
      wk.update(s, hgt);
      marks.forEach((m, i) => { m.k.position.y = wave(m.x, m.y, s.t, hgt, s.windBase) - 0.1; m.k.rotation.z = Math.sin(s.t * 1.3 + i) * 0.06; m.ptr.visible = i === s.next; m.ptr.position.y = 4.8 + (still ? 0 : Math.sin(s.t * 2.5) * 0.25); m.k.scale.setScalar(mode === 'top' ? 4 : 1.9); m.m.color.set(i < s.next ? '#4f8f62' : '#ff5a12'); });
      const P = b.all.position, size1 = mode === 'top' ? 1.6 : 1; b.all.scale.setScalar(size1); cam.up.set(0, 1, 0);
      const want = still && mode === 'chase' ? 0 : s.psi; if (yaw === null) yaw = want; let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * (1 - Math.exp(-dt * (mode === 'deck' ? 6 : 1.5))); const a = yaw + swing;
      if (mode === 'top') { fov(tall ? 60 : 50); cam.up.set(0, 0, -1); cam.position.set(s.x, B.top[tall ? 1 : 0], -s.y); cam.lookAt(s.x, 0, -s.y); }
      else if (mode === 'deck') { // standing behind the wheel: winches, crew and sails; leans half with the boat
        fov(tall ? 82 : 66); near = THREE.MathUtils.damp(near, Math.sign(s.aw.angle) || 1, 1.6, dt); eye.set(near * B.eye[0], B.eye[1], B.eye[2]).applyAxisAngle(V(0, 0, 1), -s.heel * 0.9).applyAxisAngle(V(0, 1, 0), -s.psi); cam.position.copy(P).add(eye);
        look.set(P.x + Math.sin(a) * 9, P.y + (tall ? 1.5 : 1.9), P.z - Math.cos(a) * 9); cam.up.set(0, 1, 0).applyAxisAngle(V(Math.sin(s.psi), 0, -Math.cos(s.psi)), s.heel * 0.55); cam.lookAt(look);
      } else { fov(tall ? 66 : 54); // from the leeward quarter: mainsail and front sail are both in sight
        const two = s.inner.set > 0.02 || s.mid.set > 0.02; lee = THREE.MathUtils.damp(lee, (Math.sign(s.aw.angle) || 1) * (two ? -1 : 1), 1.1, dt); // with two sails at the bow from the windward quarter: the mainsail would hide the inner one
        const c = a + lee * (two ? 0.95 : THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(Math.abs(s.aw.angle), 0.5, 2.4), 0.5, 2.4, 1.0, 0.42)), back = B.back[tall ? 1 : 0]; cam.position.set(s.x - Math.sin(c) * back, B.up[tall ? 1 : 0], -s.y + Math.cos(c) * back); look.set(P.x + Math.sin(c) * B.ahead, tall ? B.look[1] : h < 480 ? B.look[2] : B.look[0], P.z - Math.cos(c) * B.ahead); cam.lookAt(look); }
      reach(size1); sun.target.position.set(P.x, P.y + 6.6 * span * B.k, P.z); sun.position.copy(SUN).multiplyScalar(60).add(sun.target.position); b.glow(eye.copy(cam.position).sub(P));
      u.uSh.value = sun.shadow.map?.depthTexture ?? null; u.uShM.value = sun.shadow.matrix; u.uShOn.value = u.uSh.value ? 1 : 0;
      if (built) gl.render(scene, cam);
    },
  };
}
