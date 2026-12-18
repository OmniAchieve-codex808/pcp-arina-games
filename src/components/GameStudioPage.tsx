import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  CopyPlus,
  Eye,
  Grid,
  Play,
  Plus,
  Rocket,
  Save,
  Square,
  Trash2,
  Upload,
  ExternalLink,
} from 'lucide-react';
import {
  ACTION_LABELS,
  TRIGGER_LABELS,
  type CustomSprite,
  type GameCategory,
  type GameObject,
  type GameRule,
  type GameSceneBlueprint,
  type RuleAction,
  type RuleTrigger,
} from '../shared/gameTypes.ts';
import {
  PLATFORMER_STARTER_BLUEPRINT,
  TOPDOWN_ARCADE_STARTER_BLUEPRINT,
} from '../db/seedTemplates.ts';
import { BUILTIN_SPRITES, type SpriteAssetDef } from '../engine/spriteRenderer.ts';
import { apiFetch } from '../lib/firebase.ts';
import { GameCanvasPlayer } from './GameCanvasPlayer.tsx';
import {
  StudioCanvas3D,
  type StudioCanvas3DHandle,
  type StudioViewPreset,
} from './StudioCanvas3D.tsx';

interface GameStudioPageProps {
  editSlugOrId?: string;
  remixSlug?: string;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onNavigate: (path: string) => void;
}

const THUMBNAIL_PRESETS = [
  {
    label: 'Twilight Ruins',
    url: '/src/assets/images/hero_arcade_featured_1797518109977.jpg',
  },
  {
    label: 'Sky Temple',
    url: '/src/assets/images/game_thumb_skyvault_1797518110270.jpg',
  },
  {
    label: 'Deep Orbit',
    url: '/src/assets/images/game_thumb_star_courier_1797518109926.jpg',
  },
  {
    label: 'Slate Labyrinth',
    url: '/src/assets/images/game_thumb_prism_shift_1797518108628.jpg',
  },
  {
    label: 'Citadel Night',
    url: '/src/assets/images/game_thumb_dungeon_dash_1797518110946.jpg',
  },
];

function cloneBlueprint(bp: GameSceneBlueprint): GameSceneBlueprint {
  return JSON.parse(JSON.stringify(bp)) as GameSceneBlueprint;
}

export const GameStudioPage: React.FC<GameStudioPageProps> = ({
  editSlugOrId,
  remixSlug,
  isSignedIn,
  onOpenAuth,
  onNavigate,
}) => {
  const [projectId, setProjectId] = useState<number | undefined>(undefined);
  const [projectSlug, setProjectSlug] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('Untitled Skybound World');
  const [description, setDescription] = useState(
    'A custom 2.5D indie game crafted in the ArcadeForge visual editor.',
  );
  const [category, setCategory] = useState<GameCategory>('Platformer');
  const [controlsGuide, setControlsGuide] = useState(
    'WASD / Arrow Keys to Move · Space to Jump or Fire',
  );
  const [thumbnailUrl, setThumbnailUrl] = useState(THUMBNAIL_PRESETS[0]!.url);
  const [isPublished, setIsPublished] = useState(false);

  const [scene, setScene] = useState<GameSceneBlueprint>(() =>
    cloneBlueprint(PLATFORMER_STARTER_BLUEPRINT),
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    PLATFORMER_STARTER_BLUEPRINT.objects[0]?.id || null,
  );
  const [activeBrush, setActiveBrush] = useState<SpriteAssetDef | null>(null);
  const [activeCustomBrush, setActiveCustomBrush] = useState<CustomSprite | null>(null);

  const [rightTab, setRightTab] = useState<'inspector' | 'rules' | 'world'>('inspector');
  const [mobilePane, setMobilePane] = useState<'canvas' | 'assets' | 'inspector'>('canvas');
  const [viewPreset, setViewPreset] = useState<StudioViewPreset>('2.5d-orbit');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [isPlaytesting, setIsPlaytesting] = useState(false);

  const [customSprites, setCustomSprites] = useState<CustomSprite[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [loadingProject, setLoadingProject] = useState(false);

  const studio3DRef = useRef<StudioCanvas3DHandle | null>(null);
  const hasHydratedRef = useRef(false);

  useEffect(() => {
    const targetSlug = editSlugOrId || remixSlug;
    if (!targetSlug) {
      hasHydratedRef.current = true;
      return;
    }

    (async () => {
      setLoadingProject(true);
      try {
        const res = await apiFetch(`/api/games/${encodeURIComponent(targetSlug)}`);
        const data = await res.json();
        if (res.ok && data.game) {
          const g = data.game;
          if (editSlugOrId) {
            setProjectId(g.id);
            setProjectSlug(g.slug);
            setTitle(g.title);
            setIsPublished(g.isPublished);
          } else {
            setProjectId(undefined);
            setProjectSlug(undefined);
            setTitle(`${g.title} Remix`);
            setIsPublished(false);
          }
          setDescription(g.description);
          setCategory(g.category);
          setControlsGuide(g.controlsGuide);
          setThumbnailUrl(g.thumbnailUrl || THUMBNAIL_PRESETS[0]!.url);
          setScene(cloneBlueprint(g.sceneJson));
          setSelectedId(g.sceneJson.objects[0]?.id || null);
        }
      } finally {
        setLoadingProject(false);
        hasHydratedRef.current = true;
      }
    })();
  }, [editSlugOrId, remixSlug]);

  useEffect(() => {
    if (!isSignedIn) return;
    (async () => {
      const res = await apiFetch('/api/sprites');
      const data = await res.json();
      if (res.ok && Array.isArray(data.sprites)) {
        setCustomSprites(data.sprites);
      }
    })();
  }, [isSignedIn]);

  const selectedObj = useMemo(
    () => scene.objects.find((o) => o.id === selectedId) || null,
    [scene.objects, selectedId],
  );

  const saveProject = useCallback(
    async (overridePublish?: boolean) => {
      if (!isSignedIn) {
        setSaveError('Sign in to save or publish projects.');
        onOpenAuth();
        return null;
      }
      setSaveState('saving');
      setSaveError(null);
      try {
        const nextPublished = overridePublish !== undefined ? overridePublish : isPublished;
        const res = await apiFetch('/api/games', {
          method: 'POST',
          body: JSON.stringify({
            id: projectId,
            title,
            description,
            category,
            controlsGuide,
            thumbnailUrl,
            sceneJson: scene,
            isPublished: nextPublished,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.game) {
          throw new Error(data.error || 'Failed to save project.');
        }
        setProjectId(data.game.id);
        setProjectSlug(data.game.slug);
        setIsPublished(data.game.isPublished);
        setSaveState('saved');
        return data.game as { id: number; slug: string };
      } catch (err) {
        setSaveState('error');
        setSaveError(err instanceof Error ? err.message : 'Unable to save project.');
        return null;
      }
    },
    [
      category,
      controlsGuide,
      description,
      isPublished,
      isSignedIn,
      onOpenAuth,
      projectId,
      scene,
      thumbnailUrl,
      title,
    ],
  );

  useEffect(() => {
    if (!hasHydratedRef.current || !isSignedIn || !projectId || isPlaytesting) return;
    const timer = setTimeout(() => {
      saveProject();
    }, 1800);
    return () => clearTimeout(timer);
  }, [
    scene,
    title,
    description,
    category,
    controlsGuide,
    thumbnailUrl,
    isSignedIn,
    projectId,
    isPlaytesting,
    saveProject,
  ]);

  const placeObjectAt = useCallback(
    (
      x: number,
      y: number,
      spriteDef: SpriteAssetDef | null,
      customSprite: CustomSprite | null,
    ) => {
      const id = `obj-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const newObj: GameObject = spriteDef
        ? {
            id,
            name: spriteDef.label,
            type: spriteDef.defaultType,
            spriteId: spriteDef.id,
            x: Math.max(0, Math.min(scene.width - spriteDef.defaultWidth, x)),
            y: Math.max(0, Math.min(scene.height - spriteDef.defaultHeight, y)),
            width: spriteDef.defaultWidth,
            height: spriteDef.defaultHeight,
            rotation: 0,
            color: spriteDef.defaultColor,
            speed:
              spriteDef.defaultType === 'player'
                ? 260
                : spriteDef.defaultType === 'enemy'
                  ? 110
                  : 0,
            jumpForce:
              spriteDef.defaultType === 'player'
                ? 490
                : spriteDef.defaultType === 'bouncy'
                  ? 700
                  : 0,
            gravityScale: spriteDef.defaultType === 'player' ? 1 : 0,
            bounce: spriteDef.defaultType === 'bouncy' ? 1 : 0,
            solid: spriteDef.defaultSolid,
            patrolAxis: spriteDef.defaultType === 'enemy' ? 'x' : 'none',
            patrolRange: spriteDef.defaultType === 'enemy' ? 120 : 0,
            pointsValue: spriteDef.defaultType === 'collectible' ? 50 : 100,
          }
        : {
            id,
            name: customSprite?.name || 'Custom Sprite',
            type: 'collectible',
            spriteId: 'custom',
            customSpriteUrl: customSprite?.dataUrl,
            x: Math.max(0, Math.min(scene.width - 40, x)),
            y: Math.max(0, Math.min(scene.height - 40, y)),
            width: 40,
            height: 40,
            rotation: 0,
            color: '#FFFFFF',
            speed: 0,
            jumpForce: 0,
            gravityScale: 0,
            bounce: 0,
            solid: false,
            patrolAxis: 'none',
            patrolRange: 0,
            pointsValue: 50,
          };

      setScene((prev) => ({ ...prev, objects: [...prev.objects, newObj] }));
      setSelectedId(id);
      setActiveBrush(null);
      setActiveCustomBrush(null);
      setMobilePane('canvas');
    },
    [scene.height, scene.width],
  );

  const handlePlaceAtFromCanvas = useCallback(
    (lx: number, ly: number) => {
      if (!activeBrush && !activeCustomBrush) return;
      placeObjectAt(lx, ly, activeBrush, activeCustomBrush);
    },
    [activeBrush, activeCustomBrush, placeObjectAt],
  );

  const handleUpdateObjectById = useCallback((id: string, patch: Partial<GameObject>) => {
    setScene((prev) => ({
      ...prev,
      objects: prev.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    }));
  }, []);

  const updateSelected = (patch: Partial<GameObject>) => {
    if (!selectedId) return;
    handleUpdateObjectById(selectedId, patch);
  };

  const duplicateSelected = () => {
    if (!selectedObj) return;
    const id = `obj-${Date.now()}`;
    const copy: GameObject = {
      ...selectedObj,
      id,
      name: `${selectedObj.name} Copy`,
      x: Math.min(scene.width - selectedObj.width, selectedObj.x + 24),
      y: Math.min(scene.height - selectedObj.height, selectedObj.y + 24),
    };
    setScene((prev) => ({ ...prev, objects: [...prev.objects, copy] }));
    setSelectedId(id);
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setScene((prev) => ({
      ...prev,
      objects: prev.objects.filter((o) => o.id !== selectedId),
    }));
    setSelectedId(null);
  };

  const handleUploadCustomSprite = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      setSaveError('Please select a PNG, JPG, GIF, or WEBP image.');
      return;
    }
    if (file.size > 240 * 1024) {
      setSaveError('Custom sprite image must be under 240KB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const spriteName = file.name.replace(/\.[^/.]+$/, '').slice(0, 28) || 'Custom Sprite';
      if (isSignedIn) {
        const res = await apiFetch('/api/sprites', {
          method: 'POST',
          body: JSON.stringify({ name: spriteName, dataUrl }),
        });
        const data = await res.json();
        if (res.ok && data.sprite) {
          setCustomSprites((prev) => [data.sprite, ...prev]);
          setActiveCustomBrush(data.sprite);
          setActiveBrush(null);
          setMobilePane('canvas');
          return;
        }
      }
      const localSprite: CustomSprite = {
        id: Date.now(),
        name: spriteName,
        category: 'Custom',
        dataUrl,
        createdAt: new Date().toISOString(),
      };
      setCustomSprites((prev) => [localSprite, ...prev]);
      setActiveCustomBrush(localSprite);
      setActiveBrush(null);
      setMobilePane('canvas');
    };
    reader.readAsDataURL(file);
  };

  const addRule = () => {
    const newRule: GameRule = {
      id: `rule-${Date.now()}`,
      trigger: 'touch_collectible',
      action: 'add_score',
      value: 50,
      sfx: 'coin',
    };
    setScene((prev) => ({ ...prev, rules: [...prev.rules, newRule] }));
  };

  const updateRule = (ruleId: string, patch: Partial<GameRule>) => {
    setScene((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
    }));
  };

  const deleteRule = (ruleId: string) => {
    setScene((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== ruleId),
    }));
  };

  const captureCanvasThumbnail = () => {
    const dataUrl = studio3DRef.current?.captureSnapshot();
    if (dataUrl) {
      setThumbnailUrl(dataUrl);
    }
  };

  const applyTemplate = (kind: 'platformer' | 'arcade' | 'blank') => {
    if (kind === 'platformer') {
      setScene(cloneBlueprint(PLATFORMER_STARTER_BLUEPRINT));
      setCategory('Platformer');
      setSelectedId(PLATFORMER_STARTER_BLUEPRINT.objects[0]?.id || null);
    } else if (kind === 'arcade') {
      setScene(cloneBlueprint(TOPDOWN_ARCADE_STARTER_BLUEPRINT));
      setCategory('Arcade');
      setSelectedId(TOPDOWN_ARCADE_STARTER_BLUEPRINT.objects[0]?.id || null);
    } else {
      const blank: GameSceneBlueprint = {
        ...cloneBlueprint(PLATFORMER_STARTER_BLUEPRINT),
        objects: [PLATFORMER_STARTER_BLUEPRINT.objects[0]!, PLATFORMER_STARTER_BLUEPRINT.objects[1]!],
      };
      setScene(blank);
      setSelectedId(blank.objects[0]?.id || null);
    }
  };

  if (loadingProject) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-12 text-center text-sm text-slate-400">
        Loading 2.5D studio workspace...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-5">
      {/* Studio Workspace Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#121625] px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Project title"
            className="w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 font-display text-sm font-semibold text-white focus:border-violet-500 focus:outline-none sm:w-56"
          />

          <select
            aria-label="Load starter template"
            defaultValue=""
            onChange={(e) => {
              if (
                e.target.value === 'platformer' ||
                e.target.value === 'arcade' ||
                e.target.value === 'blank'
              ) {
                applyTemplate(e.target.value);
              }
              e.target.value = '';
            }}
            className="rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-xs font-medium text-slate-300 focus:border-violet-500 focus:outline-none"
          >
            <option value="" disabled>
              Load Template...
            </option>
            <option value="platformer">Starter: Platformer</option>
            <option value="arcade">Starter: Top-Down Shooter</option>
            <option value="blank">Starter: Blank Canvas</option>
          </select>

          <button
            type="button"
            onClick={() => setSnapToGrid((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              snapToGrid
                ? 'border-violet-500/40 bg-violet-500/15 text-violet-200'
                : 'border-slate-700 bg-[#0B0E18] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Grid Snap
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {saveState === 'saving' && <span className="text-xs text-slate-400">Saving...</span>}
          {saveState === 'saved' && <span className="text-xs text-emerald-400">Saved</span>}
          {saveError && <span className="text-xs text-rose-400">{saveError}</span>}

          <button
            type="button"
            onClick={() => {
              setIsPlaytesting((v) => !v);
              setMobilePane('canvas');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              isPlaytesting
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {isPlaytesting ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaytesting ? 'Stop Test' : 'Test 2.5D'}
          </button>

          <button
            type="button"
            onClick={() => saveProject(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            Save Draft
          </button>

          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 whitespace-nowrap"
          >
            <Rocket className="h-3.5 w-3.5" />
            Publish
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Studio Pane Switcher */}
      <div className="mt-3 flex rounded-xl border border-slate-800 bg-[#121625] p-1 lg:hidden">
        {(
          [
            { key: 'canvas', label: '2.5D Stage' },
            { key: 'assets', label: 'Assets' },
            { key: 'inspector', label: 'Inspector & Rules' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setMobilePane(item.key)}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
              mobilePane === item.key
                ? 'bg-violet-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 3-Pane Studio Workspace */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        {/* Left: Asset Manager */}
        <aside
          className={`rounded-xl border border-slate-800 bg-[#121625] p-4 lg:col-span-3 lg:block ${
            mobilePane === 'assets' ? 'block' : 'hidden'
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-white">2.5D Asset Library</h2>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
              <Upload className="h-3 w-3" />
              Upload
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleUploadCustomSprite}
                className="hidden"
              />
            </label>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Select a 3D prefab, then tap or click the 2.5D stage to place it.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {BUILTIN_SPRITES.map((sprite) => {
              const isArmed = activeBrush?.id === sprite.id;
              return (
                <button
                  key={sprite.id}
                  type="button"
                  onClick={() => {
                    setActiveBrush(isArmed ? null : sprite);
                    setActiveCustomBrush(null);
                    if (!isArmed) setMobilePane('canvas');
                  }}
                  onDoubleClick={() => placeObjectAt(420, 220, sprite, null)}
                  className={`flex min-h-[52px] flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                    isArmed
                      ? 'border-violet-500 bg-violet-500/15'
                      : 'border-slate-800 bg-[#0B0E18] hover:border-slate-700'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className="h-3.5 w-3.5 rounded-sm"
                      style={{ backgroundColor: sprite.defaultColor }}
                    />
                    <span className="text-[11px] text-slate-500">{sprite.category}</span>
                  </div>
                  <span className="mt-2 text-xs font-medium text-slate-200 line-clamp-1">
                    {sprite.label}
                  </span>
                </button>
              );
            })}
          </div>

          {customSprites.length > 0 && (
            <div className="mt-5 border-t border-slate-800 pt-4">
              <h3 className="text-xs font-semibold text-slate-300">Uploaded Sprites</h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {customSprites.map((cs) => {
                  const isArmed = activeCustomBrush?.id === cs.id;
                  return (
                    <button
                      key={cs.id}
                      type="button"
                      onClick={() => {
                        setActiveCustomBrush(isArmed ? null : cs);
                        setActiveBrush(null);
                        if (!isArmed) setMobilePane('canvas');
                      }}
                      className={`flex items-center gap-2 rounded-lg border p-2 text-left ${
                        isArmed
                          ? 'border-violet-500 bg-violet-500/15'
                          : 'border-slate-800 bg-[#0B0E18] hover:border-slate-700'
                      }`}
                    >
                      <img
                        src={cs.dataUrl}
                        alt={cs.name}
                        className="h-7 w-7 rounded object-contain"
                      />
                      <span className="text-xs text-slate-200 truncate">{cs.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Center: 2.5D Three.js Visual Canvas OR Live Playtest */}
        <main
          className={`lg:col-span-6 lg:block ${
            mobilePane === 'canvas' ? 'block' : 'hidden'
          }`}
        >
          {isPlaytesting ? (
            <GameCanvasPlayer
              title={title}
              controlsGuide={controlsGuide}
              blueprint={scene}
              autoStart={true}
              compactControls={true}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B0E18]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#121625] px-3 py-2 text-xs text-slate-400">
                <span className="truncate">
                  {activeBrush
                    ? `Tap stage to place: ${activeBrush.label}`
                    : activeCustomBrush
                      ? `Tap stage to place: ${activeCustomBrush.name}`
                      : 'Drag objects to move · Drag space to orbit 2.5D view'}
                </span>

                <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B0E18] p-0.5">
                  {(
                    [
                      { key: '2.5d-orbit', label: '2.5D Orbit' },
                      { key: '2.5d-angle', label: '2.5D Angle' },
                      { key: 'flat-2d', label: 'Flat Grid' },
                    ] as const
                  ).map((vp) => (
                    <button
                      key={vp.key}
                      type="button"
                      onClick={() => setViewPreset(vp.key)}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        viewPreset === vp.key
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      {vp.label}
                    </button>
                  ))}
                </div>
              </div>

              <StudioCanvas3D
                ref={studio3DRef}
                sceneBlueprint={scene}
                selectedId={selectedId}
                snapToGrid={snapToGrid}
                brushArmed={Boolean(activeBrush || activeCustomBrush)}
                viewPreset={viewPreset}
                onSelectObject={setSelectedId}
                onPlaceAt={handlePlaceAtFromCanvas}
                onUpdateObject={handleUpdateObjectById}
              />
            </div>
          )}

          {/* Scene Object Strip */}
          {!isPlaytesting && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#121625] px-4 py-2.5">
              <div className="flex items-center gap-2 overflow-x-auto">
                {scene.objects.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSelectedId(o.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                      o.id === selectedId
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#0B0E18] text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {o.name}
                  </button>
                ))}
              </div>
              {selectedObj && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={duplicateSelected}
                    title="Duplicate object"
                    className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={deleteSelected}
                    title="Delete object"
                    className="rounded-lg border border-slate-700 p-1.5 text-rose-400 hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Right: Inspector, No-Code Rules, World Settings */}
        <aside
          className={`rounded-xl border border-slate-800 bg-[#121625] p-4 lg:col-span-3 lg:block ${
            mobilePane === 'inspector' ? 'block' : 'hidden'
          }`}
        >
          <div className="flex rounded-lg border border-slate-800 bg-[#0B0E18] p-1">
            {(['inspector', 'rules', 'world'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setRightTab(t)}
                className={`flex-1 rounded-md py-1.5 text-xs font-semibold capitalize transition-colors ${
                  rightTab === t ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {rightTab === 'inspector' && (
            <div className="mt-4">
              {!selectedObj ? (
                <p className="text-xs text-slate-400">
                  Select an object on the 2.5D stage to tune its physics, size, and 3D depth.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block text-slate-400">Name</label>
                    <input
                      type="text"
                      value={selectedObj.name}
                      onChange={(e) => updateSelected({ name: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400">Behavior Type</label>
                      <select
                        value={selectedObj.type}
                        onChange={(e) =>
                          updateSelected({ type: e.target.value as GameObject['type'] })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2 py-1.5 text-white"
                      >
                        <option value="player">Player</option>
                        <option value="platform">Platform / Wall</option>
                        <option value="collectible">Collectible</option>
                        <option value="hazard">Hazard</option>
                        <option value="enemy">Enemy</option>
                        <option value="bouncy">Spring Pad</option>
                        <option value="goal">Goal Portal</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400">Color Tint</label>
                      <input
                        type="color"
                        value={selectedObj.color}
                        onChange={(e) => updateSelected({ color: e.target.value })}
                        className="mt-1 h-8 w-full cursor-pointer rounded-lg border border-slate-700 bg-[#0B0E18] p-0.5"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400">X Position</label>
                      <input
                        type="number"
                        value={Math.round(selectedObj.x)}
                        onChange={(e) => updateSelected({ x: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400">Y Position</label>
                      <input
                        type="number"
                        value={Math.round(selectedObj.y)}
                        onChange={(e) => updateSelected({ y: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400">Width</label>
                      <input
                        type="number"
                        min={16}
                        value={Math.round(selectedObj.width)}
                        onChange={(e) =>
                          updateSelected({ width: Math.max(16, Number(e.target.value)) })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400">Height</label>
                      <input
                        type="number"
                        min={16}
                        value={Math.round(selectedObj.height)}
                        onChange={(e) =>
                          updateSelected({ height: Math.max(16, Number(e.target.value)) })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-400">
                      2.5D Extrude Depth ({selectedObj.depth ?? 96}px)
                    </label>
                    <input
                      type="range"
                      min={24}
                      max={220}
                      step={8}
                      value={selectedObj.depth ?? 96}
                      onChange={(e) => updateSelected({ depth: Number(e.target.value) })}
                      className="mt-1 w-full accent-violet-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400">Move Speed</label>
                      <input
                        type="number"
                        value={selectedObj.speed}
                        onChange={(e) => updateSelected({ speed: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400">Jump / Bounce</label>
                      <input
                        type="number"
                        value={selectedObj.jumpForce}
                        onChange={(e) => updateSelected({ jumpForce: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400">Rotation (deg)</label>
                      <input
                        type="number"
                        value={selectedObj.rotation}
                        onChange={(e) => updateSelected({ rotation: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-400">Points Value</label>
                      <input
                        type="number"
                        value={selectedObj.pointsValue}
                        onChange={(e) => updateSelected({ pointsValue: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400">Patrol Axis</label>
                      <select
                        value={selectedObj.patrolAxis}
                        onChange={(e) =>
                          updateSelected({
                            patrolAxis: e.target.value as GameObject['patrolAxis'],
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2 py-1.5 text-white"
                      >
                        <option value="none">Static</option>
                        <option value="x">Horizontal (X)</option>
                        <option value="y">Vertical (Y)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-400">Patrol Distance</label>
                      <input
                        type="number"
                        value={selectedObj.patrolRange}
                        onChange={(e) => updateSelected({ patrolRange: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 pt-1 text-slate-300">
                    <input
                      type="checkbox"
                      checked={selectedObj.solid}
                      onChange={(e) => updateSelected({ solid: e.target.checked })}
                      className="rounded border-slate-700"
                    />
                    Solid Collision Box
                  </label>
                </div>
              )}
            </div>
          )}

          {rightTab === 'rules' && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">Visual Event-Action Logic</p>
                <button
                  type="button"
                  onClick={addRule}
                  className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  <Plus className="h-3 w-3" />
                  Add Rule
                </button>
              </div>

              <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
                {scene.rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="space-y-2 rounded-lg border border-slate-800 bg-[#0B0E18] p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-violet-300">When</span>
                      <button
                        type="button"
                        onClick={() => deleteRule(rule.id)}
                        aria-label="Delete rule"
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <select
                      value={rule.trigger}
                      onChange={(e) =>
                        updateRule(rule.id, { trigger: e.target.value as RuleTrigger })
                      }
                      className="w-full rounded border border-slate-700 bg-[#121625] px-2 py-1 text-white"
                    >
                      {Object.entries(TRIGGER_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>

                    <span className="block font-semibold text-emerald-300">Then</span>
                    <select
                      value={rule.action}
                      onChange={(e) =>
                        updateRule(rule.id, { action: e.target.value as RuleAction })
                      }
                      className="w-full rounded border border-slate-700 bg-[#121625] px-2 py-1 text-white"
                    >
                      {Object.entries(ACTION_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={rule.sfx || 'none'}
                        onChange={(e) =>
                          updateRule(rule.id, {
                            sfx: e.target.value as GameRule['sfx'],
                          })
                        }
                        className="rounded border border-slate-700 bg-[#121625] px-2 py-1 text-slate-300"
                      >
                        <option value="none">No SFX</option>
                        <option value="jump">Jump Chime</option>
                        <option value="coin">Coin Pickup</option>
                        <option value="laser">Plasma Zap</option>
                        <option value="hit">Impact Hit</option>
                        <option value="win">Victory Fanfare</option>
                      </select>

                      {rule.action === 'add_score' && (
                        <input
                          type="number"
                          value={rule.value ?? 50}
                          onChange={(e) => updateRule(rule.id, { value: Number(e.target.value) })}
                          className="rounded border border-slate-700 bg-[#121625] px-2 py-1 font-mono text-white"
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {rightTab === 'world' && (
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-slate-400">Default Play Camera</label>
                <select
                  value={scene.cameraStyle || '2.5d-follow'}
                  onChange={(e) =>
                    setScene((prev) => ({
                      ...prev,
                      cameraStyle: e.target.value as GameSceneBlueprint['cameraStyle'],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 text-white"
                >
                  <option value="2.5d-follow">2.5D Dynamic Follow</option>
                  <option value="2.5d-overview">2.5D Stage Overview</option>
                  <option value="flat-2d">Classic Flat Front</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400">Backdrop Theme</label>
                <select
                  value={scene.backgroundTheme}
                  onChange={(e) =>
                    setScene((prev) => ({
                      ...prev,
                      backgroundTheme: e.target.value as GameSceneBlueprint['backgroundTheme'],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 text-white"
                >
                  <option value="midnight-ruins">Twilight Canyon Ruins</option>
                  <option value="deep-orbit">Deep Orbit Space</option>
                  <option value="slate-labyrinth">Slate Prism Chamber</option>
                  <option value="citadel-night">Citadel Torchlight</option>
                  <option value="dawn-horizon">Cloud Temple Sky</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400">
                  World Gravity ({scene.gravity} px/s² · 0 = Top-Down)
                </label>
                <input
                  type="range"
                  min={0}
                  max={1500}
                  step={20}
                  value={scene.gravity}
                  onChange={(e) =>
                    setScene((prev) => ({ ...prev, gravity: Number(e.target.value) }))
                  }
                  className="mt-1 w-full accent-violet-500"
                />
              </div>

              <div>
                <label className="block text-slate-400">Win Condition</label>
                <select
                  value={scene.winCondition.type}
                  onChange={(e) =>
                    setScene((prev) => ({
                      ...prev,
                      winCondition: {
                        ...prev.winCondition,
                        type: e.target.value as GameSceneBlueprint['winCondition']['type'],
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 text-white"
                >
                  <option value="reach_goal">Reach Goal Portal</option>
                  <option value="collect_all">Collect All Items</option>
                  <option value="score_target">Reach Target Score</option>
                </select>
              </div>

              {scene.winCondition.type === 'score_target' && (
                <div>
                  <label className="block text-slate-400">Target Score</label>
                  <input
                    type="number"
                    value={scene.winCondition.targetScore ?? 200}
                    onChange={(e) =>
                      setScene((prev) => ({
                        ...prev,
                        winCondition: {
                          ...prev.winCondition,
                          targetScore: Number(e.target.value),
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-slate-400">Starting Lives</label>
                <input
                  type="number"
                  min={1}
                  max={9}
                  value={scene.loseCondition.maxLives}
                  onChange={(e) =>
                    setScene((prev) => ({
                      ...prev,
                      loseCondition: {
                        ...prev.loseCondition,
                        maxLives: Math.max(1, Number(e.target.value)),
                      },
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-2.5 py-1.5 font-mono text-white"
                />
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Publishing & Sharing Modal */}
      {publishOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4">
          <div className="w-full max-w-xl rounded-xl border border-slate-800 bg-[#121625] p-6">
            <h2 className="font-display text-xl font-bold text-white">Publish & Share Game</h2>
            <p className="mt-1 text-xs text-slate-400">
              Configure your game card details, controls guide, and public arcade visibility.
            </p>

            <div className="mt-4 space-y-3.5 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">Game Title</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as GameCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-sm text-white"
                  >
                    <option value="Platformer">Platformer</option>
                    <option value="Arcade">Arcade</option>
                    <option value="Puzzle">Puzzle</option>
                    <option value="Action">Action</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Summary Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Control Scheme Guide</label>
                <input
                  type="text"
                  value={controlsGuide}
                  onChange={(e) => setControlsGuide(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0B0E18] px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-300">Cover Thumbnail</label>
                  <button
                    type="button"
                    onClick={captureCanvasThumbnail}
                    className="inline-flex items-center gap-1 text-xs font-medium text-violet-400 hover:text-violet-300"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Capture 2.5D Snapshot
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1">
                  {THUMBNAIL_PRESETS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setThumbnailUrl(p.url)}
                      className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border ${
                        thumbnailUrl === p.url
                          ? 'border-violet-500 ring-2 ring-violet-500/40'
                          : 'border-slate-700'
                      }`}
                    >
                      <img src={p.url} alt={p.label} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              {projectSlug && isPublished && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                  <span className="truncate font-mono">
                    {window.location.origin}/play/{projectSlug}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/play/${projectSlug}`);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 font-semibold hover:text-white"
                    >
                      {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedUrl ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate(`/play/${projectSlug}`)}
                      className="inline-flex items-center gap-1 font-semibold hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPublishOpen(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Close
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => saveProject(false)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  onClick={() => saveProject(true)}
                  className="rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Publish to Arcade
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
