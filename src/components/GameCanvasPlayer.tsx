import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameObject, GameSceneBlueprint } from '../shared/gameTypes.ts';
import { arcadeSfx } from '../engine/sfx.ts';
import {
  WORLD_SCALE,
  buildArenaBackdrop,
  buildCompositeGameObjectMesh,
  createGridFloorTexture,
  createStoneTexture,
  detectSoftwareWebGL,
  disposeThreeScene,
  setupThreeEnvironmentAndLights,
  toWorldX,
  toWorldY,
} from '../engine/threeSceneBuilder.ts';

type RuntimeStatus = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY' | 'GAME_OVER';
type CameraMode = '2.5d-follow' | '2.5d-overview' | 'flat-2d';

interface LiveObject extends GameObject {
  vx: number;
  vy: number;
  originX: number;
  originY: number;
  alive: boolean;
  onGround: boolean;
  facing: number;
  mesh?: THREE.Group;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  mesh?: THREE.Mesh;
}

interface GameCanvasPlayerProps {
  title: string;
  controlsGuide: string;
  blueprint: GameSceneBlueprint;
  autoStart?: boolean;
  compactControls?: boolean;
  onGameStart?: () => void;
  onScoreSubmit?: (score: number, won: boolean) => void;
}

const _camPosTarget = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();

function rectsOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export const GameCanvasPlayer: React.FC<GameCanvasPlayerProps> = ({
  title,
  controlsGuide,
  blueprint,
  autoStart = false,
  compactControls = false,
  onGameStart,
  onScoreSubmit,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [status, setStatus] = useState<RuntimeStatus>(autoStart ? 'PLAYING' : 'TITLE_MENU');
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(blueprint.loseCondition.maxLives || 3);
  const [muted, setMuted] = useState(arcadeSfx.muted);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>(
    blueprint.cameraStyle || '2.5d-follow',
  );
  const [contextLost, setContextLost] = useState(false);

  const statusRef = useRef<RuntimeStatus>(status);
  statusRef.current = status;
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;
  const blueprintRef = useRef<GameSceneBlueprint>(blueprint);
  blueprintRef.current = blueprint;
  const onScoreSubmitRef = useRef(onScoreSubmit);
  onScoreSubmitRef.current = onScoreSubmit;
  const onGameStartRef = useRef(onGameStart);
  onGameStartRef.current = onGameStart;

  const keysRef = useRef<Set<string>>(new Set());
  const justPressedRef = useRef<Set<string>>(new Set());

  const sceneRef = useRef<THREE.Scene | null>(null);
  const stoneTexRef = useRef<THREE.CanvasTexture | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const projectileGeoRef = useRef<THREE.SphereGeometry | null>(null);
  const projectileMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const runtimeRef = useRef<{
    objects: LiveObject[];
    projectiles: Projectile[];
    score: number;
    lives: number;
    invulnTimer: number;
    shootCooldown: number;
    elapsed: number;
    submitted: boolean;
  }>({
    objects: [],
    projectiles: [],
    score: 0,
    lives: blueprint.loseCondition.maxLives || 3,
    invulnTimer: 0,
    shootCooldown: 0,
    elapsed: 0,
    submitted: false,
  });

  const rebuildSceneMeshes = useCallback((objects: LiveObject[]) => {
    const scene = sceneRef.current;
    const stoneTex = stoneTexRef.current;
    if (!scene || !stoneTex) return;

    // Remove old dynamic entity meshes
    const toRemove: THREE.Object3D[] = [];
    scene.children.forEach((child) => {
      if (child.userData['isEntity'] || child.userData['isProjectile']) {
        toRemove.push(child);
      }
    });
    for (const child of toRemove) {
      scene.remove(child);
      disposeThreeScene(child);
    }

    const bp = blueprintRef.current;
    for (const obj of objects) {
      const group = buildCompositeGameObjectMesh(obj, stoneTex, isSoftwareGlRef.current);
      group.userData['isEntity'] = true;
      group.position.set(
        toWorldX(obj.x, obj.width, bp.width),
        toWorldY(obj.y, obj.height, bp.height),
        0,
      );
      if (obj.rotation) {
        group.rotation.z = -THREE.MathUtils.degToRad(obj.rotation);
      }
      scene.add(group);
      obj.mesh = group;
    }
  }, []);

  const resetWorld = useCallback(
    (nextStatus: RuntimeStatus) => {
      const bp = blueprintRef.current;
      const cloned: LiveObject[] = bp.objects.map((o) => ({
        ...o,
        vx:
          o.type === 'enemy' || (o.type === 'platform' && o.patrolAxis !== 'none')
            ? o.speed
            : 0,
        vy: o.type === 'enemy' && o.patrolAxis === 'y' ? o.speed : 0,
        originX: o.x,
        originY: o.y,
        alive: true,
        onGround: false,
        facing: 1,
      }));
      const maxLives = Math.max(1, bp.loseCondition.maxLives || 3);
      runtimeRef.current = {
        objects: cloned,
        projectiles: [],
        score: 0,
        lives: maxLives,
        invulnTimer: 0,
        shootCooldown: 0,
        elapsed: 0,
        submitted: false,
      };
      rebuildSceneMeshes(cloned);
      setScore(0);
      setLives(maxLives);
      setStatus(nextStatus);
      if (nextStatus === 'PLAYING' && onGameStartRef.current) {
        onGameStartRef.current();
      }
    },
    [rebuildSceneMeshes],
  );

  // Keyboard & fullscreen listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key) &&
        statusRef.current === 'PLAYING'
      ) {
        e.preventDefault();
      }
      if (!keysRef.current.has(e.code)) {
        justPressedRef.current.add(e.code);
      }
      keysRef.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  // Mount Three.js 2.5D WebGLRenderer once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    isSoftwareGlRef.current = isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = mount.clientWidth || 960;
    const height = mount.clientHeight || 540;
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(1.8, 1.8, 14.8);
    _camLookCurrent.set(0, 0, 0);
    camera.lookAt(_camLookCurrent);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const stoneTex = createStoneTexture(maxAniso);
    const floorTex = createGridFloorTexture(maxAniso);
    stoneTexRef.current = stoneTex;

    const { envTex } = setupThreeEnvironmentAndLights(
      scene,
      renderer,
      blueprintRef.current.backgroundTheme,
      isSoftwareGl,
    );
    const backdropGroup = buildArenaBackdrop(
      scene,
      blueprintRef.current,
      floorTex,
      isSoftwareGl,
    );

    const projGeo = new THREE.SphereGeometry(0.12, 10, 10);
    const projMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    });
    projectileGeoRef.current = projGeo;
    projectileMatRef.current = projMat;

    resetWorld(autoStart ? 'PLAYING' : 'TITLE_MENU');

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const rw = Math.max(1, entry.contentRect.width);
      const rh = Math.max(1, entry.contentRect.height);
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
    });
    resizeObserver.observe(mount);

    let frameId = 0;
    let disposed = false;
    let lastTs = performance.now();

    const finishGame = (won: boolean) => {
      const st = runtimeRef.current;
      if (st.submitted) return;
      st.submitted = true;
      if (won) {
        st.score += 150;
        setScore(st.score);
        arcadeSfx.play('win');
        setStatus('ROUND_SUMMARY');
      } else {
        arcadeSfx.play('hit');
        setStatus('GAME_OVER');
      }
      if (onScoreSubmitRef.current) {
        onScoreSubmitRef.current(st.score, won);
      }
    };

    const triggerRules = (trigger: string, player: LiveObject, target?: LiveObject) => {
      const bp = blueprintRef.current;
      const state = runtimeRef.current;
      const matching = bp.rules.filter((r) => r.trigger === trigger);
      for (const rule of matching) {
        if (rule.sfx && rule.sfx !== 'none') {
          arcadeSfx.play(rule.sfx);
        }
        switch (rule.action) {
          case 'move_left':
            player.vx = -(player.speed || 250);
            player.facing = -1;
            break;
          case 'move_right':
            player.vx = player.speed || 250;
            player.facing = 1;
            break;
          case 'move_up':
            player.vy = -(player.speed || 250);
            break;
          case 'move_down':
            player.vy = player.speed || 250;
            break;
          case 'jump':
            if (player.onGround || bp.gravity === 0) {
              player.vy = -(player.jumpForce || 480);
              player.onGround = false;
            }
            break;
          case 'shoot_projectile':
            if (state.shootCooldown <= 0) {
              const pMesh = new THREE.Mesh(projGeo, projMat);
              pMesh.userData['isProjectile'] = true;
              const px = player.x + player.width / 2 + player.facing * 18;
              const py = player.y + player.height / 2;
              pMesh.position.set(toWorldX(px, 0, bp.width), toWorldY(py, 0, bp.height), 0);
              scene.add(pMesh);
              state.projectiles.push({
                x: px,
                y: py,
                vx: player.facing * 520,
                vy: 0,
                radius: 6,
                life: 1.8,
                mesh: pMesh,
              });
              state.shootCooldown = 0.24;
            }
            break;
          case 'add_score': {
            const pts = target?.pointsValue || rule.value || 50;
            state.score += pts;
            setScore(state.score);
            break;
          }
          case 'destroy_target':
            if (target) {
              target.alive = false;
              if (target.mesh) target.mesh.visible = false;
            }
            break;
          case 'bounce_high':
            player.vy = -(target?.jumpForce || 690);
            player.onGround = false;
            break;
          case 'lose_life':
            if (state.invulnTimer <= 0) {
              state.lives -= 1;
              state.invulnTimer = 1.1;
              setLives(state.lives);
              if (state.lives <= 0) {
                finishGame(false);
              } else {
                player.vy = -260;
              }
            }
            break;
          case 'restart_scene':
            resetWorld('PLAYING');
            break;
          case 'win_game':
            finishGame(true);
            break;
        }
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const bp = blueprintRef.current;
      const state = runtimeRef.current;
      state.elapsed += dt;

      if (statusRef.current === 'PLAYING') {
        if (state.invulnTimer > 0) state.invulnTimer -= dt;
        if (state.shootCooldown > 0) state.shootCooldown -= dt;

        // Patrols
        for (const obj of state.objects) {
          if (!obj.alive) continue;
          if (
            (obj.type === 'enemy' || obj.type === 'platform') &&
            obj.patrolAxis !== 'none' &&
            obj.patrolRange !== 0
          ) {
            const spd = Math.abs(obj.speed || 100);
            if (obj.patrolAxis === 'x') {
              const minX = Math.min(obj.originX, obj.originX + obj.patrolRange);
              const maxX = Math.max(obj.originX, obj.originX + obj.patrolRange);
              if (obj.vx === 0) obj.vx = spd;
              obj.x += obj.vx * dt;
              if (obj.x >= maxX) {
                obj.x = maxX;
                obj.vx = -spd;
              } else if (obj.x <= minX) {
                obj.x = minX;
                obj.vx = spd;
              }
            } else if (obj.patrolAxis === 'y') {
              const minY = Math.min(obj.originY, obj.originY + obj.patrolRange);
              const maxY = Math.max(obj.originY, obj.originY + obj.patrolRange);
              if (obj.vy === 0) obj.vy = spd;
              obj.y += obj.vy * dt;
              if (obj.y >= maxY) {
                obj.y = maxY;
                obj.vy = -spd;
              } else if (obj.y <= minY) {
                obj.y = minY;
                obj.vy = spd;
              }
            }
          }
        }

        const player = state.objects.find((o) => o.type === 'player' && o.alive);
        if (player) {
          const keys = keysRef.current;
          const just = justPressedRef.current;
          const left = keys.has('ArrowLeft') || keys.has('KeyA');
          const right = keys.has('ArrowRight') || keys.has('KeyD');
          const upHeld = keys.has('ArrowUp') || keys.has('KeyW');
          const downHeld = keys.has('ArrowDown') || keys.has('KeyS');
          const jumpJust =
            just.has('ArrowUp') || just.has('KeyW') || (bp.gravity > 0 && just.has('Space'));
          const actionHeld = keys.has('Space') || keys.has('KeyF');

          if (bp.gravity === 0) {
            player.vx = 0;
            player.vy = 0;
          } else {
            player.vx = 0;
          }

          if (left) triggerRules('key_left', player);
          if (right) triggerRules('key_right', player);
          if (bp.gravity === 0) {
            if (upHeld) triggerRules('key_up', player);
            if (downHeld) triggerRules('key_down', player);
          } else if (jumpJust) {
            triggerRules('key_up', player);
          }
          if (actionHeld) triggerRules('key_action', player);
          just.clear();

          if (bp.gravity > 0) {
            player.vy += bp.gravity * (player.gravityScale ?? 1) * dt;
            player.vy = Math.min(player.vy, 950);
          }

          const solids = state.objects.filter((o) => o.alive && o.solid && o.id !== player.id);

          player.x += player.vx * dt;
          player.x = Math.max(0, Math.min(bp.width - player.width, player.x));
          for (const s of solids) {
            if (rectsOverlap(player, s)) {
              if (player.vx > 0) player.x = s.x - player.width;
              else if (player.vx < 0) player.x = s.x + s.width;
            }
          }

          player.y += player.vy * dt;
          if (bp.gravity === 0) {
            player.y = Math.max(0, Math.min(bp.height - player.height, player.y));
          }
          player.onGround = false;
          for (const s of solids) {
            if (rectsOverlap(player, s)) {
              if (player.vy > 0) {
                player.y = s.y - player.height;
                player.vy = 0;
                player.onGround = true;
              } else if (player.vy < 0) {
                player.y = s.y + s.height;
                player.vy = 0;
              }
            }
          }

          if (player.y > bp.height + 60) {
            state.lives -= 1;
            setLives(state.lives);
            arcadeSfx.play('hit');
            if (state.lives <= 0) {
              finishGame(false);
            } else {
              player.x = player.originX;
              player.y = player.originY;
              player.vx = 0;
              player.vy = 0;
              state.invulnTimer = 1.0;
            }
          }

          for (const target of state.objects) {
            if (!target.alive || target.id === player.id) continue;
            if (!rectsOverlap(player, target)) continue;
            if (target.type === 'collectible') {
              triggerRules('touch_collectible', player, target);
            } else if (target.type === 'hazard' || target.type === 'enemy') {
              triggerRules('touch_hazard', player, target);
            } else if (target.type === 'bouncy') {
              triggerRules('touch_bouncy', player, target);
            } else if (target.type === 'goal') {
              triggerRules('touch_goal', player, target);
            }
          }

          if (statusRef.current === 'PLAYING') {
            if (bp.winCondition.type === 'collect_all') {
              if (state.objects.every((o) => o.type !== 'collectible' || !o.alive)) {
                finishGame(true);
              }
            } else if (
              bp.winCondition.type === 'score_target' &&
              state.score >= (bp.winCondition.targetScore || 200)
            ) {
              finishGame(true);
            }
          }
        }

        // Projectiles
        for (const p of state.projectiles) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.mesh) {
            p.mesh.position.set(toWorldX(p.x, 0, bp.width), toWorldY(p.y, 0, bp.height), 0);
          }
          for (const obj of state.objects) {
            if (!obj.alive) continue;
            if (
              obj.type === 'enemy' &&
              p.x + p.radius > obj.x &&
              p.x - p.radius < obj.x + obj.width &&
              p.y + p.radius > obj.y &&
              p.y - p.radius < obj.y + obj.height
            ) {
              obj.alive = false;
              if (obj.mesh) obj.mesh.visible = false;
              p.life = 0;
              state.score += obj.pointsValue || 100;
              setScore(state.score);
              arcadeSfx.play('coin');
            }
          }
        }
        state.projectiles = state.projectiles.filter((p) => {
          const alive = p.life > 0 && p.x >= -20 && p.x <= bp.width + 20;
          if (!alive && p.mesh) {
            scene.remove(p.mesh);
          }
          return alive;
        });
      }

      // Sync 3D meshes & micro-animations
      for (const obj of state.objects) {
        if (!obj.mesh) continue;
        if (!obj.alive) {
          obj.mesh.visible = false;
          continue;
        }
        const blinkHidden =
          obj.type === 'player' &&
          state.invulnTimer > 0 &&
          Math.floor(state.invulnTimer * 12) % 2 === 0;
        obj.mesh.visible = !blinkHidden;

        const wx = toWorldX(obj.x, obj.width, bp.width);
        const wy = toWorldY(obj.y, obj.height, bp.height);
        const bobOffset = obj.type === 'collectible' ? Math.sin(state.elapsed * 3.8 + wx) * 0.08 : 0;
        obj.mesh.position.set(wx, wy + bobOffset, 0);

        if (obj.type === 'player') {
          if (obj.spriteId === 'starfighter') {
            obj.mesh.rotation.y = obj.facing < 0 ? Math.PI : 0;
          } else {
            const targetYaw = obj.facing < 0 ? -Math.PI * 0.72 : Math.PI * 0.14;
            obj.mesh.rotation.y = THREE.MathUtils.damp(obj.mesh.rotation.y, targetYaw, 12, dt);
          }
        }

        obj.mesh.traverse((child) => {
          if (child.userData['spinItem']) {
            child.rotation.y += dt * 2.4;
          }
          if (child.userData['spinRing']) {
            child.rotation.z += dt * 2.2;
          }
        });
      }

      // 2.5D Smooth Camera Choreography
      const playerObj = state.objects.find((o) => o.type === 'player');
      const mode = cameraModeRef.current;
      if (mode === '2.5d-follow' && playerObj) {
        const px = toWorldX(playerObj.x, playerObj.width, bp.width);
        const py = toWorldY(playerObj.y, playerObj.height, bp.height);
        const clampedX = THREE.MathUtils.clamp(px, -4.8, 4.8);
        const clampedY = THREE.MathUtils.clamp(py, -2.4, 2.8);
        _camPosTarget.set(clampedX + 1.4, clampedY + 1.85, 11.4);
        _camLookTarget.set(clampedX + 0.4, clampedY + 0.15, -0.2);
      } else if (mode === '2.5d-overview') {
        _camPosTarget.set(1.5, 2.2, 16.4);
        _camLookTarget.set(0, -0.25, -0.2);
      } else {
        _camPosTarget.set(0, 0, 15.6);
        _camLookTarget.set(0, 0, 0);
      }

      const dampLambda = isSoftwareGl ? 10 : 6.5;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPosTarget.x, dampLambda, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPosTarget.y, dampLambda, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPosTarget.z, dampLambda, dt);
      _camLookCurrent.x = THREE.MathUtils.damp(_camLookCurrent.x, _camLookTarget.x, dampLambda, dt);
      _camLookCurrent.y = THREE.MathUtils.damp(_camLookCurrent.y, _camLookTarget.y, dampLambda, dt);
      _camLookCurrent.z = THREE.MathUtils.damp(_camLookCurrent.z, _camLookTarget.z, dampLambda, dt);
      camera.lookAt(_camLookCurrent);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposeThreeScene(backdropGroup);
      disposeThreeScene(scene);
      stoneTex.dispose();
      floorTex.dispose();
      envTex.dispose();
      projGeo.dispose();
      projMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, [autoStart, resetWorld]);

  // Rebuild world if blueprint changes (e.g. navigating between games or playtesting edits)
  useEffect(() => {
    if (!sceneRef.current) return;
    const palette = getThemeColor(blueprint.backgroundTheme);
    sceneRef.current.background = new THREE.Color(palette);
    sceneRef.current.fog = new THREE.FogExp2(palette, 0.017);
    resetWorld(autoStart ? 'PLAYING' : 'TITLE_MENU');
  }, [blueprint, autoStart, resetWorld]);

  const toggleMute = () => {
    arcadeSfx.muted = !arcadeSfx.muted;
    setMuted(arcadeSfx.muted);
  };

  const cycleCamera = () => {
    setCameraMode((prev) =>
      prev === '2.5d-follow' ? '2.5d-overview' : prev === '2.5d-overview' ? 'flat-2d' : '2.5d-follow',
    );
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  const triggerTouchKey = (code: string, down: boolean) => {
    if (down) {
      if (!keysRef.current.has(code)) justPressedRef.current.add(code);
      keysRef.current.add(code);
    } else {
      keysRef.current.delete(code);
    }
  };

  const cameraLabel =
    cameraMode === '2.5d-follow'
      ? '2.5D Follow'
      : cameraMode === '2.5d-overview'
        ? '2.5D Stage'
        : 'Flat Front';

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0A0D1A]"
    >
      {/* Top Unobtrusive HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#111524] px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-4 text-xs sm:gap-5 sm:text-sm">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Score</span>
            <span className="font-mono font-semibold text-emerald-400 tabular-nums">{score}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Lives</span>
            <span className="font-mono font-semibold text-amber-400 tabular-nums">
              {Math.max(0, lives)}/{blueprint.loseCondition.maxLives || 3}
            </span>
          </div>
          <span className="hidden text-xs text-slate-400 sm:inline">
            {status === 'PLAYING'
              ? 'Active'
              : status === 'PAUSED'
                ? 'Paused'
                : status === 'ROUND_SUMMARY'
                  ? 'Cleared'
                  : status === 'GAME_OVER'
                    ? 'Game Over'
                    : 'Ready'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={cycleCamera}
            title="Switch 2.5D Camera View"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Camera className="h-3.5 w-3.5 text-violet-400" />
            {cameraLabel}
          </button>

          {status === 'PLAYING' ? (
            <button
              type="button"
              onClick={() => setStatus('PAUSED')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
          ) : status === 'PAUSED' ? (
            <button
              type="button"
              onClick={() => setStatus('PLAYING')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-violet-500 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Resume
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => resetWorld('PLAYING')}
            title="Restart"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {!compactControls && <span className="hidden sm:inline">Restart</span>}
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/70 text-slate-200 transition-colors hover:bg-slate-700"
          >
            {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/70 text-slate-200 transition-colors hover:bg-slate-700"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main 16:9 2.5D WebGL Viewport (isolated mount container, no backdrop-blur on overlays) */}
      <div className="relative aspect-video w-full overflow-hidden bg-[#090B12]">
        <div ref={mountRef} className="h-full w-full" />

        {contextLost && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
            <p className="font-display text-lg font-semibold text-white">
              3D Graphics Context Restoring
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Your progress is preserved while the renderer resumes.
            </p>
          </div>
        )}

        {status === 'TITLE_MENU' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/85 p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-white sm:text-3xl text-balance">
              {title}
            </h2>
            <p className="mt-2 max-w-md text-xs text-slate-300 sm:text-sm">{controlsGuide}</p>
            <button
              type="button"
              onClick={() => resetWorld('PLAYING')}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-violet-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              Start 2.5D Game
            </button>
          </div>
        )}

        {status === 'PAUSED' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/85 p-6 text-center">
            <h3 className="font-display text-2xl font-bold text-white">Game Paused</h3>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStatus('PLAYING')}
                className="rounded-lg bg-violet-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-violet-500 whitespace-nowrap"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => resetWorld('PLAYING')}
                className="rounded-lg border border-slate-700 bg-slate-800 px-5 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap"
              >
                Restart
              </button>
            </div>
          </div>
        )}

        {(status === 'ROUND_SUMMARY' || status === 'GAME_OVER') && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/90 p-6 text-center">
            <p className="text-sm font-medium text-slate-400">
              {status === 'ROUND_SUMMARY' ? 'Stage Complete' : 'Run Ended'}
            </p>
            <h3 className="mt-1 font-display text-3xl font-bold text-white">
              {status === 'ROUND_SUMMARY' ? 'Victory!' : 'Game Over'}
            </h3>
            <p className="mt-2 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
              Final Score: {score}
            </p>
            <button
              type="button"
              onClick={() => resetWorld('PLAYING')}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              Play Again
            </button>
          </div>
        )}
      </div>

      {/* Mobile & Tablet Touch Controls Bar (>= 44px touch targets, touch-none) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#101422] px-3 py-2.5 select-none touch-none lg:hidden">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerTouchKey('ArrowLeft', true);
            }}
            onPointerUp={() => triggerTouchKey('ArrowLeft', false)}
            onPointerCancel={() => triggerTouchKey('ArrowLeft', false)}
            onPointerLeave={() => triggerTouchKey('ArrowLeft', false)}
            className="h-11 min-w-[52px] rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-100 active:bg-violet-600"
          >
            Left
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerTouchKey('ArrowRight', true);
            }}
            onPointerUp={() => triggerTouchKey('ArrowRight', false)}
            onPointerCancel={() => triggerTouchKey('ArrowRight', false)}
            onPointerLeave={() => triggerTouchKey('ArrowRight', false)}
            className="h-11 min-w-[52px] rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-100 active:bg-violet-600"
          >
            Right
          </button>
          {blueprint.gravity === 0 && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerTouchKey('ArrowDown', true);
              }}
              onPointerUp={() => triggerTouchKey('ArrowDown', false)}
              onPointerCancel={() => triggerTouchKey('ArrowDown', false)}
              onPointerLeave={() => triggerTouchKey('ArrowDown', false)}
              className="h-11 min-w-[52px] rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-100 active:bg-violet-600"
            >
              Down
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerTouchKey('ArrowUp', true);
            }}
            onPointerUp={() => triggerTouchKey('ArrowUp', false)}
            onPointerCancel={() => triggerTouchKey('ArrowUp', false)}
            onPointerLeave={() => triggerTouchKey('ArrowUp', false)}
            className="h-11 min-w-[64px] rounded-lg bg-violet-600 px-4 text-xs font-semibold text-white active:bg-violet-500"
          >
            {blueprint.gravity > 0 ? 'Jump' : 'Up'}
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerTouchKey('Space', true);
            }}
            onPointerUp={() => triggerTouchKey('Space', false)}
            onPointerCancel={() => triggerTouchKey('Space', false)}
            onPointerLeave={() => triggerTouchKey('Space', false)}
            className="h-11 min-w-[64px] rounded-lg border border-slate-700 bg-slate-800 px-4 text-xs font-semibold text-slate-100 active:bg-emerald-600"
          >
            Action
          </button>
        </div>
      </div>
    </div>
  );
};

function getThemeColor(theme: GameSceneBlueprint['backgroundTheme']): number {
  switch (theme) {
    case 'deep-orbit':
      return 0x060916;
    case 'slate-labyrinth':
      return 0x090d18;
    case 'citadel-night':
      return 0x0d0c18;
    case 'dawn-horizon':
      return 0x0f172a;
    default:
      return 0x0a0d1a;
  }
}
