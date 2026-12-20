// Combat effects: sparks, ash, sword trails, shockwaves, impact light, heal orbs.
import * as THREE from 'three';
import { glowSprite } from './textures.js';

export function createFx(scene) {
  const glow = glowSprite();

  // ---- particle pool ----
  function pool(max, { additive, size }) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), sz = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('psize', new THREE.BufferAttribute(sz, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: glow }, scale: { value: 400 } },
      vertexShader: `attribute float psize; attribute vec3 color; varying vec3 vC; uniform float scale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = psize * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); ${additive ? 'gl_FragColor = vec4(vC * t.a, t.a);' : 'gl_FragColor = vec4(vC, t.a * 0.85); if (t.a < 0.02) discard;'} }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    const parts = [];
    return {
      mat,
      emit(o) {
        if (parts.length >= max) parts.shift();
        parts.push({ ...o, age: 0 });
      },
      update(dt) {
        let n = 0;
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.age += dt;
          if (p.age >= p.life) { parts.splice(i, 1); continue; }
          p.vy -= (p.g ?? 9.8) * dt;
          const d = Math.pow(p.drag ?? 0.5, dt);
          p.vx *= d; p.vy *= d; p.vz *= d;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          if (p.y < 0.02 && p.bounce) { p.y = 0.02; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
        }
        for (const p of parts) {
          const k = 1 - p.age / p.life;
          pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
          const f = p.fade === false ? 1 : k;
          col[n * 3] = p.r * f; col[n * 3 + 1] = p.gc * f; col[n * 3 + 2] = p.b * f;
          sz[n] = p.size * (p.grow ? 1 + (1 - k) * p.grow : 1);
          n++;
        }
        for (let i = n; i < max; i++) sz[i] = 0;
        geo.setDrawRange(0, Math.max(1, n));
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        geo.attributes.psize.needsUpdate = true;
      },
    };
  }
  const sparks = pool(500, { additive: true });
  const ash = pool(300, { additive: false });

  const flash = new THREE.PointLight('#ffb35a', 0, 9, 2);
  scene.add(flash);
  let flashT = 0;

  function sparkBurst(at, n = 24, color = [1, 0.75, 0.35], speed = 7) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.4;
      const s = speed * (0.3 + Math.random() * 0.8);
      sparks.emit({ x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s + 1.5, vz: Math.sin(a) * Math.cos(e) * s, life: 0.25 + Math.random() * 0.45, size: 0.05 + Math.random() * 0.06, r: color[0] * 3, gc: color[1] * 3, b: color[2] * 3, g: 12, drag: 0.2, bounce: true });
    }
    sparks.emit({ x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, life: 0.12, size: 0.9, r: color[0] * 2, gc: color[1] * 2, b: color[2] * 2, g: 0 });
    flash.position.copy(at);
    flash.color.setRGB(color[0], color[1], color[2]);
    flash.intensity = 40;
    flashT = 0.12;
  }
  function ashBurst(at, n = 40, spread = 0.6) {
    for (let i = 0; i < n; i++) {
      ash.emit({ x: at.x + (Math.random() - 0.5) * spread, y: at.y + Math.random() * 1.6, z: at.z + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * 0.8, vy: 0.4 + Math.random() * 1.2, vz: (Math.random() - 0.5) * 0.8, life: 1.2 + Math.random() * 1.5, size: 0.12 + Math.random() * 0.2, r: 0.12, gc: 0.1, b: 0.1, g: -0.3, drag: 0.6, fade: false, grow: 1.5 });
      if (i % 3 === 0) sparks.emit({ x: at.x + (Math.random() - 0.5) * spread, y: at.y + Math.random() * 1.5, z: at.z + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * 0.5, vy: 0.6 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 0.5, life: 1 + Math.random(), size: 0.04, r: 3, gc: 1.2, b: 0.3, g: -0.5, drag: 0.7 });
    }
  }
  function dust(at, n = 6) {
    for (let i = 0; i < n; i++) {
      ash.emit({ x: at.x + (Math.random() - 0.5) * 0.4, y: 0.08, z: at.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 1.2, vy: 0.3 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 1.2, life: 0.8 + Math.random() * 0.6, size: 0.25 + Math.random() * 0.25, r: 0.42, gc: 0.36, b: 0.3, g: 0, drag: 0.3, grow: 2 });
    }
  }

  // ---- sword trail ribbon ----
  function trail(color) {
    const N = 16;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 2 * 3), alpha = new Float32Array(N * 2);
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, strength: { value: 0 } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float strength; varying float vA; void main(){ gl_FragColor = vec4(color * vA * strength, vA * strength); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    scene.add(m);
    const samples = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    return {
      update(baseObj, tipObj, active, dt) {
        baseObj.getWorldPosition(a); tipObj.getWorldPosition(b);
        // lerp the base towards the tip so the ribbon covers the outer blade
        a.lerp(b, 0.4);
        samples.unshift([a.clone(), b.clone()]);
        if (samples.length > N) samples.length = N;
        const target = active ? 1 : 0;
        mat.uniforms.strength.value += (target - mat.uniforms.strength.value) * Math.min(1, dt * (active ? 30 : 10));
        for (let i = 0; i < N; i++) {
          const s = samples[Math.min(i, samples.length - 1)];
          pos.set([s[0].x, s[0].y, s[0].z], i * 6);
          pos.set([s[1].x, s[1].y, s[1].z], i * 6 + 3);
          const f = 1 - i / (N - 1);
          alpha[i * 2] = 0; alpha[i * 2 + 1] = f * f * 0.55;
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.alpha.needsUpdate = true;
      },
    };
  }

  // ---- shockwave rings ----
  const rings = [];
  const ringGeo = new THREE.RingGeometry(0.85, 1, 64);
  ringGeo.rotateX(-Math.PI / 2);
  function shockwave(at, maxR = 7, color = '#ff8a3c') {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Mesh(ringGeo, mat);
    m.position.set(at.x, 0.06, at.z);
    scene.add(m);
    const ring = { m, t: 0, dur: 0.7, maxR, at: at.clone() };
    rings.push(ring);
    return ring;
  }

  // ---- heal orbs ----
  const orbs = [];
  const orbMat = new THREE.SpriteMaterial({ map: glow, color: '#ffd27a', blending: THREE.AdditiveBlending, depthWrite: false });
  function orb(at) {
    const s = new THREE.Sprite(orbMat);
    s.scale.setScalar(0.5);
    s.position.set(at.x, 1.2, at.z);
    scene.add(s);
    orbs.push({ s, t: 0 });
  }

  function update(dt, playerPos, onOrb) {
    sparks.update(dt);
    ash.update(dt);
    if (flashT > 0) { flashT -= dt; flash.intensity = Math.max(0, flashT / 0.12) * 40; } else flash.intensity = 0;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.t += dt;
      const k = r.t / r.dur;
      r.radius = 0.3 + k * r.maxR;
      r.m.scale.setScalar(r.radius);
      r.m.material.opacity = 1 - k;
      if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); }
    }
    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.t += dt;
      o.s.position.y = 1.2 + Math.sin(o.t * 4) * 0.12;
      if (o.t > 0.6) {
        const d = o.s.position.distanceTo(playerPos);
        const v = new THREE.Vector3().subVectors(playerPos, o.s.position).normalize().multiplyScalar(Math.min(d, dt * (4 + o.t * 6)));
        o.s.position.add(v);
        if (d < 0.5) { scene.remove(o.s); orbs.splice(i, 1); onOrb(); continue; }
      }
      if (Math.random() < 0.4) sparks.emit({ x: o.s.position.x, y: o.s.position.y, z: o.s.position.z, vx: 0, vy: 0.5, vz: 0, life: 0.5, size: 0.05, r: 2, gc: 1.6, b: 0.6, g: 0 });
    }
  }

  return { sparkBurst, ashBurst, dust, trail, shockwave, rings, orb, update };
}
