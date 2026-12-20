// The ruined courtyard at sunset: sky, lighting, terrain, ruins, fire, grass, embers.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { cobblestone, stoneBlocks, groundTex, glowSprite } from './textures.js';

export const ARENA_R = 18;

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const edge = Math.max(0, r - (ARENA_R + 4));
  let y = 0;
  y += Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.045 - 0.4) * 2.2;
  y += Math.sin(x * 0.13 - z * 0.11) * 0.6;
  const hills = Math.min(1, Math.max(0, (r - 45) / 90));
  y += hills * hills * (14 + Math.sin(Math.atan2(z, x) * 5) * 8);
  return y * Math.min(1, edge / 10) - 0.02;
}

export function buildWorld(renderer, quality) {
  const R = rng(7);
  const scene = new THREE.Scene();
  const colliders = [];

  // ---- sky + image-based lighting ----
  const sky = new Sky();
  sky.scale.setScalar(4500);
  const su = sky.material.uniforms;
  su.turbidity.value = 4;
  su.rayleigh.value = 2.6;
  su.mieCoefficient.value = 0.007;
  su.mieDirectionalG.value = 0.86;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 5), THREE.MathUtils.degToRad(200));
  su.sunPosition.value.copy(sunDir);
  scene.add(sky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new Sky();
  envSky.scale.setScalar(100);
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) envSky.material.uniforms[k].value = su[k].value;
  envSky.material.uniforms.sunPosition.value.copy(sunDir);
  envScene.add(envSky);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: '#3a2a22' }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -2;
  envScene.add(ground);
  scene.environment = pmrem.fromScene(envScene, 0.02, 0.1, 1000).texture;
  scene.environmentIntensity = 0.75;
  pmrem.dispose();

  scene.fog = new THREE.Fog('#b4806b', 35, 230);

  const sun = new THREE.DirectionalLight('#ffbe86', 3.4);
  sun.position.copy(sunDir).multiplyScalar(60);
  sun.castShadow = true;
  const sm = quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#9fb3e0', '#4a3022', 0.55));

  // ---- floor ----
  const cob = cobblestone(512, 10);
  const floorMat = new THREE.MeshStandardMaterial({ ...cob, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(ARENA_R + 1.6, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const stone = stoneBlocks(512, 1, 1);
  const stoneMat = (rx, ry) => {
    const m = new THREE.MeshStandardMaterial({ map: stone.map.clone(), normalMap: stone.normalMap.clone(), roughness: 0.92, normalScale: new THREE.Vector2(1.5, 1.5) });
    m.map.repeat.set(rx, ry); m.normalMap.repeat.set(rx, ry);
    m.map.needsUpdate = true; m.normalMap.needsUpdate = true;
    return m;
  };
  const curb = new THREE.Mesh(new THREE.TorusGeometry(ARENA_R + 1.6, 0.28, 10, 120), stoneMat(40, 1));
  curb.rotation.x = -Math.PI / 2; curb.scale.z = 0.6; curb.position.y = 0.05;
  curb.receiveShadow = true; curb.castShadow = true;
  scene.add(curb);

  // ---- terrain ----
  const gt = groundTex(512, 70);
  const tg = new THREE.PlaneGeometry(500, 500, 200, 200);
  tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i)));
  tg.computeVertexNormals();
  const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ ...gt, roughness: 1 }));
  terrain.position.y = -0.03;
  terrain.receiveShadow = true;
  scene.add(terrain);

  // ---- ruined walls ----
  const wallMats = [stoneMat(2, 1.4), stoneMat(1.5, 1.1)];
  for (let a = 0; a < 360; a += 11) {
    if ((a > 80 && a < 104) || R() < 0.18) continue; // gate gap + random breaches
    const ang = THREE.MathUtils.degToRad(a);
    const h = 1.4 + R() * 3.4;
    const w = new THREE.Mesh(new THREE.BoxGeometry(3.6 + R() * 0.4, h, 1), wallMats[(a / 11) % 2 | 0]);
    const rr = ARENA_R + 4.2;
    w.position.set(Math.cos(ang) * rr, h / 2 - 0.1, Math.sin(ang) * rr);
    w.rotation.y = -ang + Math.PI / 2 + (R() - 0.5) * 0.06;
    w.rotation.z = (R() - 0.5) * 0.04;
    w.castShadow = true; w.receiveShadow = true;
    scene.add(w);
    if (R() < 0.35) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.7), wallMats[0]);
      blk.position.set(Math.cos(ang) * (rr - 1.4 - R()), 0.25, Math.sin(ang) * (rr - 1.4 - R()));
      blk.rotation.set(R() * 0.4, R() * 3, R() * 0.3);
      blk.castShadow = true; blk.receiveShadow = true;
      scene.add(blk);
    }
  }

  // ---- pillars ----
  const pillarMat = stoneMat(1, 3);
  const capMat = stoneMat(1, 0.3);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + 0.13;
    const rr = ARENA_R + 1.6;
    const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
    const broken = i % 3 === 1;
    const h = broken ? 1.8 + R() * 1.5 : 6.5;
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 1.5), capMat);
    base.position.y = 0.25;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, h, 18), pillarMat);
    shaft.position.y = 0.5 + h / 2;
    g.add(base, shaft);
    if (!broken) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 1.4), capMat);
      cap.position.y = 0.5 + h + 0.22;
      g.add(cap);
    } else {
      const piece = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2.2, 16), pillarMat);
      piece.rotation.z = Math.PI / 2; piece.rotation.y = R() * 3;
      piece.position.set((R() - 0.5) * 2 + Math.cos(ang) * 1.6, 0.5, (R() - 0.5) * 2 + Math.sin(ang) * 1.6);
      piece.castShadow = true; piece.receiveShadow = true;
      g.add(piece);
    }
    g.position.set(x, 0, z);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g);
    colliders.push({ x, z, r: 0.85 });
  }

  // great gate arch to the north
  const gateMat = stoneMat(1, 4);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, 9, 1.6), gateMat);
    const ang = THREE.MathUtils.degToRad(92);
    const rr = ARENA_R + 4.2;
    p.position.set(Math.cos(ang) * rr + s * 3.2, 4.5, Math.sin(ang) * rr);
    p.castShadow = true; p.receiveShadow = true;
    scene.add(p);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.4, 1.8), stoneMat(3, 0.5));
  lintel.position.set(Math.cos(THREE.MathUtils.degToRad(92)) * (ARENA_R + 4.2), 9.6, Math.sin(THREE.MathUtils.degToRad(92)) * (ARENA_R + 4.2));
  lintel.castShadow = true;
  scene.add(lintel);

  // ---- braziers with fire ----
  const glow = glowSprite();
  const ironMat = new THREE.MeshStandardMaterial({ color: '#2a2622', metalness: 0.8, roughness: 0.55 });
  const fires = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rr = ARENA_R - 0.4;
    const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.3, 6), ironMat);
      const la = (k / 3) * Math.PI * 2;
      leg.position.set(Math.cos(la) * 0.25, 0.62, Math.sin(la) * 0.25);
      leg.rotation.set(Math.sin(la) * 0.25, 0, -Math.cos(la) * 0.25);
      g.add(leg);
    }
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.25, 0.32, 16, 1, true), ironMat);
    bowl.position.y = 1.32;
    g.add(bowl);
    const coals = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshStandardMaterial({ color: '#200', emissive: '#ff5a10', emissiveIntensity: 3 }));
    coals.rotation.x = -Math.PI / 2; coals.position.y = 1.42;
    g.add(coals);
    g.position.set(x, 0, z);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    colliders.push({ x, z, r: 0.5 });

    const light = new THREE.PointLight('#ff8a3c', 18, 14, 2);
    light.position.set(x, 2.2, z);
    scene.add(light);

    const n = 46;
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3), col = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const parts = Array.from({ length: n }, () => ({ life: Math.random(), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
    const mat = new THREE.PointsMaterial({ size: 0.55, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(geo, mat);
    pts.position.set(x, 1.45, z);
    pts.frustumCulled = false;
    scene.add(pts);
    fires.push({ light, geo, parts, base: 18, phase: R() * 10 });
  }

  // ---- distant mountain ranges (layered silhouettes) ----
  function range(radius, base, height, color, seed) {
    const n = 256;
    const verts = [], idx = [];
    const rr = rng(seed);
    const ph = [rr() * 6, rr() * 6, rr() * 6];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const h = base + height * (0.55 + 0.25 * Math.sin(a * 3 + ph[0]) + 0.15 * Math.sin(a * 11 + ph[1]) + 0.07 * Math.sin(a * 29 + ph[2]) + 0.04 * Math.sin(a * 71));
      verts.push(Math.cos(a) * radius, -20, Math.sin(a) * radius, Math.cos(a) * radius, h, Math.sin(a) * radius);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide }));
    scene.add(m);
  }
  range(420, 10, 70, '#8a6470', 3);
  range(330, 4, 45, '#5e4452', 5);
  range(250, 0, 22, '#3e2e38', 9);

  const barkMat = new THREE.MeshStandardMaterial({ color: '#2b2019', roughness: 1 });
  function branch(parent, len, rad, depth) {
    const geo = new THREE.CylinderGeometry(rad * 0.6, rad, len, 6);
    geo.translate(0, len / 2, 0);
    const b = new THREE.Mesh(geo, barkMat);
    b.castShadow = true;
    parent.add(b);
    if (depth > 0) {
      const k = 2 + (R() < 0.4 ? 1 : 0);
      for (let j = 0; j < k; j++) {
        const pivot = new THREE.Object3D();
        pivot.position.y = len * (0.7 + R() * 0.3);
        pivot.rotation.set((R() - 0.5) * 1.4, R() * 6.28, (R() - 0.5) * 1.4);
        b.add(pivot);
        branch(pivot, len * 0.68, rad * 0.6, depth - 1);
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const ang = R() * Math.PI * 2;
    const rr = ARENA_R + 9 + R() * 30;
    const t = new THREE.Object3D();
    const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
    t.position.set(x, terrainHeight(x, z) - 0.1, z);
    t.rotation.y = R() * 6;
    branch(t, 2.6 + R() * 1.5, 0.22, 3);
    scene.add(t);
  }

  // ---- wind-swept grass ----
  const grassCount = quality === 'high' ? 16000 : 5000;
  const bg = new THREE.PlaneGeometry(0.07, 0.55, 1, 4);
  bg.translate(0, 0.275, 0);
  const bp = bg.attributes.position;
  const bcol = [];
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i) / 0.55;
    bp.setX(i, bp.getX(i) * (1 - y * 0.85));
    const c = new THREE.Color('#2e3a17').lerp(new THREE.Color('#a89a52'), y);
    bcol.push(c.r, c.g, c.b);
  }
  bg.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3));
  const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
  const grassUniforms = { uTime: { value: 0 } };
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = grassUniforms.uTime;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 gw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
       float bend = position.y * position.y * 2.2;
       float sway = sin(uTime * 1.6 + gw.x * 0.35 + gw.z * 0.25) * 0.18 + sin(uTime * 3.3 + gw.x * 1.7) * 0.05;
       transformed.x += sway * bend;
       transformed.z += sway * 0.4 * bend;`
    );
  };
  const grass = new THREE.InstancedMesh(bg, grassMat, grassCount);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), e = new THREE.Euler();
  let placed = 0;
  while (placed < grassCount) {
    const ang = R() * Math.PI * 2;
    const rr = ARENA_R + 2.2 + Math.pow(R(), 1.6) * 55;
    if (rr > ARENA_R + 3.4 && rr < ARENA_R + 5 && R() < 0.85) continue;
    const x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
    p3.set(x, terrainHeight(x, z), z);
    e.set((R() - 0.5) * 0.3, R() * Math.PI, (R() - 0.5) * 0.3);
    q.setFromEuler(e);
    const sz = 0.6 + R() * 0.9;
    s3.set(sz, sz * (0.7 + R() * 0.6), sz);
    m4.compose(p3, q, s3);
    grass.setMatrixAt(placed++, m4);
  }
  grass.receiveShadow = true;
  scene.add(grass);

  // ---- floating embers / dust ----
  const emberN = quality === 'high' ? 260 : 120;
  const eg = new THREE.BufferGeometry();
  const ep = new Float32Array(emberN * 3);
  const emb = [];
  for (let i = 0; i < emberN; i++) {
    emb.push({ x: (R() - 0.5) * 50, y: R() * 8, z: (R() - 0.5) * 50, s: 0.2 + R() * 0.6, ph: R() * 6 });
  }
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  const embers = new THREE.Points(eg, new THREE.PointsMaterial({ size: 0.09, map: glow, color: '#ffb070', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  embers.frustumCulled = false;
  scene.add(embers);

  const fireCols = [new THREE.Color('#fff3c0'), new THREE.Color('#ffae3c'), new THREE.Color('#ff4a10'), new THREE.Color('#3a0a00')];
  const tmpC = new THREE.Color();

  function update(t, dt, focus) {
    grassUniforms.uTime.value = t;
    sun.target.position.set(focus.x, 0, focus.z);
    sun.position.copy(sunDir).multiplyScalar(60).add(sun.target.position);
    for (const f of fires) {
      f.light.intensity = f.base * (0.8 + Math.sin(t * 13 + f.phase) * 0.08 + Math.sin(t * 7.3 + f.phase * 2) * 0.1 + Math.random() * 0.05);
      const pa = f.geo.attributes.position.array, ca = f.geo.attributes.color.array;
      for (let i = 0; i < f.parts.length; i++) {
        const p = f.parts[i];
        p.life += dt * (1.3 + (i % 5) * 0.12);
        if (p.life >= 1) {
          p.life -= 1;
          p.x = (Math.random() - 0.5) * 0.5; p.y = 0; p.z = (Math.random() - 0.5) * 0.5;
          p.vx = (Math.random() - 0.5) * 0.3; p.vy = 1.2 + Math.random() * 0.9; p.vz = (Math.random() - 0.5) * 0.3;
        }
        p.x += (p.vx - p.x * 1.2) * dt; p.z += (p.vz - p.z * 1.2) * dt; p.y += p.vy * dt;
        pa[i * 3] = p.x; pa[i * 3 + 1] = p.y; pa[i * 3 + 2] = p.z;
        const l = p.life * 3;
        const k = Math.max(0, Math.min(2, Math.floor(l)));
        tmpC.copy(fireCols[k]).lerp(fireCols[k + 1], l - k).multiplyScalar(1 - p.life * 0.6);
        ca[i * 3] = tmpC.r; ca[i * 3 + 1] = tmpC.g; ca[i * 3 + 2] = tmpC.b;
      }
      f.geo.attributes.position.needsUpdate = true;
      f.geo.attributes.color.needsUpdate = true;
    }
    for (let i = 0; i < emb.length; i++) {
      const p = emb[i];
      p.y += p.s * dt * 0.6;
      p.x += Math.sin(t * 0.5 + p.ph) * dt * 0.3 + dt * 0.25;
      p.z += Math.cos(t * 0.4 + p.ph) * dt * 0.3;
      if (p.y > 9) { p.y = 0; p.x = (Math.random() - 0.5) * 50; p.z = (Math.random() - 0.5) * 50; }
      ep[i * 3] = p.x; ep[i * 3 + 1] = p.y; ep[i * 3 + 2] = p.z;
    }
    eg.attributes.position.needsUpdate = true;
  }

  return { scene, sun, update, colliders, terrainHeight };
}
