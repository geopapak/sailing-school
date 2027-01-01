// The bay around the keelboat: sky, water, land, wake and buoys.
// Copied from ../../simulator-2026-12/src/view.js, because that prototype is approved and stays as it is. Changed here: wider bay, 10-metre hull in the water.
import * as THREE from 'three';
import { WAVES, wave, GUSTS } from './sim.js';

export const SUN = new THREE.Vector3(-0.80, 0.46, 0.38).normalize();
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const noise2 = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash(a + b * 57.3);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
};
const fbm = (x, y) => noise2(x, y) * 0.55 + noise2(x * 2.1 + 9, y * 2.1) * 0.28 + noise2(x * 4.3, y * 4.3 + 5) * 0.17;

const SKY = /* glsl */`
uniform vec3 uSun;
vec3 sky(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(vec3(0.60, 0.77, 0.90), vec3(0.055, 0.22, 0.58), pow(h, 0.45));
  float s = max(dot(d, uSun), 0.0);
  c += vec3(1.0, 0.86, 0.62) * (pow(s, 6.0) * 0.16 + pow(s, 60.0) * 0.25);
  return c;
}
float h21(vec2 p) { vec3 k = fract(vec3(mod(p, 289.0).xyx) * 0.1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
`;

// Land: x east, y north, radius, height, seed
const LAND = [
  [-120, 1480, 620, 190, 1], [960, 1080, 520, 150, 2], [-1180, 860, 520, 170, 3], [1420, 60, 560, 130, 4],
  [-1430, -180, 540, 120, 5], [620, 1900, 700, 290, 6], [-820, 1840, 660, 270, 7],
];

/** k: length of the hull against the 10 m boat. */
export function water(quality, high, k = 1) {
  const n = high ? 168 : 104, g = new THREE.PlaneGeometry(2, 2, n, n), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // dense near the boat, sparse at the horizon
    const f = (t) => Math.sign(t) * (Math.abs(t) * 40 + Math.abs(t) ** 5 * 3400);
    p.setXYZ(i, f(p.getX(i)), 0, -f(p.getY(i)));
  }
  const waves = WAVES.map(([off, len, share]) => new THREE.Vector4(off, 2 * Math.PI / len, share, Math.sqrt(9.81 * 2 * Math.PI / len)));
  const m = new THREE.ShaderMaterial({
    defines: { OCT: quality === 'low' ? 3 : 4, NG: GUSTS, NL: LAND.length },
    uniforms: {
      uSun: { value: SUN }, uT: { value: 0 }, uH: { value: 0.2 }, uDir: { value: 0 }, uC: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector4(0, 0, 0, 0) }, uK: { value: k }, uWind: { value: 5 },
      uW: { value: waves }, uG: { value: Array.from({ length: GUSTS }, () => new THREE.Vector4()) },
      uL: { value: LAND.map(([x, y, r]) => new THREE.Vector3(x, y, r)) }, uSh: { value: null }, uShM: { value: null }, uShOn: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform float uT, uH, uDir; uniform vec2 uC; uniform vec4 uW[4];
      varying vec3 vP;
      void main() {
        vec3 p = position; p.xz += uC;
        float d = length(position.xz), h = 0.0;
        for (int i = 0; i < 4; i++) {
          float a = uDir + 3.14159265 + uW[i].x;
          h += uW[i].z * sin(uW[i].y * (p.x * sin(a) - p.z * cos(a)) - uW[i].w * uT);
        }
        p.y = h * uH * smoothstep(190.0, 50.0, d);
        vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uT, uH, uDir, uWind; uniform vec4 uB; uniform float uK; uniform vec4 uW[4]; uniform vec4 uG[NG]; uniform vec3 uL[NL];
      uniform highp sampler2DShadow uSh; uniform mat4 uShM; uniform float uShOn;
      varying vec3 vP;
      ${SKY}
      vec3 nd(vec2 p) { // value noise and its slope
        vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
        float a = h21(i), b = h21(i + vec2(1, 0)), c = h21(i + vec2(0, 1)), d = h21(i + vec2(1, 1));
        return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y,
          du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
      }
      float sunOn(vec3 p) { // 1 in the sun, 0 in the shadow of the boat; soft at the edge
        vec3 c = (uShM * vec4(p, 1.0)).xyz;
        if (uShOn < 0.5 || c.x < 0.02 || c.y < 0.02 || c.x > 0.98 || c.y > 0.98 || c.z > 1.0) return 1.0;
        float a = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); // turned per pixel, so the soft edge has no steps
        vec3 i = vec3(cos(a), sin(a), 0.0) * 0.006, j = vec3(-i.y, i.x, 0.0) * 0.6; c.z -= 0.001;
        return (texture(uSh, c + i) + texture(uSh, c - i) + texture(uSh, c + j) + texture(uSh, c - j)) * 0.25;
      }
      void main() {
        vec3 toEye = cameraPosition - vP; float dist = length(toEye); vec3 v = toEye / dist;
        vec2 q = vec2(vP.x, -vP.z), slope = vec2(0.0); float crest = 0.0;
        for (int i = 0; i < 4; i++) {
          float a = uDir + 3.14159265 + uW[i].x; vec2 k = uW[i].y * vec2(sin(a), cos(a));
          float ph = dot(k, q) - uW[i].w * uT;
          slope += k * uW[i].z * uH * cos(ph) * smoothstep(400.0, 60.0, dist); crest += uW[i].z * sin(ph);
        }
        float gust = 0.0;
        for (int i = 0; i < NG; i++) { vec2 e = q - uG[i].xy; gust += uG[i].w * exp(-dot(e, e) / (uG[i].z * uG[i].z)); }
        // cat's paws: the edge of a gust is broken, not a circle
        float edge = nd(q * 0.16 + uT * 0.1).x; gust = clamp(gust * (0.55 + edge * 0.95) * 1.9, 0.0, 1.0);
        vec2 down = -vec2(sin(uDir), cos(uDir)), across = vec2(-down.y, down.x);
        // ripples: long across the wind, short along it, two trains that cross; each fades before it gets smaller than a pixel
        float amp = (0.085 + uWind * 0.010) * (1.0 + gust * 1.3), f = 0.85; vec2 rip = vec2(0.0);
        for (int i = 0; i < OCT; i++) {
          float s2 = i == 1 || i == 3 ? -0.42 : 0.36; vec2 ax = normalize(down + across * s2), ay = vec2(-ax.y, ax.x);
          vec2 p = vec2(dot(q, ax), dot(q, ay) * 0.5) * f - vec2(uT * (0.75 + 0.42 * f), 0.0) + float(i) * 17.3;
          vec3 o = nd(p); rip += (ax * o.y + ay * o.z * 0.5) * amp / (1.0 + dist * f * 0.012); f *= 2.15; amp *= 0.80;
        }
        slope += rip;
        vec3 n = normalize(vec3(-slope.x, 1.0, slope.y));
        float facing = max(dot(n, v), 0.0), fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        fres = min(fres, 0.62 - gust * 0.36);
        vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.10; r = normalize(r);
        float shore = 1e5;
        for (int i = 0; i < NL; i++) shore = min(shore, distance(q, uL[i].xy) - uL[i].z);
        float shallow = 1.0 - smoothstep(-25.0, 75.0, shore + edge * 22.0);
        vec3 deep = mix(vec3(0.006, 0.070, 0.150), vec3(0.03, 0.34, 0.38), shallow);
        float back = pow(max(dot(v, vec3(-uSun.x, 0.0, -uSun.z)), 0.0), 2.0);
        vec3 body = deep + vec3(0.0, 0.085, 0.095) * clamp(crest * 0.5 + 0.4, 0.0, 1.0) * (0.6 + back) + vec3(0.0, 0.05, 0.05) * clamp(dot(slope, vec2(uSun.x, -uSun.z)) * -1.5, 0.0, 1.0);
        body *= 1.0 - gust * 0.72;
        float lit = sunOn(vP + vec3(slope.x, 0.0, -slope.y) * 0.5); body *= mix(0.42, 1.0, lit);
        // the boat stands in the water: dark under it, foam along the hull
        vec2 e = q - uB.xy; vec2 l = vec2(e.x * cos(uB.z) - e.y * sin(uB.z), e.x * sin(uB.z) + e.y * cos(uB.z));
        float hull = length(l / (vec2(1.72, 5.2) * uK)); float dark = exp(-hull * hull * 0.8) * 0.65;
        vec3 c = mix(body, sky(r) * mix(0.68, 1.0, lit), fres * (1.0 - dark)) * (1.0 - dark * 0.45);
        float sp = max(dot(r, uSun), 0.0);
        c += vec3(1.0, 0.90, 0.72) * (pow(sp, 500.0) * 7.0 + pow(sp, 50.0) * 0.16) * (1.0 - gust * 0.5) * lit;
        float fine = nd(q * 3.1 + down * uT * 0.5).x * 0.6 + nd(q * 8.3).x * 0.4;
        float cap = smoothstep(0.70, 1.0, crest * 0.62 + nd(q * vec2(0.45, 0.45) + down * uT * 0.5).x * 0.6) * smoothstep(4.6, 8.0, uWind * (1.0 + gust * 0.35)) * smoothstep(0.38, 0.62, fine) * (1.0 - smoothstep(30.0, 60.0, cameraPosition.y) * 0.7);
        float lace = (1.0 - smoothstep(0.0, 5.0, abs(shore + sin(uT * 0.6 + edge * 9.0) * 2.0 - 1.5))) * smoothstep(0.35, 0.75, nd(q * 0.6).x);
        float bowf = (1.0 - smoothstep(1.05, 1.55, hull)) * smoothstep(-2.0 * uK, 4.0 * uK, l.y) * clamp((uB.w - 1.2) * 0.45, 0.0, 1.0) * smoothstep(0.30, 0.62, fine);
        c = mix(c, vec3(0.84, 0.91, 0.94) * mix(0.72, 1.0, lit), clamp(cap * 0.8 / (1.0 + dist * 0.01) + lace * 0.8 + bowf, 0.0, 0.92));
        c = mix(c, vec3(0.55, 0.72, 0.85), smoothstep(500.0, 3200.0, dist) * 0.92);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -3;
  return mesh;
}

export function skyDome(high) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, defines: high ? { CLOUDS: 1 } : {}, uniforms: { uSun: { value: SUN }, uT: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww; }',
    fragmentShader: /* glsl */`
      varying vec3 vD; uniform float uT;
      ${SKY}
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
      void main() {
        vec3 d = normalize(vD), c = sky(d);
        c += vec3(1.0, 0.93, 0.80) * smoothstep(0.9994, 0.9998, dot(d, uSun)) * 6.0;
        #ifdef CLOUDS
        if (d.y > 0.02) {
          vec2 p = d.xz / (d.y + 0.16) * 1.5 + uT * 0.004;
          float n = vn(p) * 0.5 + vn(p * 2.2 + 3.0) * 0.27 + vn(p * 4.7) * 0.15 + vn(p * 9.5) * 0.08;
          float k = smoothstep(0.52, 0.82, n) * smoothstep(0.02, 0.2, d.y);
          c = mix(c, vec3(0.98, 0.97, 0.95), k * 0.8);
        }
        #endif
        c = mix(vec3(0.55, 0.72, 0.85), c, smoothstep(-0.01, 0.10, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), m); mesh.frustumCulled = false; mesh.renderOrder = 1;
  return mesh;
}

const heightAt = ([, , r, h, seed], px, py) => { // px, py from the middle, in metres
  const d = Math.hypot(px, py) / r, a = Math.atan2(py, px), rim = 0.82 + 0.3 * fbm(Math.cos(a) * 1.7 + seed * 9, Math.sin(a) * 1.7 + seed);
  const k = THREE.MathUtils.clamp(1 - d / rim, -0.3, 1);
  if (k <= 0) return k * 25;
  const ridge = 1 - Math.abs(fbm(px / 85 + seed * 3, py / 85) * 2 - 1);
  return h * k ** 0.85 * (0.35 + 0.8 * ridge) + fbm(px / 18, py / 18 + seed) * 5 * Math.min(1, k * 6);
};

export function land(scene, high) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const trees = [], homes = [], c = new THREE.Color();
  for (const L of LAND) {
    const seg = high ? 72 : 44, g = new THREE.PlaneGeometry(L[2] * 2.3, L[2] * 2.3, seg, seg), p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x, heightAt(L, x, y), -y); }
    g.computeVertexNormals();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), up = g.attributes.normal.getY(i), k = fbm(p.getX(i) / 24 + L[4], p.getZ(i) / 24);
      const j = hash(i * 1.7) * 0.1;
      if (y < 2.0) c.setRGB(0.86, 0.78, 0.60); else if (up < 0.80 || k > 0.62) c.setRGB(0.62 + j, 0.55 + j, 0.46 + j);
      else c.setRGB(0.42 + k * 0.34 + j, 0.45 + k * 0.20 + j, 0.24 + k * 0.18);
      c.convertSRGBToLinear(); col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(g, mat); mesh.position.set(L[0], 0, -L[1]); scene.add(mesh);
    for (let i = 0; i < (high ? 900 : 480); i++) {
      const a = hash(i + L[4] * 31) * 6.283, d = Math.sqrt(hash(i * 3 + L[4])) * L[2] * 0.95, x = Math.cos(a) * d, y = Math.sin(a) * d, h = heightAt(L, x, y);
      if (h > 3.5 && h < L[3] * 0.8 && fbm(x / 40, y / 40 + L[4]) > 0.36) trees.push([L[0] + x, h, -L[1] - y, 5 + hash(i * 7) * 7, hash(i * 11)]);
    }
  }
  const village = (L, a, count, spread) => { for (let i = 0; i < count; i++) {
    const b = a + (hash(i * 5 + a) - 0.5) * spread;
    for (let d = L[2] * 1.1; d > 0; d -= 1.5) { const x = Math.cos(b) * d, y = Math.sin(b) * d, h = heightAt(L, x, y); if (h > 3 + hash(i * 9) * 20) { homes.push([L[0] + x, h, -L[1] - y, b, i]); break; } }
  } };
  village(LAND[0], -1.5, 90, 0.5); village(LAND[1], -2.25, 50, 0.5); village(LAND[2], -0.6, 40, 0.45);
  const o = new THREE.Object3D(), tint = new THREE.Color();
  const inst = (g, m, list, put) => { const k = new THREE.InstancedMesh(g, m, list.length); list.forEach((e, i) => { put(e, i, k); o.updateMatrix(); k.setMatrixAt(i, o.matrix); }); k.frustumCulled = false; scene.add(k); };
  const shade = (i, mesh, k) => mesh.setColorAt(i, tint.setHSL(0.22 + k * 0.10, 0.36, 0.17 + k * 0.13));
  inst(new THREE.IcosahedronGeometry(0.5, high ? 1 : 0).translate(0, 0.3, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), trees.filter((t) => t[4] <= 0.8), ([x, y, z, s, k], i, mesh) => {
    o.position.set(x, y - 0.3, z); o.rotation.set(0, k * 40, 0); o.scale.set(s * (1.3 + k), s * (0.75 + k * 0.6), s * (1.6 - k * 0.5)); shade(i, mesh, k);
  });
  inst(new THREE.ConeGeometry(0.5, 1, 7).translate(0, 0.46, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), trees.filter((t) => t[4] > 0.8), ([x, y, z, s, k], i, mesh) => {
    o.position.set(x, y - 0.4, z); o.rotation.set(0, k * 6, 0); o.scale.set(s * 0.5, s * 2.1, s * 0.5); shade(i, mesh, 0.1);
  });
  inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#fbf8f0' }), homes, ([x, y, z, b, i]) => {
    o.position.set(x, y - 1.6, z); o.rotation.set(0, b, 0); o.scale.set(6.5 + hash(i) * 5, 5.6 + hash(i * 3) * 4.4, 8 + hash(i * 7) * 7);
  });
  const front = homes.map(([x, y, z, b, i]) => [x + Math.cos(b) * (3.3 + hash(i) * 2.5), y, z - Math.sin(b) * (3.3 + hash(i) * 2.5), b]);
  inst(new THREE.BoxGeometry(0.3, 1.9, 1.3).translate(0, 0.9, 0), new THREE.MeshLambertMaterial({ color: '#1f64ad' }), front, ([x, y, z, b]) => { o.position.set(x, y - 0.6, z); o.rotation.set(0, b, 0); o.scale.set(1, 1, 1); });
  const domes = homes.filter((h) => h[4] % 11 === 4);
  inst(new THREE.SphereGeometry(3.4, 14, 8, 0, 6.2832, 0, 1.5708), new THREE.MeshLambertMaterial({ color: '#2a6fbc' }), domes, ([x, y, z, , i]) => { o.position.set(x, y + 3.8 + hash(i * 3) * 4.4, z); o.rotation.set(0, 0, 0); o.scale.setScalar(1); });
}

export const mat = (color, rough = 0.55, extra) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
export const between = (a, b, r, m) => { const d = b.clone().sub(a), k = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m); k.position.copy(a).addScaledVector(d, 0.5); k.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return k; };

/**
 * Joins the still pieces of a group that have the same surface, whatever their colour: a phone draws a few big pieces much faster than many small ones.
 * A group inside it moves by itself, so it is joined on its own. keep: pieces that hide or change shape.
 */
export function weld(group, keep = []) {
  const sets = new Map();
  for (const m of group.children) {
    if (m.isGroup) weld(m, keep); if (!m.isMesh || m.material.map || keep.includes(m)) continue;
    const k = m.material, key = [k.roughness, k.metalness, k.side, k.emissive.getHex(), m.castShadow, m.receiveShadow].join(); sets.set(key, [...(sets.get(key) ?? []), m]);
  }
  for (const list of sets.values()) {
    if (list.length < 2) continue; const pos = [], nor = [], col = [], idx = [];
    for (const m of list) { m.updateMatrix(); const g = m.geometry.applyMatrix4(m.matrix), n = pos.length / 3, c = m.material.color, count = g.attributes.position.count;
      for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); for (let i = 0; i < count; i++) col.push(c.r, c.g, c.b); if (g.index) for (const i of g.index.array) idx.push(n + i); else for (let i = 0; i < count; i++) idx.push(n + i); group.remove(m); }
    const g = new THREE.BufferGeometry(); for (const [name, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(idx);
    const k = list[0].material.clone(); k.color.set('#ffffff'); k.vertexColors = true; const m = new THREE.Mesh(g, k); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; group.add(m);
  }
}

export function sheetOf(rows, material) { // rows of equal length -> surface
  const n = rows[0].length, pos = rows.flat(2), idx = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

export function wake(stern = 4.3, half = 0.55) {
  const N = 46, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 2 * 3), al = new Float32Array(N * 2 * 2), idx = [];
  for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(al, 2)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aA; varying vec2 vA; varying vec3 vP; void main() { vA = aA; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vA; varying vec3 vP;
      float h21(vec2 p) { vec3 k = fract(vec3(mod(p, 289.0).xyx) * 0.1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
      void main() { float rim = smoothstep(0.35, 0.9, abs(vA.y)) * (1.0 - smoothstep(0.92, 1.0, abs(vA.y))), n = vn(vP.xz * 3.3) * 0.5 + vn(vP.xz * 9.0) * 0.32 + vn(vP.xz * 21.0) * 0.18;
        gl_FragColor = vec4(vec3(0.88, 0.94, 0.95), vA.x * (0.30 + rim * 0.6) * (1.0 - smoothstep(0.8, 1.0, abs(vA.y))) * smoothstep(0.62 - vA.x * 0.34, 0.80 - vA.x * 0.2, n)); 
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = -2; let trail = [];
  return { mesh, reset() { trail = []; }, update(s, hgt) {
    const last = trail[0], sx = s.x - Math.sin(s.psi) * stern, sy = s.y - Math.cos(s.psi) * stern;
    if (!last || Math.hypot(last.x - sx, last.y - sy) > 1.1) { trail.unshift({ x: sx, y: sy, a: s.psi, t: s.t, u: Math.max(0, s.u) }); trail.length = Math.min(trail.length, N - 1); }
    for (let i = 0; i < N; i++) {
      const e = i === 0 ? { x: sx, y: sy, a: s.psi, t: s.t, u: Math.max(0, s.u) } : trail[Math.min(i - 1, trail.length - 1)], age = s.t - e.t, w = half + age * 0.26 * Math.min(1.6, e.u);
      for (const k of [0, 1]) { const q = k ? 1 : -1, x = e.x + Math.cos(e.a) * w * q, y = e.y - Math.sin(e.a) * w * q; pos.set([x, wave(x, y, s.t, hgt, s.windBase) + 0.03, -y], (i * 2 + k) * 3); al.set([Math.max(0, 1 - age / 11) * Math.min(1, e.u / 3.4) * Math.min(1, 0.35 + age * 0.8), q], (i * 2 + k) * 2); }
    }
    g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = true;
  } };
}

export function buoy(n) {
  const k = new THREE.Group(), m = mat('#ff5a12', 0.45, { emissive: '#5a1600' }), body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 1.7, 20), m); body.position.y = 0.65;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 31, 0, 7); x.fill(); x.fillStyle = '#17324a'; x.font = 'bold 44px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText(n, 32, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); tag.position.y = 3.1; tag.scale.setScalar(1.5);
  const ptr = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), new THREE.MeshBasicMaterial({ color: '#ffd23c' })); ptr.rotation.x = Math.PI; ptr.position.y = 4.8;
  k.add(body, tag, ptr); return { k, ptr, m };
}
