// The 3D bay. Everything is drawn by code: no images, models or fonts are loaded.
// three: x east, y up, z south. The simulation is never changed from here.
import * as THREE from 'three';
import { WAVES, wave, waveHeight, GUSTS, FLAP } from './sim.js';

const SUN = new THREE.Vector3(-0.80, 0.46, 0.38).normalize();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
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
  [-30, 560, 250, 95, 1], [330, 430, 190, 70, 2], [-400, 330, 200, 80, 3], [470, 60, 170, 52, 4],
  [-460, -30, 150, 44, 5], [180, 650, 260, 130, 6], [-250, 620, 240, 120, 7],
];

function water(quality, high) {
  const n = high ? 168 : 104, g = new THREE.PlaneGeometry(2, 2, n, n), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { // dense near the boat, sparse at the horizon
    const f = (t) => Math.sign(t) * (Math.abs(t) * 26 + Math.abs(t) ** 5 * 2600);
    p.setXYZ(i, f(p.getX(i)), 0, -f(p.getY(i)));
  }
  const waves = WAVES.map(([off, len, share]) => new THREE.Vector4(off, 2 * Math.PI / len, share, Math.sqrt(9.81 * 2 * Math.PI / len)));
  const m = new THREE.ShaderMaterial({
    defines: { OCT: quality === 'low' ? 3 : 4, NG: GUSTS, NL: LAND.length },
    uniforms: {
      uSun: { value: SUN }, uT: { value: 0 }, uH: { value: 0.2 }, uDir: { value: 0 }, uC: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector4(0, 0, 0, 0) }, uWind: { value: 5 },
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
        p.y = h * uH * smoothstep(110.0, 30.0, d);
        vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uT, uH, uDir, uWind; uniform vec4 uB; uniform vec4 uW[4]; uniform vec4 uG[NG]; uniform vec3 uL[NL];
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
        float hull = length(l / vec2(0.78, 2.15)); float dark = exp(-hull * hull * 0.8) * 0.65;
        vec3 c = mix(body, sky(r) * mix(0.68, 1.0, lit), fres * (1.0 - dark)) * (1.0 - dark * 0.45);
        float sp = max(dot(r, uSun), 0.0);
        c += vec3(1.0, 0.90, 0.72) * (pow(sp, 500.0) * 7.0 + pow(sp, 50.0) * 0.16) * (1.0 - gust * 0.5) * lit;
        float fine = nd(q * 3.1 + down * uT * 0.5).x * 0.6 + nd(q * 8.3).x * 0.4;
        float cap = smoothstep(0.70, 1.0, crest * 0.62 + nd(q * vec2(0.45, 0.45) + down * uT * 0.5).x * 0.6) * smoothstep(4.6, 8.0, uWind * (1.0 + gust * 0.35)) * smoothstep(0.38, 0.62, fine) * (1.0 - smoothstep(30.0, 60.0, cameraPosition.y) * 0.7);
        float lace = (1.0 - smoothstep(0.0, 5.0, abs(shore + sin(uT * 0.6 + edge * 9.0) * 2.0 - 1.5))) * smoothstep(0.35, 0.75, nd(q * 0.6).x);
        float bowf = (1.0 - smoothstep(1.05, 1.55, hull)) * smoothstep(-0.9, 1.5, l.y) * clamp((uB.w - 1.2) * 0.45, 0.0, 1.0) * smoothstep(0.30, 0.62, fine);
        c = mix(c, vec3(0.84, 0.91, 0.94) * mix(0.72, 1.0, lit), clamp(cap * 0.8 / (1.0 + dist * 0.01) + lace * 0.8 + bowf, 0.0, 0.92));
        c = mix(c, vec3(0.55, 0.72, 0.85), smoothstep(260.0, 1500.0, dist) * 0.92);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -3;
  return mesh;
}

function skyDome(high) {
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
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), m); mesh.frustumCulled = false; mesh.renderOrder = 1;
  return mesh;
}

const heightAt = ([, , r, h, seed], px, py) => { // px, py from the middle, in metres
  const d = Math.hypot(px, py) / r, a = Math.atan2(py, px), rim = 0.82 + 0.3 * fbm(Math.cos(a) * 1.7 + seed * 9, Math.sin(a) * 1.7 + seed);
  const k = THREE.MathUtils.clamp(1 - d / rim, -0.3, 1);
  if (k <= 0) return k * 25;
  const ridge = 1 - Math.abs(fbm(px / 85 + seed * 3, py / 85) * 2 - 1);
  return h * k ** 0.85 * (0.35 + 0.8 * ridge) + fbm(px / 18, py / 18 + seed) * 5 * Math.min(1, k * 6);
};

function land(scene, high) {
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
    for (let i = 0; i < (high ? 620 : 300); i++) {
      const a = hash(i + L[4] * 31) * 6.283, d = Math.sqrt(hash(i * 3 + L[4])) * L[2] * 0.95, x = Math.cos(a) * d, y = Math.sin(a) * d, h = heightAt(L, x, y);
      if (h > 3.5 && h < L[3] * 0.8 && fbm(x / 40, y / 40 + L[4]) > 0.36) trees.push([L[0] + x, h, -L[1] - y, 2.6 + hash(i * 7) * 4, hash(i * 11)]);
    }
  }
  const village = (L, a, count, spread) => { for (let i = 0; i < count; i++) {
    const b = a + (hash(i * 5 + a) - 0.5) * spread;
    for (let d = L[2] * 1.1; d > 0; d -= 1.5) { const x = Math.cos(b) * d, y = Math.sin(b) * d, h = heightAt(L, x, y); if (h > 3 + hash(i * 9) * 20) { homes.push([L[0] + x, h, -L[1] - y, b, i]); break; } }
  } };
  village(LAND[0], -1.5, 58, 0.62); village(LAND[1], -2.25, 30, 0.6); village(LAND[2], -0.6, 22, 0.5);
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

const mat = (color, rough = 0.55, extra) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const between = (a, b, r, m) => { const d = b.clone().sub(a), k = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m); k.position.copy(a).addScaledVector(d, 0.5); k.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return k; };

function sheetOf(rows, material) { // rows of equal length -> surface
  const n = rows[0].length, pos = rows.flat(2), idx = [];
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

const LEN = 4.2, NU = 16, NV = 20, FOOT = 2.62, LUFF = 4.75;
function sailPicture(color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#fbfaf5'; x.fillRect(0, 0, 256, 512);
  x.fillStyle = color; x.fillRect(0, 0, 256, 92); x.globalAlpha = 0.85; x.fillRect(0, 108, 256, 12); x.globalAlpha = 1;
  x.strokeStyle = 'rgba(40,60,80,.16)'; x.lineWidth = 2; for (let i = 1; i < 8; i++) { x.beginPath(); x.moveTo(0, i * 64); x.lineTo(256, i * 64 - 14); x.stroke(); }
  x.fillStyle = 'rgba(40,60,80,.2)'; for (const y of [150, 270, 390]) x.fillRect(110, y, 146, 6);
  x.fillStyle = '#17324a'; x.font = 'bold 62px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText('29', 112, 240);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function boat() {
  const all = new THREE.Group(), white = mat('#f7f5ee', 0.32, { side: THREE.DoubleSide }), deckM = mat('#e9e3d2', 0.7, { side: THREE.DoubleSide }), stripe = mat('#e0552b', 0.4, { side: THREE.DoubleSide });
  const metal = mat('#c9d1d6', 0.35, { metalness: 0.55 }), wood = mat('#8a5a33', 0.6), dark = mat('#28343c', 0.6);
  const st = (t) => { const b = t < 0.62 ? 0.03 + 0.69 * Math.sin(Math.PI / 2 * (t / 0.62)) ** 0.82 : 0.72 - 0.12 * ((t - 0.62) / 0.38) ** 1.6; return { b, h: 0.36 + 0.16 * (1 - t) ** 2, d: 0.17 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.95)) ** 0.7, z: (t - 0.52) * LEN }; };
  const hull = [], band = [], N = 26;
  for (let i = 0; i <= N; i++) {
    const { b, h, d, z } = st(i / N), row = [];
    const rake = (1 - Math.min(1, i / N * 6)) * 0.22;
    for (let j = -9; j <= 9; j++) { const a = Math.abs(j) / 9; row.push([Math.sign(j) * b * Math.sin(a * Math.PI / 2) ** 0.72, -d + (h + d) * a ** 2.1, z + rake * (1 - a)]); }
    hull.push(row);
    band.push([[-b * 1.004, h - 0.1, z], [-b * 1.012, h - 0.02, z]]);
  }
  all.add(sheetOf(hull, white), sheetOf(band, stripe), sheetOf(band.map((r) => r.map(([x, y, z]) => [-x, y, z])), stripe));
  const { b: tb, h: th, z: tz } = st(1); const tr = hull[N]; // transom
  all.add(sheetOf([tr, tr.map(([x]) => [x, th, tz])], white));
  const deck = [], row = (t, open) => { const { b, h, z } = st(t), c = open ? Math.min(0.47, b * 0.7) : 0.02, f = open ? 0.13 : h + 0.045; deck.push([[-b, h, z], [-c, h + 0.045, z], [-c * 0.94, f, z], [0, f, z], [c * 0.94, f, z], [c, h + 0.045, z], [b, h, z]]); };
  for (let i = 0; i <= 10; i++) row(i / 10 * 0.42, false); for (let i = 0; i <= 8; i++) row(0.42 + i / 8 * 0.5, true); row(0.921, false); row(1, false);
  const top = sheetOf(deck, deckM); all.add(top);
  all.add(between(V(-tb, th + 0.02, tz - 0.1), V(tb, th + 0.02, tz - 0.1), 0.012, metal));
  const mz = -0.95, mast = between(V(0, 0.2, mz), V(0, 6.0, mz), 0.034, metal); all.add(mast);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.0, 0.42), wood); board.position.set(0, -0.55, -0.1); all.add(board);

  const rud = new THREE.Group(); rud.position.set(0, 0.32, tz + 0.05);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.95, 0.26), wood); blade.position.set(0, -0.45, 0.12);
  rud.add(blade, between(V(0, 0.14, 0.05), V(0, 0.2, -0.95), 0.018, wood)); all.add(rud);

  const rig = new THREE.Group(); rig.position.set(0, 0, mz); all.add(rig);
  rig.add(between(V(0, 0.98, 0), V(0, 0.94, FOOT + 0.12), 0.027, metal));
  const g = new THREE.PlaneGeometry(1, 1, NU, NV);
  const tex = sailPicture('#e0552b'), sm = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.2 });
  const sail = new THREE.Mesh(g, sm); sail.frustumCulled = false; rig.add(sail);
  const tails = [0.35, 0.55].map((v) => { const k = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.035).translate(0.15, 0, 0), new THREE.MeshBasicMaterial({ color: v < 0.5 ? '#d01f2e' : '#0a8a4a', side: THREE.DoubleSide })); rig.add(k); return { k, v }; });
  const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: '#1b2a33' })); rope.frustumCulled = false; all.add(rope);
  const vane = new THREE.Group(); vane.position.set(0, 6.05, mz); const fl = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 6).rotateX(-Math.PI / 2), mat('#ffcf33', 0.6, { emissive: '#7a5a00' })); vane.add(fl); all.add(vane);

  // the sailor always wears a lifejacket
  const man = new THREE.Group(), skin = mat('#d99a6c', 0.8), suit = mat('#1d3f5a', 0.85), vest = mat('#ff6a1a', 0.75);
  const body = new THREE.Group(); man.add(body);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.155, 0.3, 4, 10), vest); torso.position.y = 0.33; torso.scale.z = 1.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin); head.position.y = 0.76;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 8, 0, 6.2832, 0, 1.5), mat('#f4f7f8', 0.8)); cap.position.y = 0.775;
  const peak = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.015, 0.13), cap.material); peak.position.set(-0.03, 0.79, -0.14);
  body.add(torso, head, cap, peak, between(V(-0.05, 0.5, 0.2), V(-0.42, 0.26, 0.3), 0.045, suit), between(V(-0.05, 0.5, -0.2), V(-0.4, 0.3, -0.12), 0.045, suit));
  man.add(between(V(0, 0.08, -0.1), V(-0.46, 0.06, -0.12), 0.07, suit), between(V(0, 0.08, 0.1), V(-0.46, 0.06, 0.12), 0.07, suit), between(V(-0.46, 0.06, -0.12), V(-0.56, -0.26, -0.12), 0.06, suit), between(V(-0.46, 0.06, 0.12), V(-0.56, -0.26, 0.12), 0.06, suit));
  all.add(man);
  all.rotation.order = 'YXZ'; all.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); for (const m of [top, ...tails.map((t) => t.k)]) m.castShadow = false; sail.receiveShadow = false; // the hull already throws the shadow of the deck; on the sail its own shadow has steps
  const face = V(1, 0, 0), turn = new THREE.Quaternion();

  return { all, glow(eye) { rig.getWorldQuaternion(turn); face.set(1, 0, 0).applyQuaternion(turn); const sunSide = face.dot(SUN), mySide = face.dot(eye) / eye.length(); sm.emissiveIntensity = THREE.MathUtils.clamp(0.2 - Math.sign(mySide) * sunSide * Math.min(1, Math.abs(mySide) * 6) * 0.34, 0.1, 0.46); }, setColor(c) { const t = sailPicture(c); sm.map.dispose(); sm.map = sm.emissiveMap = t; stripe.color.set(c); }, pose(s, time) {
    rud.rotation.y = s.rudder * 0.6; rig.rotation.y = -s.boom;
    const p = g.attributes.position, side = -Math.sign(s.alpha) || 1, angle = Math.abs(s.alpha), power = THREE.MathUtils.clamp(angle / 0.2, 0, 1), flap = (0.07 + 0.17 * Math.max(0, 1 - angle / FLAP)) * THREE.MathUtils.smoothstep(FLAP * 1.06 - angle, 0, FLAP * 0.08) + (s.stall ? 0.012 : 0), va = s.aw.speed;
    const at = (u, v) => { // u along the boom, v up the mast
      // a full leech, the deepest part 43% behind the mast, and a top that opens to leeward
      const chord = FOOT * (1 - v) + 0.42 * Math.sin(Math.PI * v ** 0.85) + 0.12 * v, twist = side * power * (0.03 + 0.21 * v), si = Math.sin(twist), co = Math.cos(twist);
      const belly = side * power * chord * (0.10 + 0.065 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1))) * u * (1 - u) ** 1.35 * 4.97;
      const off = belly + flap * u * (Math.sin(time * (7 + va) - u * 5 + v * 4) + 0.35 * Math.sin(time * (12 + va * 1.6) - u * 11)) * (0.4 + v), along = u * chord;
      return [along * si + off * co, 1.02 + v * LUFF + (1 - v) * u * 0.04, along * co - off * si + 0.03];
    };
    for (let j = 0, i = 0; j <= NV; j++) for (let k = 0; k <= NU; k++, i++) { const [x, y, z] = at(k / NU, 1 - j / NV); p.setXYZ(i, x, y, z); }
    p.needsUpdate = true; g.computeVertexNormals();
    for (const { k, v } of tails) { const [x, y, z] = at(0.24, v); k.position.set(x + side * 0.03, y, z); const wild = s.luff ? 1.1 : s.stall ? 1.3 : 0.06; k.rotation.set(0, -Math.PI / 2 + Math.sin(time * 17 + v * 9) * wild * 0.4, Math.sin(time * 13 + v * 20) * wild); }
    const e = V(0, 0.92, FOOT * 0.92).applyAxisAngle(V(0, 1, 0), -s.boom), r = rope.geometry.attributes.position;
    r.setXYZ(0, e.x, e.y, e.z + mz); r.setXYZ(1, 0, th + 0.06, tz - 0.12); const cs = Math.sign(s.crew) || 1, seat = Math.min(Math.abs(s.crew), 0.6);
    r.setXYZ(2, cs * seat * 0.6, 0.62, 0.85); r.needsUpdate = true;
    vane.rotation.y = -s.aw.angle;
    man.position.set(cs * seat, seat > 0.35 ? 0.42 : 0.2 + seat * 0.6, 0.72); man.rotation.y = cs > 0 ? 0 : Math.PI;
    body.rotation.z = -THREE.MathUtils.clamp((Math.abs(s.crew) - 0.55) / 0.57, -0.2, 1) * 1.05; man.rotation.z = 0;
    if (s.capsized) { // the sailor floats upright by the stern, clear of the sail and the ropes
      const c = Math.cos(s.heel), k = Math.sin(s.heel); man.position.set(k * 0.38, -c * 0.38, 2.75); man.rotation.set(0, 0, s.heel); body.rotation.z = 0;
    }
  } };
}

function wake() {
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
    const last = trail[0], sx = s.x - Math.sin(s.psi) * 1.6, sy = s.y - Math.cos(s.psi) * 1.6;
    if (!last || Math.hypot(last.x - sx, last.y - sy) > 0.55) { trail.unshift({ x: sx, y: sy, a: s.psi, t: s.t, u: Math.max(0, s.u) }); trail.length = Math.min(trail.length, N - 1); }
    for (let i = 0; i < N; i++) {
      const e = i === 0 ? { x: sx, y: sy, a: s.psi, t: s.t, u: Math.max(0, s.u) } : trail[Math.min(i - 1, trail.length - 1)], age = s.t - e.t, w = 0.34 + age * 0.17 * Math.min(1.6, e.u);
      for (const k of [0, 1]) { const q = k ? 1 : -1, x = e.x + Math.cos(e.a) * w * q, y = e.y - Math.sin(e.a) * w * q; pos.set([x, wave(x, y, s.t, hgt, s.windBase) + 0.03, -y], (i * 2 + k) * 3); al.set([Math.max(0, 1 - age / 7) * Math.min(1, e.u / 2.4), q], (i * 2 + k) * 2); }
    }
    g.attributes.position.needsUpdate = g.attributes.aA.needsUpdate = true;
  } };
}

function buoy(n) {
  const k = new THREE.Group(), m = mat('#ff5a12', 0.45, { emissive: '#5a1600' }), body = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 1.7, 20), m); body.position.y = 0.65;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 31, 0, 7); x.fill(); x.fillStyle = '#17324a'; x.font = 'bold 44px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText(n, 32, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); tag.position.y = 3.1; tag.scale.setScalar(1.5);
  const ptr = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.9, 4), new THREE.MeshBasicMaterial({ color: '#ffd23c' })); ptr.rotation.x = Math.PI; ptr.position.y = 4.8;
  k.add(body, tag, ptr); return { k, ptr, m };
}

/** `kept` is the renderer of the previous view, when only the graphics level changes: a phone may refuse a second 3D context. */
export function createView(canvas, quality, kept) {
  const high = quality === 'high';
  const gl = kept ?? new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
  gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 1.0;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(55, 1, 0.3, 4000);
  scene.fog = new THREE.Fog(new THREE.Color(0.55, 0.72, 0.85), 160, 1750);
  scene.add(new THREE.HemisphereLight('#cfe6ff', '#4d6a70', 1.7)); const sun = new THREE.DirectionalLight('#fff0d6', 3.1); sun.position.copy(SUN).multiplyScalar(50); scene.add(sun, sun.target);
  gl.shadowMap.enabled = sun.castShadow = quality !== 'low'; sun.shadow.mapSize.setScalar(1024); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0008;
  let span = 0; const reach = (k) => { if (k === span) return; span = k; const c = sun.shadow.camera; c.left = c.bottom = -4.7 * k; c.right = c.top = 4.7 * k; c.near = 1; c.far = 62; c.updateProjectionMatrix(); };
  const sea = water(quality, high), dome = skyDome(high), b = boat(), wk = wake(); land(scene, high); scene.add(sea, dome, b.all, wk.mesh);
  let marks = [], pr = Math.min(devicePixelRatio || 1, quality === 'low' ? 1 : 2), w = 1, h = 1, yaw = null, look = V(0, 1, 0), swing = 0, fall = 0;
  // The shaders are built in the background: one long first frame can make a busy device switch 3D off.
  let built = false; const go = () => { built = true; }; gl.compileAsync(scene, cam).then(go, go); setTimeout(go, 8000);
  const size = () => { gl.setPixelRatio(pr); gl.setSize(w, h, false); };
  return {
    /** Empties the bay and hands the renderer to the next view. */
    clear() { scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); o.dispose?.(); }); gl.renderLists.dispose(); return gl; },
    info: () => ({ built, pr, calls: gl.info.render.calls, tris: gl.info.render.triangles }), setColor: b.setColor,
    resize(W, H) { w = Math.max(1, W); h = Math.max(1, H); cam.aspect = w / h; cam.fov = w < h ? 68 : 52; cam.updateProjectionMatrix(); size(); },
    /** Fewer pixels when the phone is slow. */
    lighter() { if (pr <= 0.75) return false; pr = Math.max(0.75, pr * 0.8); size(); return true; },
    reset(list) { for (const m of marks) scene.remove(m.k); marks = list.map(([x, y], i) => { const m = buoy(i + 1); m.k.position.set(x, 0, -y); m.x = x; m.y = y; scene.add(m.k); return m; }); wk.reset(); yaw = null; swing = 0; },
    turn(d) { swing = THREE.MathUtils.clamp(swing + d, -2.8, 2.8); }, release(dt) { swing *= Math.exp(-dt * 1.4); },
    render(s, mode, still, dt, panel) {
      if (s.capsized) { fall += (1.5 - fall) * Math.min(1, dt * 1.6); s.heel = Math.sign(s.heel) * Math.max(Math.abs(s.heel), fall); } else fall = 0;
      if (panel && w > 900) cam.setViewOffset(w, h, -230, 0, w, h); else cam.clearViewOffset();
      const hgt = waveHeight(s.tws0), u = sea.material.uniforms, W = (dx, dy) => wave(s.x + dx, s.y + dy, s.t, hgt, s.windBase), si = Math.sin(s.psi), co = Math.cos(s.psi);
      u.uT.value = s.t; u.uH.value = hgt; u.uDir.value = s.windBase; u.uWind.value = s.tws0; u.uC.value.set(s.x, -s.y); u.uB.value.set(s.x, s.y, s.psi, mode === 'top' ? 0 : s.u); dome.material.uniforms.uT.value = s.t;
      s.gusts.forEach((g, i) => u.uG.value[i].set(g.x, g.y, g.r, g.k * 1.35));
      const bow = W(si * 1.7, co * 1.7), stern = W(-si * 1.7, -co * 1.7), mid = (bow + stern + W(0, 0)) / 3, lift = Math.max(0, s.u - 2.7) * 0.03;
      b.all.position.set(s.x, mid + 0.02 + lift, -s.y); b.all.rotation.set(Math.atan2(bow - stern, 3.4) + lift * 0.8, -s.psi, -s.heel); b.pose(s, s.t);
      wk.mesh.visible = !s.capsized; wk.update(s, hgt);
      marks.forEach((m, i) => { m.k.position.y = wave(m.x, m.y, s.t, hgt, s.windBase) - 0.1; m.k.rotation.z = Math.sin(s.t * 1.3 + i) * 0.06; m.ptr.visible = i === s.next; m.ptr.position.y = 4.8 + (still ? 0 : Math.sin(s.t * 2.5) * 0.25); m.k.scale.setScalar(mode === 'top' ? 2 : 1); m.m.color.set(i < s.next ? '#4f8f62' : '#ff5a12'); });
      const P = b.all.position;
      if (mode === 'top') { cam.up.set(0, 0, -1); cam.position.set(s.x, w < h ? 105 : 74, -s.y); cam.lookAt(s.x, 0, -s.y); b.all.scale.setScalar(1.7); }
      else {
        b.all.scale.setScalar(1); cam.up.set(0, 1, 0);
        const want = still ? 0 : s.psi; if (yaw === null) yaw = want; let d = want - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * (1 - Math.exp(-dt * 1.9));
        const a = yaw + swing, back = w < h ? 9.6 : 8.4; cam.position.set(s.x - Math.sin(a) * back, 3.7, -s.y + Math.cos(a) * back);
        look.set(P.x + Math.sin(a) * 5, w < h ? 0.7 : h < 480 ? 0.75 : 1.3, P.z - Math.cos(a) * 5); cam.lookAt(look);
      }
      reach(b.all.scale.x); sun.target.position.set(P.x, P.y + 2.4 * span * Math.cos(s.heel), P.z); sun.position.copy(SUN).multiplyScalar(30).add(sun.target.position); b.glow(look.copy(cam.position).sub(P));
      u.uSh.value = sun.shadow.map?.depthTexture ?? null; u.uShM.value = sun.shadow.matrix; u.uShOn.value = u.uSh.value ? 1 : 0;
      if (built) gl.render(scene, cam);
    },
  };
}
