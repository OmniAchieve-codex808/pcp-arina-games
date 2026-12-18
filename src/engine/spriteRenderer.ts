import type { GameObject, GameSceneBlueprint } from '../shared/gameTypes.ts';

export interface SpriteAssetDef {
  id: string;
  label: string;
  category: 'Characters' | 'Terrain' | 'Hazards' | 'Collectibles' | 'Goals';
  defaultType: GameObject['type'];
  defaultWidth: number;
  defaultHeight: number;
  defaultColor: string;
  defaultSolid: boolean;
}

export const BUILTIN_SPRITES: SpriteAssetDef[] = [
  {
    id: 'explorer',
    label: 'Hooded Explorer',
    category: 'Characters',
    defaultType: 'player',
    defaultWidth: 34,
    defaultHeight: 44,
    defaultColor: '#34D399',
    defaultSolid: true,
  },
  {
    id: 'knight',
    label: 'Night Ranger',
    category: 'Characters',
    defaultType: 'player',
    defaultWidth: 34,
    defaultHeight: 44,
    defaultColor: '#F59E0B',
    defaultSolid: true,
  },
  {
    id: 'starfighter',
    label: 'VX-9 Starfighter',
    category: 'Characters',
    defaultType: 'player',
    defaultWidth: 40,
    defaultHeight: 40,
    defaultColor: '#38BDF8',
    defaultSolid: true,
  },
  {
    id: 'stone_block',
    label: 'Obsidian Block',
    category: 'Terrain',
    defaultType: 'platform',
    defaultWidth: 160,
    defaultHeight: 32,
    defaultColor: '#334155',
    defaultSolid: true,
  },
  {
    id: 'moss_ledge',
    label: 'Mossy Ledge',
    category: 'Terrain',
    defaultType: 'platform',
    defaultWidth: 160,
    defaultHeight: 28,
    defaultColor: '#475569',
    defaultSolid: true,
  },
  {
    id: 'prism_block',
    label: 'Prism Wall',
    category: 'Terrain',
    defaultType: 'platform',
    defaultWidth: 36,
    defaultHeight: 160,
    defaultColor: '#334155',
    defaultSolid: true,
  },
  {
    id: 'spring_pad',
    label: 'Spring Pad',
    category: 'Terrain',
    defaultType: 'bouncy',
    defaultWidth: 44,
    defaultHeight: 22,
    defaultColor: '#8B5CF6',
    defaultSolid: false,
  },
  {
    id: 'spike_trap',
    label: 'Iron Spikes',
    category: 'Hazards',
    defaultType: 'hazard',
    defaultWidth: 48,
    defaultHeight: 24,
    defaultColor: '#F43F5E',
    defaultSolid: false,
  },
  {
    id: 'plasma_drone',
    label: 'Sentinel Drone',
    category: 'Hazards',
    defaultType: 'enemy',
    defaultWidth: 34,
    defaultHeight: 34,
    defaultColor: '#F43F5E',
    defaultSolid: false,
  },
  {
    id: 'crystal_gem',
    label: 'Emerald Shard',
    category: 'Collectibles',
    defaultType: 'collectible',
    defaultWidth: 28,
    defaultHeight: 28,
    defaultColor: '#10B981',
    defaultSolid: false,
  },
  {
    id: 'gold_coin',
    label: 'Amber Orb',
    category: 'Collectibles',
    defaultType: 'collectible',
    defaultWidth: 28,
    defaultHeight: 28,
    defaultColor: '#F59E0B',
    defaultSolid: false,
  },
  {
    id: 'portal_gate',
    label: 'Rune Portal',
    category: 'Goals',
    defaultType: 'goal',
    defaultWidth: 48,
    defaultHeight: 64,
    defaultColor: '#8B5CF6',
    defaultSolid: false,
  },
];

const imageCache = new Map<string, HTMLImageElement>();

function getCachedImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    imageCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function drawSceneBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: GameSceneBlueprint['backgroundTheme'],
  timeSec: number,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (theme === 'deep-orbit') {
    grad.addColorStop(0, '#070B18');
    grad.addColorStop(1, '#101935');
  } else if (theme === 'slate-labyrinth') {
    grad.addColorStop(0, '#0B0E17');
    grad.addColorStop(1, '#151B2B');
  } else if (theme === 'citadel-night') {
    grad.addColorStop(0, '#0D0E17');
    grad.addColorStop(1, '#1E1B2E');
  } else if (theme === 'dawn-horizon') {
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(1, '#1E293B');
  } else {
    grad.addColorStop(0, '#0C0F1C');
    grad.addColorStop(1, '#181E34');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient stars / geometric parallax nodes
  ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  for (let i = 0; i < 28; i++) {
    const sx = ((i * 137 + 41) % width);
    const sy = ((i * 89 + 23) % (height - 80));
    const twinkle = 0.5 + 0.5 * Math.sin(timeSec * 1.6 + i);
    ctx.globalAlpha = 0.14 + twinkle * 0.22;
    ctx.fillRect(sx, sy, i % 3 === 0 ? 2.5 : 1.5, i % 3 === 0 ? 2.5 : 1.5);
  }
  ctx.globalAlpha = 1;

  // Subtle architectural horizon silhouette
  if (theme === 'midnight-ruins' || theme === 'citadel-night') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, height - 110);
    ctx.lineTo(140, height - 165);
    ctx.lineTo(290, height - 95);
    ctx.lineTo(480, height - 190);
    ctx.lineTo(680, height - 120);
    ctx.lineTo(840, height - 175);
    ctx.lineTo(width, height - 105);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawGameObject(
  ctx: CanvasRenderingContext2D,
  obj: {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    color: string;
    spriteId: string;
    customSpriteUrl?: string;
    type: GameObject['type'];
  },
  timeSec: number,
  facing = 1,
): void {
  ctx.save();
  const cx = obj.x + obj.width / 2;
  const cy = obj.y + obj.height / 2;
  ctx.translate(cx, cy);
  if (obj.rotation) {
    ctx.rotate((obj.rotation * Math.PI) / 180);
  }
  if (obj.type === 'player' && facing < 0 && obj.spriteId !== 'starfighter') {
    ctx.scale(-1, 1);
  }

  const hw = obj.width / 2;
  const hh = obj.height / 2;

  if (obj.customSpriteUrl) {
    const img = getCachedImage(obj.customSpriteUrl);
    if (img) {
      ctx.drawImage(img, -hw, -hh, obj.width, obj.height);
      ctx.restore();
      return;
    }
  }

  switch (obj.spriteId) {
    case 'explorer':
    case 'knight': {
      // Cloak / armored torso
      ctx.fillStyle = obj.color;
      ctx.beginPath();
      ctx.roundRect(-hw + 3, -hh + 10, obj.width - 6, obj.height - 14, 6);
      ctx.fill();

      // Hood / helmet
      ctx.fillStyle = obj.spriteId === 'knight' ? '#475569' : '#312E81';
      ctx.beginPath();
      ctx.roundRect(-hw + 4, -hh, obj.width - 8, obj.height * 0.48, 8);
      ctx.fill();

      // Visor / eyes
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(2, -hh + 9, 7, 4);

      // Boots
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-hw + 6, hh - 7, 8, 7);
      ctx.fillRect(hw - 14, hh - 7, 8, 7);
      break;
    }

    case 'starfighter': {
      ctx.fillStyle = obj.color;
      ctx.beginPath();
      ctx.moveTo(hw, 0);
      ctx.lineTo(-hw + 4, -hh + 2);
      ctx.lineTo(-hw + 10, 0);
      ctx.lineTo(-hw + 4, hh - 2);
      ctx.closePath();
      ctx.fill();

      // Cockpit glass
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.ellipse(2, 0, 7, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Thruster flicker
      ctx.fillStyle = '#F59E0B';
      const flame = 5 + Math.sin(timeSec * 30) * 3;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -5);
      ctx.lineTo(-hw - flame, 0);
      ctx.lineTo(-hw + 6, 5);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'stone_block':
    case 'moss_ledge':
    case 'prism_block': {
      ctx.fillStyle = obj.color || '#334155';
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, obj.width, obj.height, 4);
      ctx.fill();

      // Subtle bevel border
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-hw + 0.75, -hh + 0.75, obj.width - 1.5, obj.height - 1.5);

      if (obj.spriteId === 'moss_ledge') {
        ctx.fillStyle = '#10B981';
        ctx.fillRect(-hw + 2, -hh, obj.width - 4, 5);
      } else if (obj.spriteId === 'prism_block') {
        ctx.strokeStyle = '#8B5CF6';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-hw + 4, -hh + 4, obj.width - 8, obj.height - 8);
      }
      break;
    }

    case 'spike_trap': {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(-hw, hh - 6, obj.width, 6);
      const count = Math.max(2, Math.floor(obj.width / 12));
      const sw = obj.width / count;
      ctx.fillStyle = obj.color || '#F43F5E';
      for (let i = 0; i < count; i++) {
        const sx = -hw + i * sw;
        ctx.beginPath();
        ctx.moveTo(sx + 1, hh - 5);
        ctx.lineTo(sx + sw / 2, -hh + 2);
        ctx.lineTo(sx + sw - 1, hh - 5);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'plasma_drone': {
      const hover = Math.sin(timeSec * 5) * 2;
      ctx.translate(0, hover);
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(hw, hh) - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = obj.color || '#F43F5E';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Core eye
      ctx.fillStyle = obj.color || '#F43F5E';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'crystal_gem': {
      const bob = Math.sin(timeSec * 4) * 3;
      ctx.translate(0, bob);
      ctx.fillStyle = obj.color || '#10B981';
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw - 2, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw + 2, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.moveTo(0, -hh + 3);
      ctx.lineTo(hw / 2, -2);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'gold_coin': {
      const bob = Math.sin(timeSec * 4.2) * 2.5;
      ctx.translate(0, bob);
      ctx.fillStyle = obj.color || '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(hw, hh) - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(hw, hh) - 6, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'spring_pad': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-hw, hh - 7, obj.width, 7);
      ctx.fillStyle = obj.color || '#8B5CF6';
      ctx.beginPath();
      ctx.roundRect(-hw + 2, -hh + 2, obj.width - 4, obj.height - 9, 4);
      ctx.fill();
      break;
    }

    case 'portal_gate': {
      // Stone archway
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-hw + 3, -hh + 3, obj.width - 6, obj.height - 4, [20, 20, 2, 2]);
      ctx.stroke();

      // Inner swirling portal
      const pulse = 0.75 + 0.25 * Math.sin(timeSec * 4);
      ctx.fillStyle = obj.color || '#8B5CF6';
      ctx.globalAlpha = 0.35 + pulse * 0.35;
      ctx.beginPath();
      ctx.roundRect(-hw + 8, -hh + 8, obj.width - 16, obj.height - 10, [16, 16, 2, 2]);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }

    default: {
      ctx.fillStyle = obj.color || '#64748B';
      ctx.fillRect(-hw, -hh, obj.width, obj.height);
    }
  }

  ctx.restore();
}
