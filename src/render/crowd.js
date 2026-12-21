// Draws every fighter with instancing: one mesh per model part, shared by all
// units of that type. A few hundred animated units cost about a hundred draws.
import * as THREE from 'three';
import { MODELS } from './models.js';
import { POSES, pose } from './poses.js';

export function crowdMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aMask; attribute vec3 iTeam; attribute vec4 iFx;
        varying float vGlow; varying vec3 vTeam; varying vec4 vFx; varying vec3 vLocal;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb = mix(vColor.rgb, iTeam * (0.75 + 0.25 * vColor.r), aMask.x);
        vGlow = aMask.y; vTeam = iTeam; vFx = iFx; vLocal = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vGlow; varying vec3 vTeam; varying vec4 vFx; varying vec3 vLocal;
        float h31(vec3 p){ p = fract(p*0.3183099+.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
          return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vGlow;
        float rim = pow(1.0 - clamp(dot(normalize(vNormal + 1e-5), normalize(vViewPosition)), 0.0, 1.0), 2.5);
        totalEmissiveRadiance += vTeam * rim * 0.35;
        totalEmissiveRadiance += vec3(1.0, 0.92, 0.8) * vFx.x;                                  // hit flash
        totalEmissiveRadiance += vec3(1.0, 0.16, 0.05) * vFx.z * (0.06 + rim * 1.1);            // frenzy
        if (vFx.w > 0.0) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.8, 1.0), vFx.w * 0.38); totalEmissiveRadiance += vec3(0.12, 0.4, 0.8) * rim * vFx.w; }
        if (vFx.y > 0.0) {                                                                      // dissolve
          float d = n3(vLocal * 9.0) - vFx.y * 1.1;
          if (d < 0.0) discard;
          totalEmissiveRadiance += vTeam * 3.0 * (1.0 - smoothstep(0.0, 0.12, d));
        }`);
  };
  return mat;
}

const local = new THREE.Matrix4(), e = new THREE.Euler(), WORLD = Array.from({ length: 20 }, () => new THREE.Matrix4());

export class Crowd {
  constructor(scene) {
    this.scene = scene;
    this.mat = crowdMaterial();
    this.types = {};
  }

  type(id) {
    return this.types[id] || (this.types[id] = this.build(id, id.includes('_') ? 1 : 48));
  }

  build(id, cap) {
    const model = this.types[id]?.model ?? MODELS[id]();
    const team = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    team.setUsage(THREE.DynamicDrawUsage); fx.setUsage(THREE.DynamicDrawUsage);
    const meshes = model.joints.map((j) => {
      if (!j.geo) return null;
      const g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'color', 'aMask']) g.setAttribute(k, j.geo.attributes[k]);
      g.setAttribute('iTeam', team); g.setAttribute('iFx', fx);
      const m = new THREE.InstancedMesh(g, this.mat, cap);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.count = 0;
      this.scene.add(m);
      return m;
    });
    return { model, meshes, team, fx, cap, n: 0 };
  }

  grow(id) {
    const old = this.types[id];
    const next = this.build(id, old.cap * 2);
    next.team.array.set(old.team.array); next.fx.array.set(old.fx.array); next.n = old.n;
    old.meshes.forEach((m, i) => { if (m) { next.meshes[i].instanceMatrix.array.set(m.instanceMatrix.array); this.scene.remove(m); m.geometry.dispose(); m.dispose(); } });
    return (this.types[id] = next);
  }

  begin() { for (const k in this.types) this.types[k].n = 0; }

  /** Adds one figure this frame. `hand`, when given, receives the weapon tip in world space. */
  draw(id, world, state, color, fx, hand) {
    let T = this.type(id);
    if (T.n >= T.cap) T = this.grow(id);
    const { model } = T, n = T.n++;
    POSES[model.kind](model, state);
    const J = model.joints, { r, o } = pose;
    for (let i = 0; i < J.length; i++) {
      const j = J[i], k = i * 3;
      e.set(r[k], r[k + 1], r[k + 2]);
      local.makeRotationFromEuler(e);
      const m = local.elements;
      m[12] = j.at[0] + o[k]; m[13] = j.at[1] + o[k + 1]; m[14] = j.at[2] + o[k + 2];
      WORLD[i].multiplyMatrices(j.p < 0 ? world : WORLD[j.p], local);
      if (T.meshes[i]) WORLD[i].toArray(T.meshes[i].instanceMatrix.array, n * 16);
    }
    if (hand) { const h = model.kind === 'mounted' ? 15 : model.kind === 'flyer' ? (model.rider ? 14 : 2) : 4; hand.set(0, model.kind === 'flyer' && !model.rider ? 0 : -0.38, model.kind === 'flyer' && !model.rider ? 0.5 : 1.1).applyMatrix4(WORLD[h]); }
    T.team.array[n * 3] = color.r; T.team.array[n * 3 + 1] = color.g; T.team.array[n * 3 + 2] = color.b;
    T.fx.array[n * 4] = fx[0]; T.fx.array[n * 4 + 1] = fx[1]; T.fx.array[n * 4 + 2] = fx[2]; T.fx.array[n * 4 + 3] = fx[3];
  }

  end() {
    const upload = (a, count) => { a.clearUpdateRanges(); a.addUpdateRange(0, count); a.needsUpdate = true; };
    for (const k in this.types) {
      const T = this.types[k];
      for (const m of T.meshes) if (m) { m.count = T.n; m.visible = T.n > 0; if (T.n) upload(m.instanceMatrix, T.n * 16); }
      if (T.n) { upload(T.team, T.n * 3); upload(T.fx, T.n * 4); }
    }
  }
}
