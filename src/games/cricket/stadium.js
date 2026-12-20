// Cricket stadium: outfield, pitch, stumps, rope, ad boards, stands, crowd, floodlights, big screen.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

export const BOUNDARY = 65;
export const CREASE = 8.84; // popping crease distance from pitch centre
export const STUMPS_Z = 10.06;

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function grassTexture() {
  return canvasTex(1024, 1024, (g, w, h) => {
    // mowing stripes along the pitch direction plus fine noise
    const stripes = 14;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? '#3f8a2c' : '#4b9c34';
      g.fillRect(0, (i * h) / stripes, w, h / stripes + 1);
    }
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 18;
      img.data[i] += n; img.data[i + 1] += n * 1.2; img.data[i + 2] += n * 0.6;
    }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 2500; k++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(20,60,10,.18)' : 'rgba(140,200,90,.12)';
      g.fillRect(Math.random() * w, Math.random() * h, 1, 3 + Math.random() * 3);
    }
  });
}

function pitchTexture() {
  return canvasTex(256, 1024, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, '#b9a679'); grd.addColorStop(0.5, '#d1bf8f'); grd.addColorStop(1, '#b9a679');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 9000; k++) {
      const v = Math.random();
      g.fillStyle = v < 0.5 ? 'rgba(120,100,60,.12)' : 'rgba(255,245,210,.1)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // worn footmarks near each crease
    for (const y of [0.1, 0.9]) {
      for (let k = 0; k < 60; k++) {
        g.fillStyle = 'rgba(110,90,55,.18)';
        g.beginPath(); g.ellipse(w * (0.3 + Math.random() * 0.4), h * (y + (Math.random() - 0.5) * 0.08), 6 + Math.random() * 8, 4 + Math.random() * 6, 0, 0, 7); g.fill();
      }
    }
    // creases: pitch is 22.6m tall in texture (1024px) -> px per metre
    const ppm = h / 22.6;
    const zToY = (z) => h / 2 - z * ppm;
    g.strokeStyle = '#ffffff'; g.lineWidth = 3;
    for (const s of [1, -1]) {
      const pop = zToY(s * CREASE), bowl = zToY(s * STUMPS_Z);
      g.beginPath(); g.moveTo(0, pop); g.lineTo(w, pop); g.stroke();
      g.beginPath(); g.moveTo(w * 0.24, bowl); g.lineTo(w * 0.76, bowl); g.stroke();
      for (const x of [w * 0.24, w * 0.76]) { g.beginPath(); g.moveTo(x, pop + s * 22); g.lineTo(x, bowl - s * 12); g.stroke(); }
    }
  });
}

function adTexture(i, night) {
  const ads = [
    ['PLAY ARCADE', '#0b2a6b', '#ffd23f'], ['CRICKET 2026', '#b3121a', '#ffffff'], ['SIX!', '#0d6b3a', '#ffffff'],
    ['FOUR!', '#ff6a00', '#14161a'], ['WICKET!', '#14161a', '#ff4fd8'], ['PLAY ARCADE', '#ffffff', '#1d3a8f'], ['GO GREEN', '#0a6b45', '#f2c230'], ['FAIR PLAY', '#4b0f8a', '#ffffff'],
  ];
  const [txt, bg, fg] = ads[i % ads.length];
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = '800 44px "Baloo 2", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, w / 2, h / 2 + 2);
    if (night) { g.fillStyle = 'rgba(255,255,255,.08)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1); }
  });
}

export function buildStadium(renderer, { light, colorsA, colorsB, quality }) {
  const scene = new THREE.Scene();
  const night = light === 'night';
  const dusk = light === 'dusk';

  // ---- sky & light ----
  let sunDir;
  if (!night) {
    const sky = new Sky();
    sky.scale.setScalar(5000);
    const u = sky.material.uniforms;
    u.turbidity.value = dusk ? 5 : 3;
    u.rayleigh.value = dusk ? 2.4 : 2.0;
    u.mieCoefficient.value = dusk ? 0.006 : 0.0025;
    u.mieDirectionalG.value = 0.85;
    sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(dusk ? 84 : 38), THREE.MathUtils.degToRad(dusk ? 250 : 210));
    u.sunPosition.value.copy(sunDir);
    scene.add(sky);
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    const s2 = new Sky(); s2.scale.setScalar(100);
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) s2.material.uniforms[k].value = u[k].value;
    s2.material.uniforms.sunPosition.value.copy(sunDir);
    es.add(s2);
    scene.environment = pm.fromScene(es, 0.04, 0.1, 1000).texture;
    pm.dispose();
    scene.fog = new THREE.Fog(dusk ? '#c79a86' : '#bcd3ea', 300, 1200);
  } else {
    // night sky dome with stars
    const geo = new THREE.SphereGeometry(1500, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){ float y = max(vP.y, 0.0); vec3 c = mix(vec3(0.05,0.07,0.16), vec3(0.008,0.01,0.03), pow(y, 0.5));
          vec3 q = floor(vP * 420.0); float s = step(0.9975, h(q)) * y; c += vec3(s);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    scene.add(new THREE.Mesh(geo, mat));
    scene.environment = null;
    scene.fog = new THREE.Fog('#0a0f22', 260, 1100);
  }

  const key = new THREE.DirectionalLight(night ? '#f4f7ff' : dusk ? '#ffc48a' : '#fff4e0', night ? 2.6 : dusk ? 3.0 : 4.6);
  if (night) key.position.set(60, 120, -40); else key.position.copy(sunDir).multiplyScalar(120);
  key.castShadow = true;
  const sm = quality === 'high' ? 2048 : 1024;
  key.shadow.mapSize.set(sm, sm);
  Object.assign(key.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 10, far: 400 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  if (night) {
    const fill = new THREE.DirectionalLight('#e8eeff', 1.4);
    fill.position.set(-70, 110, 50);
    scene.add(fill);
  }
  scene.add(new THREE.HemisphereLight(night ? '#c9d6ff' : '#cfe3ff', night ? '#1a2a12' : '#3d5a2a', night ? 1.1 : 0.9));

  // ---- outfield ----
  const grass = grassTexture();
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(1.4, 1.4);
  const field = new THREE.Mesh(new THREE.CircleGeometry(BOUNDARY + 9, 128), new THREE.MeshStandardMaterial({ map: grass, roughness: 0.95 }));
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);
  // outer apron
  const apron = new THREE.Mesh(new THREE.RingGeometry(BOUNDARY + 9, 95, 96), new THREE.MeshStandardMaterial({ color: '#2f6b25', roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.01; apron.receiveShadow = true;
  scene.add(apron);

  // pitch
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 22.6), new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.9 }));
  pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.012; pitch.receiveShadow = true;
  scene.add(pitch);
  // 30-yard circle (dashed)
  const dashMat = new THREE.MeshBasicMaterial({ color: '#f4f4f4' });
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const d = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.9), dashMat);
    d.rotation.x = -Math.PI / 2; d.rotation.z = -a;
    d.position.set(Math.sin(a) * 27.4, 0.015, Math.cos(a) * 27.4);
    scene.add(d);
  }

  // stumps
  const stumpMat = new THREE.MeshStandardMaterial({ color: '#f2ead8', roughness: 0.4 });
  const stumpsGroups = {};
  for (const s of [1, -1]) {
    const g = new THREE.Group();
    const stumps = [];
    for (const x of [-0.114, 0, 0.114]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.711, 10), stumpMat);
      st.position.set(x, 0.355, 0); st.castShadow = true;
      g.add(st); stumps.push(st);
    }
    const bails = [];
    for (const x of [-0.057, 0.057]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.11, 6), stumpMat);
      b.rotation.z = Math.PI / 2; b.position.set(x, 0.72, 0);
      g.add(b); bails.push(b);
    }
    g.position.z = s * STUMPS_Z;
    scene.add(g);
    stumpsGroups[s] = { g, stumps, bails };
  }

  // boundary rope + ad boards
  const ropeCols = [colorsA.kit, colorsB.kit, '#ffffff'];
  for (let i = 0; i < 48; i++) {
    const a0 = (i / 48) * Math.PI * 2;
    const seg = new THREE.Mesh(new THREE.TorusGeometry(BOUNDARY, 0.16, 6, 8, (Math.PI * 2) / 48), new THREE.MeshStandardMaterial({ color: ropeCols[i % 3], roughness: 0.6 }));
    seg.rotation.x = -Math.PI / 2; seg.rotation.z = a0;
    seg.position.y = 0.12;
    scene.add(seg);
  }
  const boardR = BOUNDARY + 6;
  const nBoards = 44;
  for (let i = 0; i < nBoards; i++) {
    const a = (i / nBoards) * Math.PI * 2;
    const tex = adTexture(i, night);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: night ? 0.9 : dusk ? 0.35 : 0.05, roughness: 0.5 });
    const w = (2 * Math.PI * boardR) / nBoards - 0.2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, 0.15), [mat, mat, mat, mat, mat, mat]);
    b.position.set(Math.sin(a) * boardR, 0.48, Math.cos(a) * boardR);
    b.rotation.y = a + Math.PI;
    scene.add(b);
  }

  // sight screens behind each end (white for Tests, black for coloured-ball cricket)
  const ssMat = new THREE.MeshStandardMaterial({ color: light === 'day' ? '#f5f5f0' : '#101114', roughness: 0.8 });
  for (const s of [1, -1]) {
    const sc = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 0.6), ssMat);
    sc.position.set(0, 4.5, s * (BOUNDARY + 12));
    sc.castShadow = true;
    scene.add(sc);
  }

  // ---- stands (stepped bowl) ----
  const standMat = new THREE.MeshStandardMaterial({ color: night ? '#3a3f4c' : '#8f949c', roughness: 0.9 });
  const seatColsA = new THREE.Color(colorsA.kit), seatColsB = new THREE.Color(colorsB.kit);
  const tiers = 14, r0 = BOUNDARY + 14, step = 2.0, rise = 1.25;
  const pts = [new THREE.Vector2(r0 - 2, 0)];
  for (let k = 0; k < tiers; k++) {
    pts.push(new THREE.Vector2(r0 + k * step, k * rise + 1.4));
    pts.push(new THREE.Vector2(r0 + (k + 1) * step, k * rise + 1.4));
  }
  pts.push(new THREE.Vector2(r0 + tiers * step, tiers * rise + 6));
  pts.push(new THREE.Vector2(r0 + tiers * step + 3, tiers * rise + 6));
  pts.push(new THREE.Vector2(r0 + tiers * step + 3, 0));
  const gapA = 0.13; // gaps behind the sight screens
  const bowlSegs = [[gapA, Math.PI - gapA * 2], [Math.PI + gapA, Math.PI - gapA * 2]];
  for (const [start, len] of bowlSegs) {
    const geo = new THREE.LatheGeometry(pts, 96, start, len);
    const m = new THREE.Mesh(geo, standMat);
    m.material.side = THREE.DoubleSide;
    m.receiveShadow = true;
    scene.add(m);
    // roof canopy
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(r0 + tiers * step + 3, r0 + tiers * step - 12, 2, 96, 1, true, start, len), new THREE.MeshStandardMaterial({ color: night ? '#1d212a' : '#dfe3e8', roughness: 0.6, side: THREE.DoubleSide, metalness: 0.3 }));
    roof.position.y = tiers * rise + 14;
    scene.add(roof);
  }

  // ---- crowd ----
  const crowdN = quality === 'high' ? 11000 : 4200;
  const personGeo = new THREE.BoxGeometry(0.5, 0.9, 0.35);
  personGeo.translate(0, 0.45, 0);
  const head = new THREE.SphereGeometry(0.17, 8, 6);
  head.translate(0, 1.07, 0);
  const merged = mergeGeos([personGeo, head]);
  const crowdUniforms = { uTime: { value: 0 }, uExcite: { value: 0.15 }, uMexican: { value: -10 } };
  const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  crowdMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, crowdUniforms);
    sh.vertexShader = 'uniform float uTime; uniform float uExcite; uniform float uMexican;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 cw = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
       float seed = fract(sin(dot(cw.xz, vec2(12.9898,78.233))) * 43758.5453);
       float ang = atan(cw.x, cw.z);
       float wave = smoothstep(0.5, 0.0, abs(mod(ang - uMexican + 3.14159, 6.28318) - 3.14159));
       float jump = max(0.0, sin(uTime * (6.0 + seed * 5.0) + seed * 30.0)) * (uExcite * (0.35 + seed * 0.4));
       transformed.y += jump + wave * 0.6;
       transformed.x += sin(uTime * 1.3 + seed * 20.0) * 0.03;`
    );
  };
  const crowd = new THREE.InstancedMesh(merged, crowdMat, crowdN);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const palettes = [colorsA.crowd, colorsB.crowd, ['#ffffff', '#dddddd', '#2a2a2a', '#c94040', '#3a6fd0', '#e8c547']];
  let n = 0;
  for (let tries = 0; n < crowdN && tries < crowdN * 4; tries++) {
    const k = Math.floor(Math.random() * tiers);
    const a = Math.random() * Math.PI * 2;
    const rel = ((a % Math.PI) + Math.PI) % Math.PI;
    if (rel < gapA + 0.02 || rel > Math.PI - gapA - 0.02) continue; // sight-screen gaps (stands start at +PI/2)
    const ra = r0 + k * step + step * 0.5 + (Math.random() - 0.5) * 0.4;
    const y = k * rise + 1.4;
    const ax = a;
    const x = Math.sin(ax) * ra, z = Math.cos(ax) * ra;
    m4.makeRotationY(ax + Math.PI);
    m4.setPosition(x, y, z);
    const s = 0.9 + Math.random() * 0.25;
    m4.scale(new THREE.Vector3(s, s, s));
    crowd.setMatrixAt(n, m4);
    // home fans on one side, away on the other, neutrals mixed in
    const side = Math.sin(ax) > 0 ? 0 : 1;
    const pal = Math.random() < 0.72 ? palettes[side] : palettes[2];
    col.set(pal[Math.floor(Math.random() * pal.length)]);
    col.multiplyScalar(night ? 0.75 : 1);
    crowd.setColorAt(n, col);
    n++;
  }
  crowd.count = n;
  crowd.instanceColor.needsUpdate = true;
  scene.add(crowd);

  // ---- floodlight towers ----
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fffbe8', emissiveIntensity: night ? 6 : dusk ? 3 : 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: '#6c7078', metalness: 0.8, roughness: 0.4 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const r = r0 + tiers * step + 12;
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, 62, 8), steel);
    pole.position.y = 31;
    g.add(pole);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 0.8), steel);
    panel.position.y = 63;
    g.add(panel);
    for (let rr = 0; rr < 3; rr++) for (let cc = 0; cc < 5; cc++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.6, 0.3), lampMat);
      l.position.set(-4.8 + cc * 2.4, 61 + rr * 2.1, 0.5);
      g.add(l);
    }
    g.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    g.rotation.y = a + Math.PI;
    scene.add(g);
  }

  // ---- big screen ----
  const scr = document.createElement('canvas');
  scr.width = 1024; scr.height = 512;
  const scrTex = new THREE.CanvasTexture(scr);
  scrTex.colorSpace = THREE.SRGBColorSpace;
  const scrMat = new THREE.MeshStandardMaterial({ map: scrTex, emissive: '#ffffff', emissiveMap: scrTex, emissiveIntensity: night ? 1.2 : 0.8 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), scrMat);
  const sa = Math.PI * 0.62;
  const sr = r0 + tiers * step + 4;
  screen.position.set(Math.sin(sa) * sr, tiers * rise + 18, Math.cos(sa) * sr);
  screen.lookAt(0, 8, 0);
  scene.add(screen);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(27.5, 14.5, 0.8), steel);
  frame.position.copy(screen.position).add(new THREE.Vector3(Math.sin(sa), 0, Math.cos(sa)).multiplyScalar(0.5));
  frame.lookAt(0, 8, 0);
  scene.add(frame);

  function drawScreen(lines, flash = null) {
    const g = scr.getContext('2d');
    g.fillStyle = '#05070d'; g.fillRect(0, 0, 1024, 512);
    if (flash) {
      g.fillStyle = flash.bg; g.fillRect(0, 0, 1024, 512);
      g.fillStyle = flash.fg;
      g.font = '900 220px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(flash.text, 512, 270);
    } else {
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillStyle = '#ffd23f'; g.font = '800 70px Arial, sans-serif';
      g.fillText(lines[0] || '', 40, 30);
      g.fillStyle = '#ffffff'; g.font = '700 54px Arial, sans-serif';
      for (let i = 1; i < lines.length; i++) g.fillText(lines[i], 40, 40 + i * 78);
    }
    scrTex.needsUpdate = true;
  }

  return {
    scene, key, crowd, crowdUniforms, stumpsGroups, drawScreen,
    update(t) { crowdUniforms.uTime.value = t; },
  };
}

function mergeGeos(geos) {
  const pos = [], nor = [], idx = [];
  let off = 0;
  for (const g of geos) {
    const gi = g.index ? g : g.toNonIndexed();
    const p = gi.attributes.position.array, n = gi.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    if (gi.index) for (const v of gi.index.array) idx.push(v + off);
    off += p.length / 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
