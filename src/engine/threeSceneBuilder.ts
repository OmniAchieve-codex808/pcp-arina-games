import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GameObject, GameSceneBlueprint } from '../shared/gameTypes.ts';

export const WORLD_SCALE = 0.02; // 960px -> 19.2 units, 540px -> 10.8 units

export function toWorldX(px: number, w: number, sceneWidth: number): number {
  return (px + w / 2 - sceneWidth / 2) * WORLD_SCALE;
}

export function toWorldY(py: number, h: number, sceneHeight: number): number {
  return (sceneHeight / 2 - (py + h / 2)) * WORLD_SCALE;
}

export function toWorldSize(px: number): number {
  return px * WORLD_SCALE;
}

export function defaultDepthForObject(obj: GameObject): number {
  if (typeof obj.depth === 'number' && obj.depth > 0) {
    return obj.depth * WORLD_SCALE;
  }
  switch (obj.type) {
    case 'platform':
      return 2.1;
    case 'goal':
      return 1.2;
    case 'hazard':
      return 1.1;
    case 'bouncy':
      return 1.3;
    case 'player':
    case 'enemy':
      return 0.9;
    case 'collectible':
      return 0.55;
    default:
      return 1.0;
  }
}

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  // Masonry blocks + subtle grain
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 4;
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    ctx.strokeRect(0, y, 256, 64);
    const offset = row % 2 === 0 ? 0 : 64;
    for (let x = offset; x < 256; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 64);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let i = 0; i < 180; i++) {
    ctx.fillRect((i * 73) % 256, (i * 41) % 256, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createGridFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F1526';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(139, 92, 246, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
  ctx.lineWidth = 1;
  for (let i = 64; i < 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 10);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function getThemePalette(theme: GameSceneBlueprint['backgroundTheme']) {
  switch (theme) {
    case 'deep-orbit':
      return {
        bg: 0x060916,
        fog: 0x060916,
        keyColor: 0xe0f2fe,
        hemiSky: 0x38bdf8,
        hemiGround: 0x0f172a,
        rimColor: 0x8b5cf6,
      };
    case 'slate-labyrinth':
      return {
        bg: 0x090d18,
        fog: 0x090d18,
        keyColor: 0xf1f5f9,
        hemiSky: 0xa78bfa,
        hemiGround: 0x111827,
        rimColor: 0x10b981,
      };
    case 'citadel-night':
      return {
        bg: 0x0d0c18,
        fog: 0x0d0c18,
        keyColor: 0xfde68a,
        hemiSky: 0x818cf8,
        hemiGround: 0x1c1917,
        rimColor: 0xf59e0b,
      };
    case 'dawn-horizon':
      return {
        bg: 0x0f172a,
        fog: 0x0f172a,
        keyColor: 0xfef3c7,
        hemiSky: 0x60a5fa,
        hemiGround: 0x1e293b,
        rimColor: 0x38bdf8,
      };
    default:
      return {
        bg: 0x0a0d1a,
        fog: 0x0a0d1a,
        keyColor: 0xf8fafc,
        hemiSky: 0x8b5cf6,
        hemiGround: 0x0f172a,
        rimColor: 0x10b981,
      };
  }
}

export function setupThreeEnvironmentAndLights(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  theme: GameSceneBlueprint['backgroundTheme'],
  isSoftwareGl: boolean,
) {
  const palette = getThemePalette(theme);
  scene.background = new THREE.Color(palette.bg);
  scene.fog = new THREE.FogExp2(palette.fog, 0.017);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, 0.75);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(palette.keyColor, 1.85);
  keyLight.position.set(8, 14, 12);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 45;
  keyLight.shadow.camera.left = -14;
  keyLight.shadow.camera.right = 14;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -10;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(palette.rimColor, 0.9);
  rimLight.position.set(-10, 6, -9);
  scene.add(rimLight);

  return { envTex, keyLight };
}

export function buildArenaBackdrop(
  scene: THREE.Scene,
  blueprint: GameSceneBlueprint,
  floorTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const worldW = blueprint.width * WORLD_SCALE;
  const worldH = blueprint.height * WORLD_SCALE;

  // Back wall / tabletop stage behind Z=0 so top-down & platformers always have grounded depth
  const backPlaneGeo = new THREE.PlaneGeometry(worldW * 2.2, worldH * 2.2);
  const backPlaneMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.88,
    metalness: 0.1,
  });
  const backPlane = new THREE.Mesh(backPlaneGeo, backPlaneMat);
  backPlane.position.set(0, 0, -1.65);
  backPlane.receiveShadow = !isSoftwareGl;
  group.add(backPlane);

  // Playable Stage Frame Border (subtle depth ledge around the 16:9 world)
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.6,
    metalness: 0.4,
  });
  const borderThickness = 0.16;
  const borderDepth = 0.6;
  const topBar = new THREE.Mesh(
    new THREE.BoxGeometry(worldW + borderThickness * 2, borderThickness, borderDepth),
    frameMat,
  );
  topBar.position.set(0, worldH / 2 + borderThickness / 2, -1.35);
  const bottomBar = new THREE.Mesh(
    new THREE.BoxGeometry(worldW + borderThickness * 2, borderThickness, borderDepth),
    frameMat,
  );
  bottomBar.position.set(0, -worldH / 2 - borderThickness / 2, -1.35);
  const leftBar = new THREE.Mesh(
    new THREE.BoxGeometry(borderThickness, worldH, borderDepth),
    frameMat,
  );
  leftBar.position.set(-worldW / 2 - borderThickness / 2, 0, -1.35);
  const rightBar = new THREE.Mesh(
    new THREE.BoxGeometry(borderThickness, worldH, borderDepth),
    frameMat,
  );
  rightBar.position.set(worldW / 2 + borderThickness / 2, 0, -1.35);
  group.add(topBar, bottomBar, leftBar, rightBar);

  // Instanced ambient starfield / spatial motes
  const starCount = 72;
  const starGeo = new THREE.OctahedronGeometry(0.06, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
  const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const sx = (((i * 73 + 19) % 100) / 100 - 0.5) * worldW * 1.9;
    const sy = (((i * 47 + 11) % 100) / 100 - 0.5) * worldH * 1.8;
    const sz = -2.2 - ((i * 29) % 12) * 0.45;
    const sc = 0.6 + ((i * 17) % 10) * 0.08;
    dummy.position.set(sx, sy, sz);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    stars.setMatrixAt(i, dummy.matrix);
    color.setHex(i % 4 === 0 ? 0xa78bfa : i % 3 === 0 ? 0x38bdf8 : 0x94a3b8);
    stars.setColorAt(i, color);
  }
  stars.instanceMatrix.needsUpdate = true;
  if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
  stars.computeBoundingSphere();
  group.add(stars);

  scene.add(group);
  return group;
}

const customTexCache = new Map<string, THREE.Texture>();

function getCustomImageTexture(url: string): THREE.Texture {
  let tex = customTexCache.get(url);
  if (!tex) {
    const loader = new THREE.TextureLoader();
    tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    customTexCache.set(url, tex);
  }
  return tex;
}

export function buildCompositeGameObjectMesh(
  obj: GameObject,
  stoneTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const w = Math.max(0.2, toWorldSize(obj.width));
  const h = Math.max(0.2, toWorldSize(obj.height));
  const d = defaultDepthForObject(obj);
  const baseColor = new THREE.Color(obj.color || '#64748b');

  // Custom uploaded sprite standee
  if (obj.customSpriteUrl) {
    const tex = getCustomImageTexture(obj.customSpriteUrl);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.4,
    });
    const faceMat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.1,
      roughness: 0.45,
      metalness: 0.1,
    });
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, Math.min(d, 0.35)),
      [frameMat, frameMat, frameMat, frameMat, faceMat, faceMat],
    );
    block.castShadow = !isSoftwareGl;
    block.receiveShadow = !isSoftwareGl;
    group.add(block);
    return group;
  }

  switch (obj.spriteId) {
    case 'explorer':
    case 'knight': {
      // Composite 5-part character (boots, torso cloak/armor, pauldrons, hood/helm, glowing visor)
      const isKnight = obj.spriteId === 'knight';
      const bodyMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: isKnight ? 0.32 : 0.72,
        metalness: isKnight ? 0.68 : 0.12,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: isKnight ? 0x334155 : 0x1e1b4b,
        roughness: 0.5,
        metalness: 0.4,
      });
      const visorMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: isKnight ? 0xf59e0b : 0x34d399,
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.1,
      });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, h * 0.52, d * 0.68), bodyMat);
      torso.position.y = -h * 0.04;
      torso.castShadow = !isSoftwareGl;
      group.add(torso);

      const head = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, h * 0.36, d * 0.64), darkMat);
      head.position.y = h * 0.3;
      head.castShadow = !isSoftwareGl;
      group.add(head);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.12, d * 0.2), visorMat);
      visor.position.set(w * 0.18, h * 0.31, d * 0.28);
      group.add(visor);

      const bootL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, h * 0.2, d * 0.52), darkMat);
      bootL.position.set(-w * 0.2, -h * 0.38, 0);
      const bootR = new THREE.Mesh(new THREE.BoxGeometry(w * 0.28, h * 0.2, d * 0.52), darkMat);
      bootR.position.set(w * 0.2, -h * 0.38, 0);
      group.add(bootL, bootR);
      break;
    }

    case 'starfighter': {
      // Composite 5-part delta interceptor (fuselage, swept wings, glass canopy, twin thrusters)
      const hullMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.3,
        metalness: 0.75,
      });
      const canopyMat = new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.1,
        metalness: 0.1,
        clearcoat: 1.0,
      });
      const flameMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.3,
      });

      const fuselage = new THREE.Mesh(new THREE.ConeGeometry(h * 0.26, w * 0.96, 6), hullMat);
      fuselage.rotation.z = -Math.PI / 2;
      fuselage.castShadow = !isSoftwareGl;
      group.add(fuselage);

      const wings = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.98, d * 0.22), hullMat);
      wings.position.x = -w * 0.12;
      wings.castShadow = !isSoftwareGl;
      group.add(wings);

      const canopy = new THREE.Mesh(new THREE.SphereGeometry(h * 0.18, 12, 10), canopyMat);
      canopy.scale.set(1.5, 0.85, 0.9);
      canopy.position.set(w * 0.06, 0, d * 0.16);
      group.add(canopy);

      const thruster = new THREE.Mesh(new THREE.ConeGeometry(h * 0.14, w * 0.28, 8), flameMat);
      thruster.rotation.z = Math.PI / 2;
      thruster.position.x = -w * 0.56;
      thruster.userData['animatePulse'] = true;
      group.add(thruster);
      break;
    }

    case 'stone_block':
    case 'moss_ledge':
    case 'prism_block': {
      // Composite 3-part extruded platform with beveled trim
      const bodyMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        map: stoneTex,
        roughness: 0.82,
        metalness: 0.15,
      });
      const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
      core.castShadow = !isSoftwareGl;
      core.receiveShadow = !isSoftwareGl;
      group.add(core);

      if (obj.spriteId === 'moss_ledge') {
        const mossMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          roughness: 0.7,
          metalness: 0.05,
        });
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, Math.min(0.14, h * 0.35), d + 0.06), mossMat);
        cap.position.y = h / 2 - Math.min(0.05, h * 0.15);
        cap.receiveShadow = !isSoftwareGl;
        group.add(cap);
      } else if (obj.spriteId === 'prism_block') {
        const trimMat = new THREE.MeshStandardMaterial({
          color: 0x8b5cf6,
          emissive: 0x7c3aed,
          emissiveIntensity: 0.6,
          roughness: 0.25,
          metalness: 0.7,
        });
        const rimFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.08), trimMat);
        rimFront.position.z = d / 2 - 0.04;
        group.add(rimFront);
      } else {
        // Stone plinth underside rib
        const ribMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: 0.55,
          metalness: 0.45,
        });
        const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, Math.min(0.1, h * 0.24), d + 0.04), ribMat);
        lip.position.y = h / 2 - Math.min(0.04, h * 0.12);
        group.add(lip);
      }
      break;
    }

    case 'spike_trap': {
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.6,
        metalness: 0.5,
      });
      const spikeMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: 0x881337,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.85,
      });
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.22, d), railMat);
      rail.position.y = -h * 0.38;
      group.add(rail);

      const count = Math.max(2, Math.min(6, Math.round(obj.width / 16)));
      const step = w / count;
      for (let i = 0; i < count; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(step * 0.42, h * 0.82, 4), spikeMat);
        cone.position.set(-w / 2 + step * (i + 0.5), h * 0.06, 0);
        cone.castShadow = !isSoftwareGl;
        group.add(cone);
      }
      break;
    }

    case 'plasma_drone': {
      // Composite 3-part sentinel drone (core sphere, orbiting torus ring, glowing eye)
      const shellMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.35,
        metalness: 0.8,
      });
      const ringMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.7,
      });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xfef2f2,
        emissive: baseColor,
        emissiveIntensity: 1.4,
        roughness: 0.1,
      });

      const r = Math.min(w, h) * 0.36;
      const body = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), shellMat);
      body.castShadow = !isSoftwareGl;
      group.add(body);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, r * 0.16, 8, 20), ringMat);
      ring.rotation.x = Math.PI / 3;
      ring.userData['spinRing'] = true;
      group.add(ring);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.42, 10, 10), eyeMat);
      eye.position.z = r * 0.82;
      group.add(eye);
      break;
    }

    case 'crystal_gem': {
      const gemMat = new THREE.MeshPhysicalMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.15,
        clearcoat: 1.0,
      });
      const r = Math.min(w, h) * 0.48;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(r, 0), gemMat);
      crystal.scale.set(0.85, 1.25, 0.85);
      crystal.castShadow = !isSoftwareGl;
      crystal.userData['spinItem'] = true;
      group.add(crystal);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.9, 0.03, 6, 18),
        new THREE.MeshBasicMaterial({ color: baseColor }),
      );
      halo.rotation.x = Math.PI / 2;
      group.add(halo);
      break;
    }

    case 'gold_coin': {
      const coinMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: 0x92400e,
        emissiveIntensity: 0.3,
        roughness: 0.18,
        metalness: 0.92,
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        roughness: 0.25,
        metalness: 0.95,
      });
      const r = Math.min(w, h) * 0.46;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.14, 18), coinMat);
      disc.rotation.x = Math.PI / 2;
      disc.castShadow = !isSoftwareGl;
      disc.userData['spinItem'] = true;
      group.add(disc);

      const inner = new THREE.Mesh(new THREE.TorusGeometry(r * 0.65, 0.035, 8, 18), rimMat);
      inner.position.z = 0.07;
      group.add(inner);
      break;
    }

    case 'spring_pad': {
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.5,
        metalness: 0.6,
      });
      const padMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 0.5,
        roughness: 0.3,
        metalness: 0.4,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.32, d), baseMat);
      base.position.y = -h * 0.34;
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.22, h * 0.42, 10), baseMat);
      coil.position.y = -h * 0.05;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, h * 0.36, d * 0.92), padMat);
      top.position.y = h * 0.28;
      group.add(base, coil, top);
      break;
    }

    case 'portal_gate': {
      // Composite 4-part ancient rune portal (2 pillars, lintel arch, glowing torus vortex)
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x475569,
        map: stoneTex,
        roughness: 0.78,
        metalness: 0.2,
      });
      const vortexMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: baseColor,
        emissiveIntensity: 1.1,
        roughness: 0.2,
        metalness: 0.3,
      });

      const pillarW = w * 0.22;
      const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(pillarW, h * 0.85, d), stoneMat);
      leftPillar.position.set(-w / 2 + pillarW / 2, -h * 0.07, 0);
      leftPillar.castShadow = !isSoftwareGl;

      const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(pillarW, h * 0.85, d), stoneMat);
      rightPillar.position.set(w / 2 - pillarW / 2, -h * 0.07, 0);
      rightPillar.castShadow = !isSoftwareGl;

      const arch = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h * 0.2, d + 0.08), stoneMat);
      arch.position.set(0, h / 2 - h * 0.1, 0);
      arch.castShadow = !isSoftwareGl;

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(Math.min(w, h) * 0.28, 0.06, 10, 24),
        vortexMat,
      );
      ring.position.set(0, -h * 0.04, 0);
      ring.userData['spinRing'] = true;

      const core = new THREE.Mesh(
        new THREE.CircleGeometry(Math.min(w, h) * 0.24, 18),
        new THREE.MeshBasicMaterial({
          color: baseColor,
          transparent: true,
          opacity: 0.48,
          side: THREE.DoubleSide,
        }),
      );
      core.position.set(0, -h * 0.04, 0);

      group.add(leftPillar, rightPillar, arch, ring, core);
      break;
    }

    default: {
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.6,
        metalness: 0.25,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      box.castShadow = !isSoftwareGl;
      box.receiveShadow = !isSoftwareGl;
      group.add(box);
    }
  }

  return group;
}

export function disposeThreeScene(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        m.dispose();
      }
    }
  });
}
