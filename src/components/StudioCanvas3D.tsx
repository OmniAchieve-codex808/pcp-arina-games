import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { GameObject, GameSceneBlueprint } from '../shared/gameTypes.ts';
import {
  WORLD_SCALE,
  buildArenaBackdrop,
  buildCompositeGameObjectMesh,
  createGridFloorTexture,
  createStoneTexture,
  defaultDepthForObject,
  detectSoftwareWebGL,
  disposeThreeScene,
  setupThreeEnvironmentAndLights,
  toWorldSize,
  toWorldX,
  toWorldY,
} from '../engine/threeSceneBuilder.ts';

export type StudioViewPreset = '2.5d-orbit' | '2.5d-angle' | 'flat-2d';

export interface StudioCanvas3DHandle {
  captureSnapshot: () => string | null;
}

interface StudioCanvas3DProps {
  sceneBlueprint: GameSceneBlueprint;
  selectedId: string | null;
  snapToGrid: boolean;
  brushArmed: boolean;
  viewPreset: StudioViewPreset;
  onSelectObject: (id: string | null) => void;
  onPlaceAt: (logicalX: number, logicalY: number) => void;
  onUpdateObject: (id: string, patch: Partial<GameObject>) => void;
}

const _stagePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _rayHit = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

export const StudioCanvas3D = React.forwardRef<StudioCanvas3DHandle, StudioCanvas3DProps>(
  (
    {
      sceneBlueprint,
      selectedId,
      snapToGrid,
      brushArmed,
      viewPreset,
      onSelectObject,
      onPlaceAt,
      onUpdateObject,
    },
    ref,
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    const blueprintRef = useRef(sceneBlueprint);
    blueprintRef.current = sceneBlueprint;
    const selectedIdRef = useRef(selectedId);
    selectedIdRef.current = selectedId;
    const snapRef = useRef(snapToGrid);
    snapRef.current = snapToGrid;
    const brushArmedRef = useRef(brushArmed);
    brushArmedRef.current = brushArmed;
    const onSelectRef = useRef(onSelectObject);
    onSelectRef.current = onSelectObject;
    const onPlaceRef = useRef(onPlaceAt);
    onPlaceRef.current = onPlaceAt;
    const onUpdateRef = useRef(onUpdateObject);
    onUpdateRef.current = onUpdateObject;

    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const stoneTexRef = useRef<THREE.CanvasTexture | null>(null);
    const isSoftwareGlRef = useRef<boolean>(false);
    const gridHelperRef = useRef<THREE.GridHelper | null>(null);
    const entityGroupRef = useRef<THREE.Group | null>(null);
    const selectionBoxRef = useRef<THREE.LineSegments | null>(null);
    const resizeHandleRef = useRef<THREE.Mesh | null>(null);
    const requestRenderRef = useRef<() => void>(() => {});
    const cameraTransitionRef = useRef<{ active: boolean }>({ active: false });

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/jpeg', 0.82);
      },
    }));

    // Initialize WebGL renderer, camera, OrbitControls, and raycasting once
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
      rendererRef.current = renderer;

      const width = mount.clientWidth || 960;
      const height = mount.clientHeight || 540;
      renderer.setSize(width, height);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.touchAction = 'none';
      mount.appendChild(renderer.domElement);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
        requestRenderRef.current();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const scene = new THREE.Scene();
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(2.4, 2.8, 15.6);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 6;
      controls.maxDistance = 30;
      controls.maxPolarAngle = Math.PI * 0.85;
      controls.minPolarAngle = Math.PI * 0.15;
      controls.target.set(0, 0, 0);
      controls.update();
      controlsRef.current = controls;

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

      // Stage alignment grid on XY plane slightly behind Z=0
      const grid = new THREE.GridHelper(20, 30, 0x8b5cf6, 0x334155);
      grid.rotation.x = Math.PI / 2;
      grid.position.z = -0.04;
      const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
      for (const m of gridMats) {
        m.transparent = true;
        m.opacity = 0.25;
      }
      gridHelperRef.current = grid;
      scene.add(grid);

      const entityGroup = new THREE.Group();
      entityGroupRef.current = entityGroup;
      scene.add(entityGroup);

      // Selection wireframe + corner resize sphere
      const selEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
      const selMat = new THREE.LineBasicMaterial({ color: 0xa78bfa });
      const selBox = new THREE.LineSegments(selEdges, selMat);
      selBox.visible = false;
      selectionBoxRef.current = selBox;
      scene.add(selBox);

      const handleGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
      const handleMat = new THREE.MeshBasicMaterial({ color: 0xa78bfa });
      const handleMesh = new THREE.Mesh(handleGeo, handleMat);
      handleMesh.visible = false;
      resizeHandleRef.current = handleMesh;
      scene.add(handleMesh);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // On-demand render scheduler with software WebGL afterDraw pacing
      let disposed = false;
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let lastTick = performance.now();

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

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTick) / 1000));
          lastTick = now;

          if (cameraTransitionRef.current.active) {
            const lambda = isSoftwareGl ? 14 : 9;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, lambda, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, lambda, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, lambda, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetGoal.x, lambda, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetGoal.y, lambda, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetGoal.z, lambda, dt);

            const dist =
              camera.position.distanceTo(_camGoal) + controls.target.distanceTo(_targetGoal);
            if (dist < 0.03) {
              camera.position.copy(_camGoal);
              controls.target.copy(_targetGoal);
              cameraTransitionRef.current.active = false;
            } else {
              renderDirty = true;
            }
          }

          controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty && !disposed) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };
      requestRenderRef.current = requestRender;

      controls.addEventListener('start', () => {
        cameraTransitionRef.current.active = false;
      });
      controls.addEventListener('change', requestRender);

      // Raycasting & Dragging on Z=0 gameplay plane
      const raycaster = new THREE.Raycaster();
      let dragState: {
        mode: 'move' | 'resize';
        objectId: string;
        offsetX: number;
        offsetY: number;
      } | null = null;

      const updateNdc = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      };

      const snapPx = (v: number) => (snapRef.current ? Math.round(v / 16) * 16 : Math.round(v));

      const worldToLogicalTopLeft = (wx: number, wy: number, objW: number, objH: number) => {
        const bp = blueprintRef.current;
        const cx = wx / WORLD_SCALE + bp.width / 2;
        const cy = bp.height / 2 - wy / WORLD_SCALE;
        return {
          x: cx - objW / 2,
          y: cy - objH / 2,
        };
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        updateNdc(e);
        raycaster.setFromCamera(_ndc, camera);

        // Placement brush mode
        if (brushArmedRef.current) {
          if (raycaster.ray.intersectPlane(_stagePlane, _rayHit)) {
            const bp = blueprintRef.current;
            const lx = Math.max(0, Math.min(bp.width - 32, snapPx(_rayHit.x / WORLD_SCALE + bp.width / 2 - 16)));
            const ly = Math.max(0, Math.min(bp.height - 32, snapPx(bp.height / 2 - _rayHit.y / WORLD_SCALE - 16)));
            onPlaceRef.current(lx, ly);
          }
          return;
        }

        // Check resize handle first
        if (handleMesh.visible) {
          const handleHits = raycaster.intersectObject(handleMesh, false);
          if (handleHits.length > 0 && selectedIdRef.current) {
            controls.enabled = false;
            dragState = {
              mode: 'resize',
              objectId: selectedIdRef.current,
              offsetX: 0,
              offsetY: 0,
            };
            renderer.domElement.setPointerCapture(e.pointerId);
            return;
          }
        }

        // Check entity objects
        const hits = raycaster.intersectObjects(entityGroup.children, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0]!.object;
          while (curr && !curr.userData['objectId']) {
            curr = curr.parent;
          }
          const hitId = curr?.userData['objectId'] as string | undefined;
          if (hitId) {
            onSelectRef.current(hitId);
            const bp = blueprintRef.current;
            const obj = bp.objects.find((o) => o.id === hitId);
            if (obj && raycaster.ray.intersectPlane(_stagePlane, _rayHit)) {
              const objWx = toWorldX(obj.x, obj.width, bp.width);
              const objWy = toWorldY(obj.y, obj.height, bp.height);
              controls.enabled = false;
              dragState = {
                mode: 'move',
                objectId: hitId,
                offsetX: _rayHit.x - objWx,
                offsetY: _rayHit.y - objWy,
              };
              renderer.domElement.setPointerCapture(e.pointerId);
            }
            return;
          }
        }

        // Empty canvas click: allow OrbitControls to handle camera drag if not a tap
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!dragState) return;
        updateNdc(e);
        raycaster.setFromCamera(_ndc, camera);
        if (!raycaster.ray.intersectPlane(_stagePlane, _rayHit)) return;

        const bp = blueprintRef.current;
        const obj = bp.objects.find((o) => o.id === dragState!.objectId);
        if (!obj) return;

        if (dragState.mode === 'move') {
          const targetWx = _rayHit.x - dragState.offsetX;
          const targetWy = _rayHit.y - dragState.offsetY;
          const pos = worldToLogicalTopLeft(targetWx, targetWy, obj.width, obj.height);
          const nx = Math.max(0, Math.min(bp.width - obj.width, snapPx(pos.x)));
          const ny = Math.max(0, Math.min(bp.height - obj.height, snapPx(pos.y)));
          onUpdateRef.current(obj.id, { x: nx, y: ny });
        } else {
          const cursorPxX = _rayHit.x / WORLD_SCALE + bp.width / 2;
          const cursorPxY = bp.height / 2 - _rayHit.y / WORLD_SCALE;
          const nw = Math.max(16, Math.min(bp.width - obj.x, snapPx(cursorPxX - obj.x)));
          const nh = Math.max(16, Math.min(bp.height - obj.y, snapPx(cursorPxY - obj.y)));
          onUpdateRef.current(obj.id, { width: nw, height: nh });
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (dragState) {
          dragState = null;
          controls.enabled = true;
          if (renderer.domElement.hasPointerCapture(e.pointerId)) {
            renderer.domElement.releasePointerCapture(e.pointerId);
          }
          requestRender();
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointercancel', onPointerUp);

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const rw = Math.max(1, entry.contentRect.width);
        const rh = Math.max(1, entry.contentRect.height);
        camera.aspect = rw / rh;
        camera.updateProjectionMatrix();
        renderer.setSize(rw, rh);
        requestRender();
      });
      resizeObserver.observe(mount);

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        disposeThreeScene(backdropGroup);
        disposeThreeScene(scene);
        selEdges.dispose();
        selMat.dispose();
        handleGeo.dispose();
        handleMat.dispose();
        stoneTex.dispose();
        floorTex.dispose();
        envTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement);
        }
        sceneRef.current = null;
      };
    }, []);

    // Sync scene objects, grid visibility, background theme, and selection gizmo
    useEffect(() => {
      const scene = sceneRef.current;
      const entityGroup = entityGroupRef.current;
      const stoneTex = stoneTexRef.current;
      const selBox = selectionBoxRef.current;
      const handleMesh = resizeHandleRef.current;
      const grid = gridHelperRef.current;
      if (!scene || !entityGroup || !stoneTex || !selBox || !handleMesh || !grid) return;

      grid.visible = snapToGrid;

      const themeHex =
        sceneBlueprint.backgroundTheme === 'deep-orbit'
          ? 0x060916
          : sceneBlueprint.backgroundTheme === 'slate-labyrinth'
            ? 0x090d18
            : sceneBlueprint.backgroundTheme === 'citadel-night'
              ? 0x0d0c18
              : sceneBlueprint.backgroundTheme === 'dawn-horizon'
                ? 0x0f172a
                : 0x0a0d1a;
      scene.background = new THREE.Color(themeHex);
      scene.fog = new THREE.FogExp2(themeHex, 0.017);

      // Rebuild entity meshes cleanly
      while (entityGroup.children.length > 0) {
        const c = entityGroup.children[0]!;
        entityGroup.remove(c);
        disposeThreeScene(c);
      }

      for (const obj of sceneBlueprint.objects) {
        const meshGroup = buildCompositeGameObjectMesh(obj, stoneTex, isSoftwareGlRef.current);
        meshGroup.userData['objectId'] = obj.id;
        meshGroup.position.set(
          toWorldX(obj.x, obj.width, sceneBlueprint.width),
          toWorldY(obj.y, obj.height, sceneBlueprint.height),
          0,
        );
        if (obj.rotation) {
          meshGroup.rotation.z = -THREE.MathUtils.degToRad(obj.rotation);
        }
        entityGroup.add(meshGroup);
      }

      const sel = sceneBlueprint.objects.find((o) => o.id === selectedId);
      if (sel) {
        const w = toWorldSize(sel.width);
        const h = toWorldSize(sel.height);
        const d = defaultDepthForObject(sel);
        const wx = toWorldX(sel.x, sel.width, sceneBlueprint.width);
        const wy = toWorldY(sel.y, sel.height, sceneBlueprint.height);
        selBox.visible = true;
        selBox.position.set(wx, wy, 0);
        selBox.scale.set(w + 0.08, h + 0.08, d + 0.08);
        selBox.rotation.z = sel.rotation ? -THREE.MathUtils.degToRad(sel.rotation) : 0;

        handleMesh.visible = true;
        handleMesh.position.set(wx + w / 2, wy - h / 2, d / 2 + 0.14);
      } else {
        selBox.visible = false;
        handleMesh.visible = false;
      }

      requestRenderRef.current();
    }, [sceneBlueprint, selectedId, snapToGrid]);

    // Smooth camera preset transitions
    useEffect(() => {
      const controls = controlsRef.current;
      if (!controls) return;
      if (viewPreset === '2.5d-orbit') {
        controls.enableRotate = true;
        _camGoal.set(2.4, 2.8, 15.6);
        _targetGoal.set(0, 0, 0);
      } else if (viewPreset === '2.5d-angle') {
        controls.enableRotate = true;
        _camGoal.set(1.8, 2.2, 16.0);
        _targetGoal.set(0, -0.2, 0);
      } else {
        controls.enableRotate = false;
        _camGoal.set(0, 0, 15.6);
        _targetGoal.set(0, 0, 0);
      }
      cameraTransitionRef.current.active = true;
      requestRenderRef.current();
    }, [viewPreset]);

    return (
      <div
        className={`relative aspect-video w-full overflow-hidden bg-[#0A0D1A] ${
          brushArmed ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div ref={mountRef} className="h-full w-full" />
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 text-xs text-slate-300">
            Restoring 2.5D Studio Renderer...
          </div>
        )}
      </div>
    );
  },
);

StudioCanvas3D.displayName = 'StudioCanvas3D';
