import type {
  AbilityDefinition,
  AbilityParamsMap,
  BedrockBone,
  BedrockCube,
  BonePose,
  ElementId,
} from '../types/addon';
import { EXTRA_ABILITIES } from './extraAbilities';

/** Smooth easing utilities shared by Three.js preview and Bedrock keyframe export */
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeInCubic = (t: number): number => Math.pow(clamp01(t), 3);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Helper to build a symmetric ring of voxel segments on the XZ plane */
function makeRingCubes(
  radiusPx: number,
  heightPx: number,
  thicknessPx: number,
  segLenPx: number,
  segments: number,
  yOffsetPx: number,
  region: BedrockCube['region'],
  emissive = false
): BedrockCube[] {
  const cubes: BedrockCube[] = [];
  for (let i = 0; i < segments; i++) {
    const angleDeg = (360 / segments) * i;
    const rad = (angleDeg * Math.PI) / 180;
    const cx = Math.sin(rad) * radiusPx;
    const cz = Math.cos(rad) * radiusPx;
    cubes.push({
      origin: [
        cx - segLenPx / 2,
        yOffsetPx - heightPx / 2,
        cz - thicknessPx / 2,
      ],
      size: [segLenPx, heightPx, thicknessPx],
      pivot: [cx, yOffsetPx, cz],
      rotation: [0, angleDeg, 0],
      region,
      emissive,
    });
  }
  return cubes;
}

/** Build one articulated Eastern voxel dragon (head, jaw, horns, spine segments, tail) */
function makeDragonBones(prefix: 'dragon_a' | 'dragon_b'): BedrockBone[] {
  const bones: BedrockBone[] = [];
  bones.push({
    name: `${prefix}_head`,
    pivot: [0, 18, 0],
    cubes: [
      // Snout & skull (faces +Z in studio preview; exported as -Z forward in Bedrock)
      { origin: [-5, 16, -2], size: [10, 7, 13], region: 'primary', emissive: true },
      // Glowing eye ridge
      { origin: [-5.5, 21, 1], size: [11, 2.5, 6], region: 'core', emissive: true },
      // Upper fangs / brow crest
      { origin: [-3.5, 22, 9], size: [7, 2.5, 4], region: 'secondary', emissive: true },
      // Swept left horn
      { origin: [-6.5, 22, -8], size: [2.5, 3, 10], pivot: [-5.25, 22, 0], rotation: [22, -16, 0], region: 'dark' },
      // Swept right horn
      { origin: [4, 22, -8], size: [2.5, 3, 10], pivot: [5.25, 22, 0], rotation: [22, 16, 0], region: 'dark' },
      // Fire whisker left/right
      { origin: [-9, 17.5, 7], size: [4.5, 1.5, 1.5], rotation: [0, -25, 0], region: 'core', emissive: true },
      { origin: [4.5, 17.5, 7], size: [4.5, 1.5, 1.5], rotation: [0, 25, 0], region: 'core', emissive: true },
    ],
  });
  bones.push({
    name: `${prefix}_jaw`,
    parent: `${prefix}_head`,
    pivot: [0, 16, -1],
    cubes: [
      { origin: [-4, 13, 0], size: [8, 3, 11], region: 'secondary', emissive: true },
      { origin: [-3, 15, 7], size: [6, 1.5, 3], region: 'core', emissive: true },
    ],
  });
  // Articulated sinuous body segments
  for (let i = 1; i <= 4; i++) {
    const scale = 1 - i * 0.13;
    const w = 8.5 * scale;
    const h = 7.5 * scale;
    const len = 10.5;
    bones.push({
      name: `${prefix}_seg_${i}`,
      pivot: [0, 18, -i * 10],
      cubes: [
        {
          origin: [-w / 2, 18 - h / 2, -i * 10 - len / 2],
          size: [w, h, len],
          region: i % 2 === 1 ? 'primary' : 'secondary',
          emissive: i <= 2,
        },
        // Dorsal flame fin
        {
          origin: [-1.2, 18 + h / 2, -i * 10 - 4],
          size: [2.4, 5.2 * scale, 7.5],
          pivot: [0, 18 + h / 2, -i * 10],
          rotation: [-22, 0, 0],
          region: 'core',
          emissive: true,
        },
      ],
    });
  }
  return bones;
}

/* ============================================================================
 * 1. 火の型：烈火の陣 (Firebending)
 *    Skill: 炎螺旋の双鞭 (Twin Cross-Slash Flame Whips)
 *    Ult:   双炎龍の咆哮 (Twin Fire Dragons Helix)
 * ============================================================================ */
const fireSkillBones: BedrockBone[] = [];
for (const side of ['l', 'r'] as const) {
  const sx = side === 'l' ? 1 : -1;
  // 4 articulated whip segments sprouting like wings then X-slashing forward
  for (let i = 0; i < 4; i++) {
    const w = 5.5 - i * 0.8;
    const h = 5.2 - i * 0.6;
    const len = i === 3 ? 16 : 13;
    fireSkillBones.push({
      name: `whip_${side}_${i}`,
      pivot: [sx * 8, 19, 8],
      cubes: [
        {
          origin: [sx * 8 - w / 2, 19 - h / 2, 8 + i * 11],
          size: [w, h, len],
          region: i === 3 ? 'core' : i % 2 === 0 ? 'primary' : 'secondary',
          emissive: true,
        },
        // Glowing spark crest / blade ridge
        {
          origin: [sx * 8 - 1.2, 19 + h / 2, 10 + i * 11],
          size: [2.4, 4.2 - i * 0.5, 9],
          region: i === 0 ? 'dark' : 'core',
          emissive: i > 0,
        },
      ],
    });
  }
}
// Central X-slash burst core that blooms on whip collision
fireSkillBones.push({
  name: 'whip_cross',
  pivot: [0, 19, 28],
  cubes: [
    { origin: [-20, 17, 25], size: [40, 4, 6], pivot: [0, 19, 28], rotation: [0, 0, 38], region: 'core', emissive: true },
    { origin: [-20, 17, 25], size: [40, 4, 6], pivot: [0, 19, 28], rotation: [0, 0, -38], region: 'secondary', emissive: true },
  ],
});

const fireAbility: AbilityDefinition = {
  id: 'fire',
  entitySkillId: 'elemental:fire_arc',
  entityUltId: 'elemental:fire_twin_dragon',
  itemSkillId: 'elemental:fire_skill_scroll',
  itemUltId: 'elemental:fire_ult_scroll',
  nameJa: '烈火の陣',
  styleJa: '火の型',
  avatarMotifJa: '火の国の拳法・龍の舞',
  descriptionJa:
    '左右に大きく開いた二本の炎鞭が交差斬り（X字スラッシュ）となって突進し、ウルトでは二頭の巨大な炎龍が周囲を旋回してから螺旋突進する攻撃特化型。',
  accentHex: '#EA580C',
  secondaryHex: '#F97316',
  coreHex: '#FDE047',
  darkHex: '#431407',
  ambientTintHex: '#2B1109',
  roleTag: 'fire',
  bonusHpHearts: 10,
  weapon: {
    itemId: 'elemental:fire_weapon',
    iconName: 'elemental_fire_weapon',
    nameJa: '烈火の双節棍',
    summaryJa: '命中時に短時間の移動速度上昇を得て連撃へ繋げやすい炎の双節棍。',
    attackDamage: 7,
    onHitEffectId: 'speed',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 0.4,
    swingDelaySec: 0.28,
    swingCooldownSec: 0.85,
  },
  telegraphCueJa: '二頭の炎龍が術者の周囲を螺旋上昇し、顎が大きく開く',
  skill: {
    id: 'fire_arc',
    nameJa: '炎螺旋の双鞭',
    summaryJa: '両手から伸びる二本の炎鞭を翼のように広げ、正面でX字に交差させながら前方の敵を切り裂く。',
    damage: 7,
    cooldownSec: 4.5,
    castTimeSec: 0.28,
    activeDurationSec: 1.05,
    travelDistance: 7.5,
    knockbackHorizontal: 1.15,
    knockbackVertical: 0.35,
    effectId: 'fire_resistance',
    effectDurationSec: 0,
    effectAmplifier: 0,
    hitbox: { width: 3.4, height: 1.9, depth: 2.0, offsetForward: 1.8, centerY: 1.25 },
    particleId: 'minecraft:basic_flame_particle',
    particleCount: 2,
    selfShakeIntensity: 0.25,
    selfShakeDurationSec: 0.28,
    selfSlowDurationSec: 0.65,
    selfSlowAmplifier: 1,
  },
  ult: {
    id: 'fire_twin_dragon',
    nameJa: '双炎龍の咆哮',
    summaryJa: '1.6秒の旋回待機モーションの後、二頭の炎龍が螺旋を描きながら直線上に突進する。',
    damage: 16,
    cooldownSec: 18,
    castTimeSec: 1.6,
    activeDurationSec: 1.7,
    travelDistance: 12.5,
    knockbackHorizontal: 2.1,
    knockbackVertical: 0.7,
    effectId: 'instant_damage',
    effectDurationSec: 0,
    effectAmplifier: 0,
    hitbox: { width: 4.2, height: 2.8, depth: 2.6, offsetForward: 1.8, centerY: 1.8 },
    particleId: 'minecraft:basic_flame_particle',
    particleCount: 3,
    selfShakeIntensity: 0.55,
    selfShakeDurationSec: 0.55,
    selfSlowDurationSec: 1.6,
    selfSlowAmplifier: 2,
    followCasterDuringCharge: true,
    chargeOffsetForward: 0,
  },
  skillBones: fireSkillBones,
  ultBones: [...makeDragonBones('dragon_a'), ...makeDragonBones('dragon_b')],
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        // Wrapped lower handle
        { origin: [-1.5, 4, -1.5], size: [3, 18, 3], region: 'dark' },
        // Ember pommel cap
        { origin: [-2.2, 2, -2.2], size: [4.4, 2.5, 4.4], region: 'primary', emissive: true },
        // Gold-flame upper collar
        { origin: [-2.4, 21.5, -2.4], size: [4.8, 3, 4.8], region: 'core', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 24.5, 0],
      cubes: [
        // Glowing chain links
        { origin: [-1, 24.5, -1], size: [2, 6, 2], region: 'core', emissive: true },
        // Swinging outer flame baton
        { origin: [-1.8, 30.5, -1.8], size: [3.6, 17, 3.6], region: 'primary', emissive: true },
        // Flared ember tip blade
        { origin: [-2.8, 43, -1.2], size: [5.6, 7, 2.4], region: 'secondary', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose(boneName, t): BonePose {
    // 0..0.32 wind-up behind shoulder, 0.32..0.66 explosive diagonal whip slash, 0.66..1.0 recover
    if (boneName === 'weapon_tip') {
      const lag = easeInOutCubic(clamp01((t - 0.14) / 0.56));
      return {
        rotation: [Math.sin(t * Math.PI * 2) * 28 + lag * 35, 0, Math.sin(t * Math.PI) * 24],
      };
    }
    const wind = easeOutCubic(clamp01(t / 0.32));
    const slash = easeInOutCubic(clamp01((t - 0.3) / 0.34));
    const rec = easeInOutCubic(clamp01((t - 0.66) / 0.34));
    return {
      position: [lerp(0, -4, wind) + slash * 8 - rec * 4, lerp(0, 5, wind) - slash * 6 + rec * 1, lerp(0, 14, slash) - rec * 14],
      rotation: [lerp(18, -58, wind) + slash * 158 - rec * 100, lerp(0, -28, wind) + slash * 62 - rec * 34, lerp(0, -22, wind) + slash * 44 - rec * 22],
      scale: [1, 1, 1],
    };
  },
  // 火：双節棍の鞭のような激しい横クロス・スナップ連撃！
  evaluateWeaponCasterPose(t) {
    const coil = easeOutCubic(clamp01(t / 0.28));
    const snap = easeInOutCubic(clamp01((t - 0.26) / 0.26));
    const whip2 = Math.sin(clamp01((t - 0.5) / 0.28) * Math.PI);
    const rec = easeOutCubic(clamp01((t - 0.72) / 0.28));
    return {
      body: [lerp(0, -6, coil) + snap * 18 - rec * 12, lerp(0, -26, coil) + snap * 58 - rec * 32, 0],
      rightArm: [lerp(0, -88, coil) + snap * 18 + whip2 * -22 + rec * 70, lerp(0, 46, coil) - snap * 94 + rec * 48, lerp(0, -42, coil) + snap * 66 - rec * 24],
      leftArm: [lerp(0, -42, coil) + snap * 62 - rec * 20, lerp(0, -16, coil) + snap * 24 - rec * 8, lerp(0, 26, coil) - snap * 26],
      torsoY: -Math.sin(t * Math.PI) * 0.06,
    };
  },
  evaluateWeaponFirstPersonPose(t) {
    const coil = easeOutCubic(clamp01(t / 0.28));
    const snap = easeInOutCubic(clamp01((t - 0.26) / 0.22));
    const rebound = Math.sin(clamp01((t - 0.48) / 0.26) * Math.PI);
    const rec = easeOutCubic(clamp01((t - 0.72) / 0.28));
    return {
      position: [lerp(0, -8, coil) + snap * 26 - rebound * 14 - rec * 18, lerp(0, 2, coil) - snap * 4 + rebound * 5 + rec * 2, lerp(0, -3, coil) - snap * 9 + rec * 12],
      rotation: [lerp(0, -18, coil) + snap * 46 - rebound * 38 - rec * 28, lerp(0, -36, coil) + snap * 96 - rebound * 52 - rec * 60, lerp(0, -28, coil) + snap * 68 - rebound * 48 - rec * 40],
    };
  },
  evaluateSkillPose(boneName, t, phase): BonePose {
    if (phase === 'idle') {
      if (boneName === 'whip_cross') return { scale: [0.01, 0.01, 0.01] };
      const isL = boneName.includes('_l_');
      const idx = Number(boneName.split('_')[2] || 0);
      const sx = isL ? 1 : -1;
      const wave = Math.sin(t * Math.PI * 2 + idx * 0.6);
      return {
        position: [sx * (10 + idx * 4), wave * 3, 12],
        rotation: [wave * 8, sx * (22 + idx * 6), 0],
        scale: [0.85, 0.85, 0.85],
      };
    }

    // 3-beat choreography:
    // 0.00..0.32 -> Whips flare wide outward like fiery wings
    // 0.32..0.68 -> Snap inward in an X-cross slash while surging forward
    // 0.68..1.00 -> Twin whips coil forward through target & fade cleanly
    if (boneName === 'whip_cross') {
      if (t < 0.32 || t > 0.92) return { scale: [0.01, 0.01, 0.01] };
      const k = clamp01((t - 0.32) / 0.25);
      const fade = t > 0.72 ? lerp(1, 0.05, (t - 0.72) / 0.2) : 1;
      return {
        position: [0, 0, lerp(10, 7.5 * 16, easeOutCubic(t))],
        rotation: [0, 0, lerp(0, 20, k)],
        scale: [lerp(0.2, 1.28, easeOutCubic(k)) * fade, lerp(0.2, 1.28, easeOutCubic(k)) * fade, fade],
      };
    }

    const isL = boneName.includes('_l_');
    const idx = Number(boneName.split('_')[2] || 0);
    const sx = isL ? 1 : -1;
    const delayT = clamp01(t - idx * 0.045);

    const openK = easeOutCubic(clamp01(delayT / 0.32));
    const slashK = easeInOutCubic(clamp01((delayT - 0.3) / 0.36));
    const forwardZ = lerp(6, 7.5 * 16, easeOutCubic(delayT));
    const spreadX = lerp(lerp(6, 30, openK), -sx * 8, slashK);
    const whipY = Math.sin(delayT * Math.PI * 2 + idx * 0.45) * 7 + (isL ? 1 : -1) * lerp(0, 8, slashK) * (1 - slashK * 0.5);
    const yawDeg = lerp(lerp(0, sx * 42, openK), -sx * 28, slashK);
    const fade = t > 0.84 ? lerp(1, 0.05, (t - 0.84) / 0.16) : 1;

    return {
      position: [spreadX, whipY, forwardZ],
      rotation: [Math.cos(delayT * Math.PI * 2) * 8, yawDeg, sx * lerp(15, -22, slashK)],
      scale: [fade, fade, fade],
    };
  },
  evaluateUltPose(boneName, t, phase): BonePose {
    const isA = boneName.startsWith('dragon_a');
    const sign = isA ? 1 : -1;
    const baseAngleOffset = isA ? 0 : Math.PI;

    if (phase === 'idle') {
      const angle = t * Math.PI * 2 + baseAngleOffset;
      const r = 34;
      const match = boneName.match(/seg_(\d)/);
      const segIdx = match ? Number(match[1]) : 0;
      if (boneName.endsWith('_jaw')) return { rotation: [-14 - Math.sin(t * Math.PI * 4) * 6, 0, 0] };
      const segA = angle - segIdx * 0.34;
      return {
        position: [Math.cos(segA) * r, 10 + Math.sin(angle * 2 - segIdx * 0.3) * 7, Math.sin(segA) * r],
        rotation: [Math.cos(segA * 2) * 10, -(segA * 180) / Math.PI, 0],
        scale: [0.85, 0.85, 0.85],
      };
    }

    if (phase === 'ult_charge') {
      const rise = easeInOutCubic(t);
      const swirl = t * Math.PI * 2.5 + baseAngleOffset;
      const r = lerp(42, 26, rise);
      if (boneName.endsWith('_jaw')) {
        return { rotation: [lerp(-8, -42, rise), 0, 0] };
      }
      const match = boneName.match(/seg_(\d)/);
      const segIdx = match ? Number(match[1]) : 0;
      const segAngle = swirl - segIdx * 0.32;
      const s = lerp(0.5, 1.15, rise);
      return {
        position: [
          Math.cos(segAngle) * r,
          lerp(-4, 24, rise) + Math.sin(swirl * 1.5 - segIdx * 0.4) * 6,
          Math.sin(segAngle) * r,
        ],
        rotation: [-12 * rise, -(segAngle * 180) / Math.PI, sign * 12 * rise],
        scale: [s, s, s],
      };
    }

    // ult_release: Twin Dragons weave forward in a grand corkscrew helix!
    if (boneName.endsWith('_jaw')) {
      return { rotation: [-28 + Math.sin(t * Math.PI * 6) * 14, 0, 0] };
    }
    const match = boneName.match(/seg_(\d)/);
    const segIdx = match ? Number(match[1]) : 0;
    const delayedT = Math.max(0, t - segIdx * 0.032);
    const delayedZ = lerp(20, 20 + 12.5 * 16, easeOutCubic(delayedT));
    const helix = delayedT * Math.PI * 4 + baseAngleOffset;
    const radius = lerp(24, 16, t) * (t < 0.15 ? t / 0.15 : 1);
    const fadeScale =
      t > 0.86
        ? lerp(1.15, 0.1, (t - 0.86) / 0.14)
        : lerp(0.95, 1.15, Math.sin(t * Math.PI));

    return {
      position: [
        Math.cos(helix) * radius,
        6 + Math.sin(helix) * (radius * 0.58),
        delayedZ,
      ],
      rotation: [
        Math.cos(helix) * 14,
        Math.sin(helix) * -20,
        sign * Math.sin(helix * 0.5) * 16,
      ],
      scale: [fadeScale, fadeScale, fadeScale],
    };
  },
  evaluateSkillHitboxOffset(t, config) {
    const p = easeOutCubic(t);
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * p,
      scale: t > 0.84 ? lerp(1, 0.1, (t - 0.84) / 0.16) : lerp(0.75, 1.12, p),
      active: t >= 0.18 && t <= 0.88,
    };
  },
  evaluateUltHitboxOffset(t, config) {
    const p = easeOutCubic(t);
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * p,
      scale: t > 0.86 ? lerp(1.15, 0.1, (t - 0.86) / 0.14) : 1.0,
      active: t >= 0.05 && t <= 0.9,
    };
  },
  evaluateCasterPose(phase, t) {
    if (phase === 'ult_charge') {
      const k = easeInOutCubic(t);
      return {
        leftArm: [-lerp(15, 125, k), -lerp(0, 35, k), lerp(0, -25, k)],
        rightArm: [-lerp(15, 125, k), lerp(0, 35, k), lerp(0, 25, k)],
        torsoY: Math.sin(t * Math.PI * 2) * 0.08 + k * 0.15,
        torsoLean: -k * 10,
      };
    }
    if (phase === 'ult_release') {
      const k = easeOutCubic(Math.min(1, t * 2.5));
      return {
        leftArm: [-lerp(125, 92, k), 12, 0],
        rightArm: [-lerp(125, 92, k), -12, 0],
        torsoY: 0,
        torsoLean: lerp(-10, 18, k),
      };
    }
    if (phase === 'skill') {
      const open = easeOutCubic(clamp01(t / 0.32));
      const cross = easeInOutCubic(clamp01((t - 0.3) / 0.35));
      return {
        leftArm: [-lerp(20, 88, open), lerp(-45, 28, cross), lerp(-25, 10, cross)],
        rightArm: [-lerp(20, 88, open), lerp(45, -28, cross), lerp(25, -10, cross)],
        torsoY: 0,
        torsoLean: 14 * cross,
      };
    }
    return {
      leftArm: [-12 + Math.sin(t * Math.PI * 2) * 6, 0, -6],
      rightArm: [-18 - Math.sin(t * Math.PI * 2) * 6, 0, 6],
      torsoY: 0,
      torsoLean: 0,
    };
  },
};

/* ============================================================================
 * 2. 水の型：蒼氷の渦 (Waterbending)
 *    Skill: 蒼龍の渦牢 (Gliding Serpent Ring & Snap-Up Ice Fangs)
 *    Ult:   氷華の津波 (Glacial Lotus Tsunami)
 * ============================================================================ */
const waterSkillBones: BedrockBone[] = [
  {
    name: 'coil_ring',
    pivot: [0, 8, 0],
    cubes: makeRingCubes(24, 5, 4.5, 14, 10, 8, 'primary', false),
  },
  // 4 huge curved crystalline ice fangs erupting inward like freezing jaws
  ...([0, 1, 2, 3] as const).map((i): BedrockBone => {
    const deg = i * 90 + 45;
    const rad = (deg * Math.PI) / 180;
    const rx = Math.sin(rad) * 24;
    const rz = Math.cos(rad) * 24;
    return {
      name: `ice_fang_${i}`,
      pivot: [rx, 0, rz],
      cubes: [
        { origin: [rx - 5, 0, rz - 4], size: [10, 22, 8], region: 'secondary' },
        { origin: [rx - 3.5, 20, rz - 3], size: [7, 16, 6], region: 'core', emissive: true },
        { origin: [rx - 2, 34, rz - 2], size: [4, 9, 4], region: 'core', emissive: true },
      ],
    };
  }),
  // Central swirling water spire shooting up as the jaws close
  {
    name: 'water_geyser',
    pivot: [0, 0, 0],
    cubes: [
      { origin: [-7, 0, -7], size: [14, 30, 14], region: 'primary', emissive: false },
      { origin: [-4.5, 26, -4.5], size: [9, 18, 9], region: 'core', emissive: true },
    ],
  },
];

const waterUltBones: BedrockBone[] = [];
for (let i = 0; i < 8; i++) {
  const angleDeg = i * 45;
  waterUltBones.push({
    name: `wave_pillar_${i}`,
    pivot: [0, 0, 0],
    cubes: [
      { origin: [-7, 0, -5], size: [14, 24, 10], region: i % 2 === 0 ? 'primary' : 'secondary' },
      {
        origin: [-4.5, 22, -4],
        size: [9, 14, 8],
        pivot: [0, 22, 0],
        rotation: [12, angleDeg * 0.1, 0],
        region: 'core',
        emissive: true,
      },
      { origin: [-8.5, 0, -6.5], size: [17, 5, 13], region: 'dark' },
    ],
  });
}

const waterAbility: AbilityDefinition = {
  id: 'water',
  entitySkillId: 'elemental:water_whip',
  entityUltId: 'elemental:water_tsunami',
  itemSkillId: 'elemental:water_skill_scroll',
  itemUltId: 'elemental:water_ult_scroll',
  nameJa: '蒼氷の渦',
  styleJa: '水の型',
  avatarMotifJa: '水の部族・太極の流し',
  descriptionJa:
    '水環が滑走して敵の足元へ回り込み、4本の巨大な氷牙が一斉に突き上がって挟み込む蒼龍の渦牢。ウルトでは巨大な氷華の津波壁が押し寄せる。',
  accentHex: '#0284C7',
  secondaryHex: '#38BDF8',
  coreHex: '#E0F2FE',
  darkHex: '#0C4A6E',
  ambientTintHex: '#0A1E2F',
  roleTag: 'water',
  bonusHpHearts: 12,
  weapon: {
    itemId: 'elemental:water_weapon',
    iconName: 'elemental_water_weapon',
    nameJa: '蒼氷の長薙刀',
    summaryJa: '命中した敵に軽い鈍化を与え、中距離の差し合いを制する氷の長薙刀。',
    attackDamage: 6,
    onHitEffectId: 'slowness',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 0.45,
    swingDelaySec: 0.26,
    swingCooldownSec: 0.9,
  },
  telegraphCueJa: '8本の蒼氷柱が蓮華状に術者の周囲へ立ち上がり、先端が内側へ傾く',
  skill: {
    id: 'water_whip',
    nameJa: '蒼龍の渦牢',
    summaryJa: '水面を滑る水環を前方へ送り込み、4本の氷牙と間欠泉を同時に突き上げて相手を凍結・足止めする。',
    damage: 7,
    cooldownSec: 4.5,
    castTimeSec: 0.3,
    activeDurationSec: 1.25,
    travelDistance: 6.5,
    knockbackHorizontal: 0.45,
    knockbackVertical: 0.72,
    effectId: 'slowness',
    effectDurationSec: 3,
    effectAmplifier: 2,
    hitbox: { width: 3.4, height: 2.8, depth: 3.4, offsetForward: 1.4, centerY: 1.45 },
    particleId: 'minecraft:water_splash_particle',
    particleCount: 2,
    selfShakeIntensity: 0.2,
    selfShakeDurationSec: 0.25,
    selfSlowDurationSec: 0.6,
    selfSlowAmplifier: 1,
  },
  ult: {
    id: 'water_tsunami',
    nameJa: '氷華の津波',
    summaryJa: '1.8秒の氷華展開の後、横幅5.4ブロックの氷塊付き津波壁が真っ直ぐ押し流す。',
    damage: 14,
    cooldownSec: 17,
    castTimeSec: 1.8,
    activeDurationSec: 1.9,
    travelDistance: 11.5,
    knockbackHorizontal: 2.3,
    knockbackVertical: 0.8,
    effectId: 'slowness',
    effectDurationSec: 5,
    effectAmplifier: 2,
    hitbox: { width: 5.4, height: 3.0, depth: 2.0, offsetForward: 1.8, centerY: 1.55 },
    particleId: 'minecraft:water_splash_particle',
    particleCount: 3,
    selfShakeIntensity: 0.48,
    selfShakeDurationSec: 0.55,
    selfSlowDurationSec: 1.8,
    selfSlowAmplifier: 2,
    followCasterDuringCharge: true,
    chargeOffsetForward: 0,
  },
  skillBones: waterSkillBones,
  ultBones: waterUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        // Long slender naginata shaft
        { origin: [-1.2, -4, -1.2], size: [2.4, 34, 2.4], region: 'dark' },
        // End spike cap
        { origin: [-1.8, -7, -1.8], size: [3.6, 3.2, 3.6], region: 'secondary' },
        // Ice-lotus guard
        { origin: [-3.5, 29, -2.5], size: [7, 2.4, 5], region: 'core', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 31, 0],
      cubes: [
        // Curved glacial naginata blade
        { origin: [-0.9, 31, -1.6], size: [1.8, 16, 4.4], region: 'primary', emissive: false },
        { origin: [-0.8, 43, -0.4], size: [1.6, 12, 4.8], pivot: [0, 43, 0], rotation: [12, 0, 0], region: 'secondary', emissive: true },
        { origin: [-0.6, 51, 2.0], size: [1.2, 7, 3.2], pivot: [0, 51, 2], rotation: [24, 0, 0], region: 'core', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose(boneName, t): BonePose {
    if (boneName === 'weapon_tip') {
      return { rotation: [Math.sin(t * Math.PI) * 10, 0, 0] };
    }
    // Wide graceful horizontal crescent naginata sweep
    const wind = easeOutCubic(clamp01(t / 0.28));
    const sweep = easeInOutCubic(clamp01((t - 0.26) / 0.4));
    const rec = easeInOutCubic(clamp01((t - 0.68) / 0.32));
    return {
      position: [lerp(0, -10, wind) + sweep * 20 - rec * 10, lerp(0, -3, wind) + rec * 3, lerp(0, 12, sweep) - rec * 12],
      rotation: [lerp(18, 72, wind) + sweep * 18 - rec * 72, lerp(0, -78, wind) + sweep * 164 - rec * 86, lerp(0, -20, wind) + sweep * 40 - rec * 20],
      scale: [1, 1, 1],
    };
  },
  // 水：太極拳のように下から上へ滑らかに凪ぐ薙刀の流弧払い！
  evaluateWeaponCasterPose(t) {
    const draw = easeOutCubic(clamp01(t / 0.28));
    const arc = easeInOutCubic(clamp01((t - 0.26) / 0.42));
    const rec = easeOutCubic(clamp01((t - 0.68) / 0.32));
    return {
      body: [lerp(0, 10, draw) - arc * 16 + rec * 6, lerp(0, 22, draw) - arc * 52 + rec * 30, 0],
      rightArm: [lerp(0, -22, draw) - arc * 96 + rec * 118, lerp(0, -52, draw) + arc * 98 - rec * 46, lerp(0, 26, draw) - arc * 54 + rec * 28],
      leftArm: [lerp(0, -48, draw) - arc * 26 + rec * 74, lerp(0, 24, draw) - arc * 38 + rec * 14, lerp(0, -18, draw) + arc * 30 - rec * 12],
      torsoY: -0.04 * Math.sin(t * Math.PI),
    };
  },
  evaluateWeaponFirstPersonPose(t) {
    const draw = easeOutCubic(clamp01(t / 0.28));
    const arc = easeInOutCubic(clamp01((t - 0.26) / 0.4));
    const rec = easeOutCubic(clamp01((t - 0.68) / 0.32));
    return {
      position: [lerp(0, 12, draw) - arc * 28 + rec * 16, lerp(0, -9, draw) + arc * 18 - rec * 9, lerp(0, -2, draw) - arc * 6 + rec * 8],
      rotation: [lerp(0, 32, draw) - arc * 66 + rec * 34, lerp(0, 42, draw) - arc * 94 + rec * 52, lerp(0, 44, draw) - arc * 92 + rec * 48],
    };
  },
  evaluateSkillPose(boneName, t, phase): BonePose {
    if (phase === 'idle') {
      const zBase = 36;
      if (boneName === 'coil_ring') {
        return { position: [0, Math.sin(t * Math.PI * 2) * 2, zBase], rotation: [0, t * 360, 0] };
      }
      if (boneName === 'water_geyser') {
        return { position: [0, -14, zBase], scale: [0.65, 0.35 + Math.sin(t * Math.PI * 2) * 0.1, 0.65] };
      }
      const idx = Number(boneName.split('_')[2] || 0);
      const deg = idx * 90 + 45;
      return {
        position: [0, -10 + Math.sin(t * Math.PI * 2 + idx) * 2, zBase],
        rotation: [-12, deg * 0.05, 0],
        scale: [0.72, 0.55, 0.72],
      };
    }

    // 3-beat choreography:
    // 0.00..0.38 -> Water coil glides rapidly ahead along the ground
    // 0.38..0.68 -> 4 jagged ice fangs erupt upward and clamp inward + geyser bursts
    // 0.68..1.00 -> Hold dramatic crystal prison then retract smoothly
    const glide = easeOutCubic(clamp01(t / 0.42));
    const snap = easeOutCubic(clamp01((t - 0.34) / 0.24));
    const fade = t > 0.8 ? lerp(1, 0.02, (t - 0.8) / 0.2) : 1;
    const targetZ = lerp(18, 18 + 6.5 * 16, glide);

    if (boneName === 'coil_ring') {
      return {
        position: [0, lerp(0, 6, snap), targetZ],
        rotation: [0, t * 540, 0],
        scale: [lerp(0.55, 1.12, glide) * fade, fade, lerp(0.55, 1.12, glide) * fade],
      };
    }
    if (boneName === 'water_geyser') {
      return {
        position: [0, lerp(-38, 0, snap), targetZ],
        rotation: [0, -t * 420, 0],
        scale: [snap * fade, Math.max(0.01, snap * fade * 1.1), snap * fade],
      };
    }
    const idx = Number(boneName.split('_')[2] || 0);
    const deg = idx * 90 + 45;
    const rad = (deg * Math.PI) / 180;
    const clampIn = easeInOutCubic(clamp01((t - 0.48) / 0.22));
    return {
      position: [
        -Math.sin(rad) * clampIn * 7,
        lerp(-36, 0, snap),
        targetZ - Math.cos(rad) * clampIn * 7,
      ],
      rotation: [
        -Math.cos(rad) * lerp(-22, 18, clampIn),
        0,
        Math.sin(rad) * lerp(-22, 18, clampIn),
      ],
      scale: [0.95 * fade, Math.max(0.01, snap * 1.05 * fade), 0.95 * fade],
    };
  },
  evaluateUltPose(boneName, t, phase): BonePose {
    const idx = Number(boneName.split('_')[2] || 0);
    const angle = (idx / 8) * Math.PI * 2;

    if (phase === 'idle') {
      const spin = angle + t * Math.PI * 2;
      return {
        position: [Math.cos(spin) * 36, Math.sin(spin * 2) * 2.5, Math.sin(spin) * 36],
        rotation: [0, -(spin * 180) / Math.PI + 90, 0],
        scale: [0.85, 0.65 + Math.sin(t * Math.PI * 2 + idx) * 0.12, 0.85],
      };
    }

    if (phase === 'ult_charge') {
      const rise = easeOutCubic(t);
      const spin = angle + easeInOutCubic(t) * Math.PI * 1.5;
      const r = lerp(46, 30, rise);
      return {
        position: [Math.cos(spin) * r, lerp(-22, 0, rise), Math.sin(spin) * r],
        rotation: [lerp(28, -14, rise), -(spin * 180) / Math.PI + 90, 0],
        scale: [0.95, lerp(0.25, 1.35, rise), 0.95],
      };
    }

    const snap = easeOutCubic(Math.min(1, t * 4));
    const push = easeInOutCubic(t);
    const lineX = (idx - 3.5) * 10.6;
    const archCurve = -Math.abs(idx - 3.5) * 2.2;
    const arcHeight = 1.35 - Math.abs(idx - 3.5) * 0.08;
    const crestTilt = lerp(-15, 22, t);
    const fade = t > 0.85 ? lerp(1, 0.05, (t - 0.85) / 0.15) : 1;

    return {
      position: [
        lerp(Math.cos(angle) * 30, lineX, snap),
        lerp(0, -1, push),
        lerp(Math.sin(angle) * 30, 18 + 11.5 * 16 * push + archCurve, snap),
      ],
      rotation: [crestTilt, 0, 0],
      scale: [0.95, arcHeight * fade, lerp(0.95, 1.3, snap) * fade],
    };
  },
  evaluateSkillHitboxOffset(t, config) {
    const glide = easeOutCubic(clamp01(t / 0.42));
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * glide,
      scale: t > 0.82 ? lerp(1, 0.1, (t - 0.82) / 0.18) : 1,
      active: t >= 0.36 && t <= 0.88,
    };
  },
  evaluateUltHitboxOffset(t, config) {
    const p = easeInOutCubic(t);
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * p,
      scale: t > 0.85 ? lerp(1, 0.05, (t - 0.85) / 0.15) : 1,
      active: t >= 0.08 && t <= 0.9,
    };
  },
  evaluateCasterPose(phase, t) {
    if (phase === 'ult_charge') {
      const s = t * Math.PI * 2;
      return {
        leftArm: [-80 + Math.sin(s) * 28, -32, -25],
        rightArm: [-80 - Math.sin(s) * 28, 32, 25],
        torsoY: Math.sin(t * Math.PI) * 0.25,
        torsoLean: -6 * Math.sin(t * Math.PI),
      };
    }
    if (phase === 'ult_release') {
      const p = easeOutCubic(Math.min(1, t * 2.4));
      return {
        leftArm: [-lerp(100, 88, p), -10, -14],
        rightArm: [-lerp(100, 88, p), 10, 14],
        torsoY: 0,
        torsoLean: 14 * p,
      };
    }
    if (phase === 'skill') {
      const rise = easeOutCubic(clamp01((t - 0.32) / 0.25));
      return {
        leftArm: [-lerp(55, 118, rise), -22, -16],
        rightArm: [-lerp(55, 118, rise), 22, 16],
        torsoY: 0.06 * rise,
        torsoLean: lerp(12, -4, rise),
      };
    }
    return {
      leftArm: [-18, -10, -8 - Math.sin(t * Math.PI * 2) * 5],
      rightArm: [-18, 10, 8 + Math.sin(t * Math.PI * 2) * 5],
      torsoY: 0,
      torsoLean: 0,
    };
  },
};

/* ============================================================================
 * 3. 土の型：岩鋼の拳 (Earthbending)
 *    Skill: 岩盾の衝壁 (Erupting Interlocking Earth Fortress Ram)
 *    Ult:   巨神の砕拳 (Colossus Earth Gauntlet)
 * ============================================================================ */
const earthSkillBones: BedrockBone[] = [
  {
    name: 'shield_center',
    pivot: [0, 18, 0],
    cubes: [
      // Armored center monolith shield plate
      { origin: [-11, 2, -6], size: [22, 34, 11], region: 'primary' },
      // Glowing jade earth-rune stripe
      { origin: [-7, 15, -6.5], size: [14, 5, 12], region: 'core', emissive: true },
      // Forward ram plow wedge
      { origin: [-8, 3, 5], size: [16, 16, 12], pivot: [0, 11, 5], rotation: [14, 0, 0], region: 'dark' },
      { origin: [-6, 35, -5], size: [12, 6, 9], region: 'secondary' },
    ],
  },
  {
    name: 'shield_left',
    pivot: [-16, 18, -2],
    cubes: [
      { origin: [-28, 3, -7], size: [16, 29, 10], region: 'dark' },
      { origin: [-26, 20, -7.6], size: [12, 4, 11.2], region: 'core', emissive: true },
      { origin: [-27, 29, -5], size: [14, 6, 7], region: 'secondary' },
    ],
  },
  {
    name: 'shield_right',
    pivot: [16, 18, -2],
    cubes: [
      { origin: [12, 3, -7], size: [16, 29, 10], region: 'dark' },
      { origin: [14, 20, -7.6], size: [12, 4, 11.2], region: 'core', emissive: true },
      { origin: [13, 29, -5], size: [14, 6, 7], region: 'secondary' },
    ],
  },
  // Two low ground wedge rocks thrown outward to the sides as the shield plows forward
  {
    name: 'plow_l',
    pivot: [-18, 8, -10],
    cubes: [{ origin: [-25, 0, -17], size: [14, 16, 14], region: 'secondary' }],
  },
  {
    name: 'plow_r',
    pivot: [18, 8, -10],
    cubes: [{ origin: [11, 0, -17], size: [14, 16, 14], region: 'secondary' }],
  },
];

const earthUltBones: BedrockBone[] = [
  {
    name: 'fist_arm',
    pivot: [0, 10, 0],
    cubes: [
      { origin: [-14, 12, -26], size: [28, 22, 24], region: 'dark' },
      { origin: [-16, 10, -6], size: [32, 26, 7], region: 'core', emissive: true },
      { origin: [-18, 9, 1], size: [36, 28, 26], region: 'primary' },
      { origin: [-19, 10, 25], size: [8, 24, 10], region: 'secondary' },
      { origin: [-9.5, 11, 27], size: [8, 24, 11], region: 'secondary' },
      { origin: [1.5, 11, 27], size: [8, 24, 11], region: 'secondary' },
      { origin: [11, 10, 25], size: [8, 24, 10], region: 'secondary' },
      { origin: [-23, 8, 12], size: [11, 13, 18], rotation: [12, -22, 0], region: 'dark' },
    ],
  },
  ...([0, 1, 2, 3] as const).map((i): BedrockBone => ({
    name: `rubble_${i}`,
    pivot: [0, 0, 0],
    cubes: [
      { origin: [-8, 0, -8], size: [16, 14, 16], region: i % 2 === 0 ? 'primary' : 'dark' },
      { origin: [-4, 14, -4], size: [8, 3, 8], region: 'core', emissive: true },
    ],
  })),
];

const earthAbility: AbilityDefinition = {
  id: 'earth',
  entitySkillId: 'elemental:earth_pillars',
  entityUltId: 'elemental:earth_colossus_fist',
  itemSkillId: 'elemental:earth_skill_scroll',
  itemUltId: 'elemental:earth_ult_scroll',
  nameJa: '岩鋼の拳',
  styleJa: '土の型',
  avatarMotifJa: '土の王国・洪家拳の重撃',
  descriptionJa:
    '3枚連結の巨大な岩盾が目の前に隆起してから勢いよく突進し、敵を重く吹き飛ばす。ウルトでは巨大な岩鋼の拳を肩越しに大きく構えて粉砕の一撃を叩き込む。',
  accentHex: '#CA8A04',
  secondaryHex: '#A16207',
  coreHex: '#4ADE80',
  darkHex: '#44403C',
  ambientTintHex: '#1D1912',
  roleTag: 'earth',
  bonusHpHearts: 16,
  weapon: {
    itemId: 'elemental:earth_weapon',
    iconName: 'elemental_earth_weapon',
    nameJa: '岩鋼の大戦槌',
    summaryJa: '全役職で最も高い単発威力とノックバックを持つ翡翠の戦槌。',
    attackDamage: 8,
    onHitEffectId: 'resistance',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 0.9,
    swingDelaySec: 0.42,
    swingCooldownSec: 1.25,
  },
  telegraphCueJa: '地面の破砕岩が浮かび上がり、巨大な岩鋼の拳が右肩の斜め後ろへ引き絞られる',
  skill: {
    id: 'earth_pillars',
    nameJa: '岩盾の衝壁',
    summaryJa: '3枚連結の翡翠岩の盾が眼前に突き上がり、両翼を閉じながらブルドーザーのように敵を押し潰す。',
    damage: 8,
    cooldownSec: 5.0,
    castTimeSec: 0.35,
    activeDurationSec: 1.15,
    travelDistance: 7.0,
    knockbackHorizontal: 1.85,
    knockbackVertical: 0.65,
    hitbox: { width: 3.6, height: 2.3, depth: 1.6, offsetForward: 1.5, centerY: 1.2 },
    particleId: 'minecraft:basic_smoke_particle',
    particleCount: 2,
    selfShakeIntensity: 0.35,
    selfShakeDurationSec: 0.35,
    selfSlowDurationSec: 0.85,
    selfSlowAmplifier: 2,
  },
  ult: {
    id: 'earth_colossus_fist',
    nameJa: '巨神の砕拳',
    summaryJa: '2.0秒の重い溜めモーションの後、巨大拳が地を抉りながら直線へ叩き込まれる。',
    damage: 19,
    cooldownSec: 20,
    castTimeSec: 2.0,
    activeDurationSec: 1.5,
    travelDistance: 9.0,
    knockbackHorizontal: 2.6,
    knockbackVertical: 0.95,
    effectId: 'mining_fatigue',
    effectDurationSec: 4,
    effectAmplifier: 1,
    hitbox: { width: 3.8, height: 2.8, depth: 3.6, offsetForward: 1.8, centerY: 1.55 },
    particleId: 'minecraft:basic_smoke_particle',
    particleCount: 3,
    selfShakeIntensity: 0.72,
    selfShakeDurationSec: 0.65,
    selfSlowDurationSec: 2.0,
    selfSlowAmplifier: 3,
    followCasterDuringCharge: false,
    chargeOffsetForward: 2.2,
  },
  skillBones: earthSkillBones,
  ultBones: earthUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        // Thick reinforced stone shaft
        { origin: [-1.8, 0, -1.8], size: [3.6, 34, 3.6], region: 'dark' },
        // Grip collar rings
        { origin: [-2.6, 12, -2.6], size: [5.2, 2.5, 5.2], region: 'secondary' },
        { origin: [-2.6, 20, -2.6], size: [5.2, 2.5, 5.2], region: 'core', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 36, 0],
      cubes: [
        // Heavy monolithic warhammer head
        { origin: [-6.5, 31, -10], size: [13, 12, 20], region: 'primary' },
        // Beveled impact caps
        { origin: [-7.2, 32, -12], size: [14.4, 10, 3], region: 'secondary' },
        { origin: [-7.2, 32, 9], size: [14.4, 10, 3], region: 'secondary' },
        // Glowing jade rune inlay
        { origin: [-7.4, 35, -3], size: [14.8, 4, 6], region: 'core', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose(boneName, t): BonePose {
    if (boneName === 'weapon_tip') {
      // Subtle impact squash on ground slam
      const impact = t > 0.56 && t < 0.72 ? 1.12 : 1;
      return { scale: [impact, 1 / impact, impact] };
    }
    // Weighty slow overhead wind-up (0..0.44), explosive smash down (0.44..0.64), heavy recovery
    const wind = easeInOutCubic(clamp01(t / 0.44));
    const slam = easeInCubic(clamp01((t - 0.44) / 0.2));
    const rec = easeOutCubic(clamp01((t - 0.72) / 0.28));
    return {
      position: [0, lerp(0, 12, wind) - slam * 18 + rec * 6, lerp(0, -10, wind) + slam * 26 - rec * 16],
      rotation: [lerp(12, -82, wind) + slam * 178 - rec * 96, 0, Math.sin(t * Math.PI * 16) * (t > 0.2 && t < 0.44 ? 2.5 : 0)],
      scale: [1, 1, 1],
    };
  },
  // 土：両手で頭上高く振りかぶって真下へ叩き潰す巨岩の粉砕撃！
  evaluateWeaponCasterPose(t) {
    const hoist = easeInOutCubic(clamp01(t / 0.44));
    const slam = easeInCubic(clamp01((t - 0.44) / 0.2));
    const bounce = Math.sin(clamp01((t - 0.64) / 0.14) * Math.PI);
    const rec = easeOutCubic(clamp01((t - 0.72) / 0.28));
    return {
      body: [lerp(0, -18, hoist) + slam * 44 - bounce * 6 - rec * 26, 0, 0],
      rightArm: [lerp(0, -168, hoist) + slam * 126 - bounce * 10 + rec * 42, lerp(0, 8, hoist) - slam * 8, lerp(0, -10, hoist) + slam * 10],
      leftArm: [lerp(0, -164, hoist) + slam * 122 - bounce * 10 + rec * 42, lerp(0, -8, hoist) + slam * 8, lerp(0, 10, hoist) - slam * 10],
      torsoY: lerp(0, 0.05, hoist) - slam * 0.14 + rec * 0.09,
    };
  },
  evaluateWeaponFirstPersonPose(t) {
    const hoist = easeInOutCubic(clamp01(t / 0.44));
    const slam = easeInCubic(clamp01((t - 0.44) / 0.18));
    const bounce = Math.sin(clamp01((t - 0.62) / 0.16) * Math.PI);
    const rec = easeOutCubic(clamp01((t - 0.74) / 0.26));
    return {
      position: [0, lerp(0, 14, hoist) - slam * 26 + bounce * 4 + rec * 12, lerp(0, 4, hoist) - slam * 14 + rec * 10],
      rotation: [lerp(0, -68, hoist) + slam * 148 - bounce * 16 - rec * 80, 0, 0],
    };
  },
  evaluateSkillPose(boneName, t, phase): BonePose {
    if (phase === 'idle') {
      if (boneName.startsWith('plow_')) return { scale: [0.01, 0.01, 0.01] };
      const yaw = boneName === 'shield_left' ? 18 : boneName === 'shield_right' ? -18 : 0;
      return {
        position: [0, Math.sin(t * Math.PI * 2) * 1.5, 28],
        rotation: [0, yaw, 0],
        scale: [0.82, 0.82, 0.82],
      };
    }

    // 3-beat heavyweight choreography:
    // 0.00..0.28 -> Fortress wall erupts from ground right in front of caster
    // 0.28..0.85 -> Side wings lock inward & the entire ram charges heavily forward
    // 0.85..1.00 -> Impact sink back into ground
    const rise = easeOutCubic(clamp01(t / 0.26));
    const lock = easeInOutCubic(clamp01((t - 0.18) / 0.16));
    const charge = easeInOutCubic(clamp01((t - 0.26) / 0.6));
    const sink = t > 0.84 ? easeInCubic((t - 0.84) / 0.16) : 0;
    const zPos = lerp(20, 20 + 7.0 * 16, charge);
    const yPos = lerp(-36, 0, rise) - sink * 36;

    if (boneName === 'plow_l' || boneName === 'plow_r') {
      const sign = boneName === 'plow_l' ? -1 : 1;
      const spread = charge * 26;
      return {
        position: [sign * spread, lerp(-18, 0, rise) - sink * 20, zPos],
        rotation: [charge * 45, sign * 28, sign * charge * 35],
        scale: [Math.max(0.01, rise * (1 - sink)), Math.max(0.01, rise * (1 - sink)), Math.max(0.01, rise * (1 - sink))],
      };
    }

    if (boneName === 'shield_left') {
      return {
        position: [lerp(-8, 0, lock), yPos, zPos + lock * 4],
        rotation: [lerp(-14, 6, charge), lerp(32, -16, lock), 0],
      };
    }
    if (boneName === 'shield_right') {
      return {
        position: [lerp(8, 0, lock), yPos, zPos + lock * 4],
        rotation: [lerp(-14, 6, charge), lerp(-32, 16, lock), 0],
      };
    }
    return {
      position: [0, yPos, zPos + 2],
      rotation: [lerp(-12, 8, charge), 0, 0],
    };
  },
  evaluateUltPose(boneName, t, phase): BonePose {
    if (boneName.startsWith('rubble_')) {
      const idx = Number(boneName.split('_')[1] || 0);
      const a = (idx / 4) * Math.PI * 2 + Math.PI / 4;
      if (phase === 'idle') {
        return {
          position: [Math.cos(a) * 38, -8 + Math.sin(t * Math.PI * 2 + idx) * 2, Math.sin(a) * 38],
          rotation: [10, (a * 180) / Math.PI, 8],
          scale: [0.6, 0.5, 0.6],
        };
      }
      if (phase === 'ult_charge') {
        const rise = easeOutCubic(t);
        return {
          position: [Math.cos(a) * lerp(48, 34, rise), lerp(-14, 14, rise) + Math.sin(t * Math.PI * 6 + idx) * 2, Math.sin(a) * lerp(48, 34, rise)],
          rotation: [t * 45, (a * 180) / Math.PI, -t * 30],
          scale: [0.85, 0.85, 0.85],
        };
      }
      const spread = easeOutCubic(t);
      const fade = t > 0.8 ? lerp(1, 0, (t - 0.8) / 0.2) : 1;
      return {
        position: [Math.cos(a) * (34 + spread * 46), lerp(10, -14, easeInCubic(t)), Math.sin(a) * (34 + spread * 46) + spread * 90],
        rotation: [spread * 110, (a * 180) / Math.PI, spread * 80],
        scale: [fade * 0.85, fade * 0.85, fade * 0.85],
      };
    }

    if (phase === 'idle') {
      return {
        position: [18, 12 + Math.sin(t * Math.PI * 2) * 3, 24],
        rotation: [-10, -8, 0],
        scale: [0.68, 0.68, 0.68],
      };
    }
    if (phase === 'ult_charge') {
      // Positioned cleanly to the caster's right side so it never clips through the head!
      const wind = easeInOutCubic(t);
      const rumble = Math.sin(t * Math.PI * 16) * 1.4 * wind;
      return {
        position: [lerp(18, 28, wind) + rumble, lerp(-12, 26, wind), lerp(16, -8, wind)],
        rotation: [lerp(36, -24, wind), lerp(0, -14, wind), rumble],
        scale: [lerp(0.55, 1.0, wind), lerp(0.55, 1.0, wind), lerp(0.55, 1.0, wind)],
      };
    }
    const strike = easeOutCubic(Math.min(1, t * 2.2));
    const slide = easeInOutCubic(t);
    const fade = t > 0.82 ? lerp(1, 0.08, (t - 0.82) / 0.18) : 1;
    return {
      position: [lerp(28, 0, strike), lerp(26, 4, strike), lerp(-8, 22 + 9.0 * 16, slide)],
      rotation: [lerp(-24, 8, strike), 0, 0],
      scale: [1.02 * fade, 1.02 * fade, 1.1 * fade],
    };
  },
  evaluateSkillHitboxOffset(t, config) {
    const charge = easeInOutCubic(clamp01((t - 0.26) / 0.6));
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * charge,
      scale: 1,
      active: t >= 0.18 && t <= 0.88,
    };
  },
  evaluateUltHitboxOffset(t, config) {
    const slide = easeInOutCubic(t);
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * slide,
      scale: t > 0.82 ? lerp(1, 0.08, (t - 0.82) / 0.18) : 1,
      active: t >= 0.08 && t <= 0.88,
    };
  },
  evaluateCasterPose(phase, t) {
    if (phase === 'ult_charge') {
      const k = easeInOutCubic(t);
      return {
        leftArm: [-35 * k, 30 * k, -18 * k],
        rightArm: [-lerp(15, 125, k), -15 * k, 22 * k],
        torsoY: -0.14 * k,
        torsoLean: -10 * k,
      };
    }
    if (phase === 'ult_release') {
      const p = easeOutCubic(Math.min(1, t * 3.0));
      return {
        leftArm: [20 * p, 0, -14],
        rightArm: [-92, 0, 0],
        torsoY: -0.12,
        torsoLean: 22 * p,
      };
    }
    if (phase === 'skill') {
      const rise = easeOutCubic(clamp01(t / 0.28));
      const push = easeInOutCubic(clamp01((t - 0.26) / 0.3));
      return {
        leftArm: [-lerp(30, 92, push), 10, -10],
        rightArm: [-lerp(30, 92, push), -10, 10],
        torsoY: -0.14 * rise,
        torsoLean: lerp(-6, 18, push),
      };
    }
    return {
      leftArm: [-16, 0, -10],
      rightArm: [-28, 0, 10],
      torsoY: -0.04,
      torsoLean: 0,
    };
  },
};

/* ============================================================================
 * 4. 風の型：旋風の舞 (Airbending)
 *    Skill: 風双扇の刈舞 (Twin Boomerang Wind-Fans)
 *    Ult:   嵐帝の竜巻 (Tempest Cyclone)
 * ============================================================================ */
function makeFanBladesCubes(): BedrockCube[] {
  const cubes: BedrockCube[] = [];
  for (let i = 0; i < 4; i++) {
    const angleDeg = i * 90;
    cubes.push({
      origin: [-4, 17, 4],
      size: [8, 3.5, 18],
      pivot: [0, 19, 0],
      rotation: [0, angleDeg, 10],
      region: i % 2 === 0 ? 'primary' : 'secondary',
      emissive: i === 0 || i === 2,
    });
    cubes.push({
      origin: [2, 17.5, 14],
      size: [7, 2.5, 10],
      pivot: [0, 19, 0],
      rotation: [0, angleDeg + 20, 0],
      region: 'core',
      emissive: true,
    });
  }
  return cubes;
}

const airSkillBones: BedrockBone[] = [
  {
    name: 'fan_left',
    pivot: [0, 19, 0],
    cubes: makeFanBladesCubes(),
  },
  {
    name: 'fan_right',
    pivot: [0, 19, 0],
    cubes: makeFanBladesCubes(),
  },
  {
    name: 'fan_vortex',
    pivot: [0, 19, 0],
    cubes: makeRingCubes(22, 4, 4, 13, 8, 19, 'core', true),
  },
];

const airUltBones: BedrockBone[] = [];
for (let i = 0; i < 6; i++) {
  const radius = 12 + i * 5.2;
  airUltBones.push({
    name: `cyclone_tier_${i}`,
    pivot: [0, i * 16 + 8, 0],
    cubes: [
      ...makeRingCubes(radius, 5.5, 4.5, 7 + i * 2.2, 8, i * 16 + 8, i % 2 === 0 ? 'primary' : 'secondary', i === 5),
      {
        origin: [radius - 2, i * 16 + 6, -4],
        size: [7, 4, 14],
        region: 'core',
        emissive: true,
      },
    ],
  });
}

const airAbility: AbilityDefinition = {
  id: 'air',
  entitySkillId: 'elemental:air_ring',
  entityUltId: 'elemental:air_cyclone',
  itemSkillId: 'elemental:air_skill_scroll',
  itemUltId: 'elemental:air_ult_scroll',
  nameJa: '旋風の舞',
  styleJa: '風の型',
  avatarMotifJa: '気の民・八卦掌の円舞',
  descriptionJa:
    '左右へ大きく膨らんでから正面で衝突する二枚の風扇ブーメランで敵を大きく弾き飛ばし、ウルトでは6段構造の巨大な竜巻がうねりながら前進する。',
  accentHex: '#14B8A6',
  secondaryHex: '#99F6E4',
  coreHex: '#F0FDFA',
  darkHex: '#115E59',
  ambientTintHex: '#0A2221',
  roleTag: 'air',
  bonusHpHearts: 10,
  weapon: {
    itemId: 'elemental:air_weapon',
    iconName: 'elemental_air_weapon',
    nameJa: '旋風の羽棍',
    summaryJa: '軽い振り心地で相手を弾き飛ばし、ジャンプ戦法と相性の良い気の羽棍。',
    attackDamage: 5,
    onHitEffectId: 'jump_boost',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 1.15,
    swingDelaySec: 0.2,
    swingCooldownSec: 0.75,
  },
  telegraphCueJa: '6段の風の環が術者の足元から大きく広がり、回転速度を上げながら収束していく',
  skill: {
    id: 'air_ring',
    nameJa: '風双扇の刈舞',
    summaryJa: '左右にカーブする2枚の風扇刃を飛ばし、合流点で中央の気流バーストを起こして大きく吹き飛ばす。',
    damage: 6,
    cooldownSec: 3.5,
    castTimeSec: 0.22,
    activeDurationSec: 1.15,
    travelDistance: 8.0,
    knockbackHorizontal: 2.35,
    knockbackVertical: 0.65,
    hitbox: { width: 3.8, height: 1.9, depth: 2.4, offsetForward: 1.6, centerY: 1.25 },
    particleId: 'minecraft:white_smoke_particle',
    particleCount: 1,
    selfShakeIntensity: 0.18,
    selfShakeDurationSec: 0.22,
    selfSlowDurationSec: 0.45,
    selfSlowAmplifier: 0,
  },
  ult: {
    id: 'air_cyclone',
    nameJa: '嵐帝の竜巻',
    summaryJa: '1.5秒の環収束モーションの後、高さ6ブロックの竜巻がS字を描きながら前進する。',
    damage: 12,
    cooldownSec: 16,
    castTimeSec: 1.5,
    activeDurationSec: 2.3,
    travelDistance: 11.0,
    knockbackHorizontal: 1.4,
    knockbackVertical: 1.45,
    effectId: 'levitation',
    effectDurationSec: 2,
    effectAmplifier: 1,
    hitbox: { width: 3.8, height: 5.8, depth: 3.8, offsetForward: 2.0, centerY: 3.0 },
    particleId: 'minecraft:white_smoke_particle',
    particleCount: 2,
    selfShakeIntensity: 0.42,
    selfShakeDurationSec: 0.5,
    selfSlowDurationSec: 1.5,
    selfSlowAmplifier: 1,
    followCasterDuringCharge: true,
    chargeOffsetForward: 0,
  },
  skillBones: airSkillBones,
  ultBones: airUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        // Balanced Airbender bo staff
        { origin: [-1.2, -10, -1.2], size: [2.4, 52, 2.4], region: 'dark' },
        // End jade rings
        { origin: [-2.1, -8, -2.1], size: [4.2, 3, 4.2], region: 'core', emissive: true },
        { origin: [-2.1, 37, -2.1], size: [4.2, 3, 4.2], region: 'core', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 18, 0],
      cubes: [
        // Deployable glider wing fans left & right
        { origin: [-12, 8, -0.7], size: [11, 20, 1.4], region: 'primary', emissive: true },
        { origin: [1, 8, -0.7], size: [11, 20, 1.4], region: 'secondary', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose(boneName, t): BonePose {
    if (boneName === 'weapon_tip') {
      // Wings flare open smoothly during the spin!
      const open = Math.sin(clamp01((t - 0.16) / 0.68) * Math.PI);
      return { scale: [lerp(0.18, 1.25, open), 1, 1] };
    }
    // Smooth acrobatic 360° staff twirl forward
    const wind = easeOutCubic(clamp01(t / 0.2));
    const spin = easeInOutCubic(clamp01((t - 0.2) / 0.56));
    const rec = easeOutCubic(clamp01((t - 0.76) / 0.24));
    return {
      position: [0, Math.sin(t * Math.PI) * 5, lerp(0, 16, spin) - rec * 16],
      rotation: [lerp(20, 78, wind) + spin * 360 - rec * 58, lerp(0, 180, spin) - rec * 180, Math.sin(t * Math.PI * 2) * 28],
      scale: [1, 1, 1],
    };
  },
  // 風：軽やかに体を沈めて六尺棒を高速360°回転させる旋風棒舞！
  evaluateWeaponCasterPose(t) {
    const spin = easeInOutCubic(t);
    const hop = Math.sin(t * Math.PI);
    return {
      body: [hop * 8, Math.sin(spin * Math.PI * 2) * 32, 0],
      rightArm: [-92 * hop + Math.sin(spin * Math.PI * 4) * 30, Math.cos(spin * Math.PI * 4) * 28, -24 * hop],
      leftArm: [-40 * hop - Math.sin(spin * Math.PI * 2) * 28, 20 * hop, 28 * hop],
      torsoY: hop * 0.14,
    };
  },
  evaluateWeaponFirstPersonPose(t) {
    const spin = easeInOutCubic(clamp01((t - 0.12) / 0.7));
    const rec = easeOutCubic(clamp01((t - 0.82) / 0.18));
    return {
      position: [Math.sin(t * Math.PI * 2) * 6, Math.sin(t * Math.PI) * 4, -Math.sin(t * Math.PI) * 8],
      rotation: [Math.sin(spin * Math.PI) * 25, spin * 360 * (1 - rec), Math.sin(spin * Math.PI * 2) * 35],
    };
  },
  evaluateSkillPose(boneName, t, phase): BonePose {
    if (phase === 'idle') {
      if (boneName === 'fan_vortex') return { position: [0, 0, 26], rotation: [0, -t * 360, 0], scale: [0.65, 0.65, 0.65] };
      const sx = boneName === 'fan_left' ? -1 : 1;
      return {
        position: [sx * 24, Math.sin(t * Math.PI * 2 + sx) * 3, 24],
        rotation: [12, sx * t * 360, sx * 8],
        scale: [0.75, 0.75, 0.75],
      };
    }

    // Wide curving figure-8 boomerang paths that collide cleanly at the front!
    const p = easeInOutCubic(t);
    const arcOut = Math.sin(t * Math.PI); // peaks at 0.5 then converges!
    const zForward = lerp(16, 16 + 8.0 * 16, p);
    const fade = t > 0.84 ? lerp(1, 0.08, (t - 0.84) / 0.16) : 1;

    if (boneName === 'fan_vortex') {
      // Blooms brightly at the collision zone in the second half!
      if (t < 0.45) return { scale: [0.01, 0.01, 0.01] };
      const k = easeOutCubic(clamp01((t - 0.45) / 0.35));
      return {
        position: [0, lerp(0, 12, k), zForward],
        rotation: [0, t * 720, 0],
        scale: [lerp(0.3, 1.55, k) * fade, fade, lerp(0.3, 1.55, k) * fade],
      };
    }

    const sx = boneName === 'fan_left' ? -1 : 1;
    // Outward curve until t=0.55, then curves sharply back across center
    const xCurve = sx * (Math.sin(t * Math.PI * 1.15) * 44) * (1 - clamp01((t - 0.6) / 0.4) * 0.8);
    return {
      position: [xCurve, Math.sin(t * Math.PI * 2) * 5, zForward + arcOut * 14],
      rotation: [Math.sin(t * Math.PI) * 18, sx * t * 1080, sx * 14],
      scale: [0.95 * fade, 0.95 * fade, 0.95 * fade],
    };
  },
  evaluateUltPose(boneName, t, phase): BonePose {
    const idx = Number(boneName.split('_')[2] || 0);
    const dir = idx % 2 === 0 ? 1 : -1;

    if (phase === 'idle') {
      return {
        position: [Math.sin(t * Math.PI * 2 + idx * 0.5) * 3, -idx * 3, 0],
        rotation: [0, dir * t * 360 * (1.2 - idx * 0.08), 0],
        scale: [0.68, 0.82, 0.68],
      };
    }

    if (phase === 'ult_charge') {
      const k = easeInOutCubic(t);
      const spinSpeed = lerp(180, 620, k);
      return {
        position: [0, lerp(16 - idx * 14, -idx * 4, k), 0],
        rotation: [Math.sin(t * Math.PI * 2 + idx) * 6, dir * t * spinSpeed, 0],
        scale: [lerp(1.55, 0.72, k), lerp(0.55, 0.9, k), lerp(1.55, 0.72, k)],
      };
    }

    const p = easeInOutCubic(t);
    const swayX = Math.sin(t * Math.PI * 3 + idx * 0.55) * (6 + idx * 2.2);
    const swayZ = Math.cos(t * Math.PI * 2 + idx * 0.4) * 3;
    const fade = t > 0.85 ? lerp(1, 0.1, (t - 0.85) / 0.15) : lerp(0.65, 1.05, Math.min(1, t * 3.5));

    return {
      position: [swayX, 0, lerp(14, 14 + 11.0 * 16, p) + swayZ],
      rotation: [Math.cos(t * Math.PI * 3 + idx) * 5, dir * t * 900 * (1 + (5 - idx) * 0.14), Math.sin(t * Math.PI * 3 + idx) * 5],
      scale: [fade, fade, fade],
    };
  },
  evaluateSkillHitboxOffset(t, config) {
    const p = easeInOutCubic(t);
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * p,
      scale: t > 0.84 ? lerp(1, 0.1, (t - 0.84) / 0.16) : 1,
      active: t >= 0.12 && t <= 0.9,
    };
  },
  evaluateUltHitboxOffset(t, config) {
    const p = easeInOutCubic(t);
    const swayBlocks = Math.sin(t * Math.PI * 3 + 1.2) * 0.65;
    return {
      x: swayBlocks,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * p,
      scale: t > 0.85 ? lerp(1, 0.1, (t - 0.85) / 0.15) : 1,
      active: t >= 0.05 && t <= 0.9,
    };
  },
  evaluateCasterPose(phase, t) {
    if (phase === 'ult_charge') {
      const s = t * Math.PI * 4;
      return {
        leftArm: [-45 + Math.sin(s) * 40, -35, -35],
        rightArm: [-45 - Math.sin(s) * 40, 35, 35],
        torsoY: easeOutCubic(t) * 0.42,
        torsoLean: 0,
      };
    }
    if (phase === 'ult_release') {
      return {
        leftArm: [-95, -24, -18],
        rightArm: [-95, 24, 18],
        torsoY: lerp(0.42, 0, easeInCubic(t)),
        torsoLean: 12 * Math.sin(t * Math.PI),
      };
    }
    if (phase === 'skill') {
      const s = Math.sin(t * Math.PI);
      return {
        leftArm: [-80 * s, -48 * s, -16 * s],
        rightArm: [-80 * s, 48 * s, 16 * s],
        torsoY: 0.18 * s,
        torsoLean: 10 * s,
      };
    }
    return {
      leftArm: [-20, 0, -14],
      rightArm: [-20, 0, 14],
      torsoY: 0.08 + Math.sin(t * Math.PI * 2) * 0.05,
      torsoLean: 0,
    };
  },
};

/* ============================================================================
 * 5. 雷の型：紫電の槍 (Lightningbending)
 *    Skill: 雷鎖の三角陣 (Tri-Node Tesla Prism Cage)
 *    Ult:   雷帝の戟 (Sovereign Thunder Lance)
 * ============================================================================ */
const lightningSkillBones: BedrockBone[] = [
  // 3 floating Tesla pylons arranged in an equilateral triangle
  ...([0, 1, 2] as const).map((i): BedrockBone => ({
    name: `pylon_${i}`,
    pivot: [0, 20, 0],
    cubes: [
      { origin: [-4, 4, -4], size: [8, 32, 8], region: 'dark' },
      { origin: [-5.5, 16, -5.5], size: [11, 8, 11], region: 'primary', emissive: true },
      { origin: [-3, 35, -3], size: [6, 9, 6], region: 'core', emissive: true },
    ],
  })),
  // 3 horizontal lightning bolt bridges connecting the triangle nodes
  ...([0, 1, 2] as const).map((i): BedrockBone => ({
    name: `arc_bridge_${i}`,
    pivot: [0, 20, 0],
    cubes: [
      { origin: [-19, 18, -2], size: [38, 4, 4], region: 'core', emissive: true },
      { origin: [-14, 16.5, -2.5], size: [28, 7, 5], region: 'secondary', emissive: true },
    ],
  })),
];

const lightningAbility: AbilityDefinition = {
  id: 'lightning',
  entitySkillId: 'elemental:lightning_orb',
  entityUltId: 'elemental:lightning_lance',
  itemSkillId: 'elemental:lightning_skill_scroll',
  itemUltId: 'elemental:lightning_ult_scroll',
  nameJa: '紫電の槍',
  styleJa: '雷の型',
  avatarMotifJa: '火の秘奥義・陰陽の雷分離',
  descriptionJa:
    '3基の雷柱が前方で正三角形に展開し、相互に電撃の鎖を繋いで敵を閉じ込める雷鎖の三角陣。ウルトでは2.1秒の陰陽分離モーションから長大な雷槍が貫く。',
  accentHex: '#6366F1',
  secondaryHex: '#60A5FA',
  coreHex: '#FEF08A',
  darkHex: '#1E1B4B',
  ambientTintHex: '#111428',
  roleTag: 'lightning',
  bonusHpHearts: 10,
  weapon: {
    itemId: 'elemental:lightning_weapon',
    iconName: 'elemental_lightning_weapon',
    nameJa: '紫電の短戟',
    summaryJa: '雷を纏う二股の短戟。近接で命中させるとわずかに硬直を与える。',
    attackDamage: 7,
    onHitEffectId: 'weakness',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 0.35,
    swingDelaySec: 0.3,
    swingCooldownSec: 0.9,
  },
  telegraphCueJa: '二本の稲妻弧が術者の左右で8の字を描き、胸前で長大な雷槍へ組み上がる',
  skill: {
    id: 'lightning_orb',
    nameJa: '雷鎖の三角陣',
    summaryJa: '3基の浮遊テスラ雷柱を敵の周囲へ滑り込ませ、三角形の電撃檻で一瞬縛り上げる。',
    damage: 8,
    cooldownSec: 5.0,
    castTimeSec: 0.35,
    activeDurationSec: 1.25,
    travelDistance: 6.5,
    knockbackHorizontal: 0.75,
    knockbackVertical: 0.3,
    effectId: 'slowness',
    effectDurationSec: 2,
    effectAmplifier: 3,
    hitbox: { width: 3.4, height: 2.6, depth: 3.4, offsetForward: 1.6, centerY: 1.4 },
    particleId: 'minecraft:endrod',
    particleCount: 1,
    selfShakeIntensity: 0.28,
    selfShakeDurationSec: 0.28,
    selfSlowDurationSec: 0.75,
    selfSlowAmplifier: 1,
  },
  ult: {
    id: 'lightning_lance',
    nameJa: '雷帝の戟',
    summaryJa: '2.1秒の明確な照準モーションの後、全長8.5ブロックの巨大雷槍が直線を貫通する。',
    damage: 20,
    cooldownSec: 22,
    castTimeSec: 2.1,
    activeDurationSec: 1.25,
    travelDistance: 7.5,
    knockbackHorizontal: 2.4,
    knockbackVertical: 0.5,
    effectId: 'slowness',
    effectDurationSec: 2,
    effectAmplifier: 3,
    hitbox: { width: 2.2, height: 2.2, depth: 8.5, offsetForward: 4.8, centerY: 1.55 },
    particleId: 'minecraft:endrod',
    particleCount: 2,
    selfShakeIntensity: 0.65,
    selfShakeDurationSec: 0.6,
    selfSlowDurationSec: 2.1,
    selfSlowAmplifier: 3,
    followCasterDuringCharge: false,
    chargeOffsetForward: 2.6,
  },
  skillBones: lightningSkillBones,
  ultBones: [
    {
      name: 'lance_head',
      pivot: [0, 24, 52],
      cubes: [
        { origin: [-5, 19, 34], size: [10, 10, 22], region: 'secondary', emissive: true },
        { origin: [-3.5, 20.5, 56], size: [7, 7, 16], region: 'core', emissive: true },
        { origin: [-2, 22, 72], size: [4, 4, 12], region: 'core', emissive: true },
        { origin: [-18, 22, 30], size: [36, 4, 8], region: 'primary', emissive: true },
        { origin: [-22, 20, 22], size: [8, 8, 14], pivot: [-18, 24, 30], rotation: [0, 22, 0], region: 'core', emissive: true },
        { origin: [14, 20, 22], size: [8, 8, 14], pivot: [18, 24, 30], rotation: [0, -22, 0], region: 'core', emissive: true },
      ],
    },
    {
      name: 'lance_shaft',
      pivot: [0, 24, -10],
      cubes: [
        { origin: [-3.5, 20.5, -52], size: [7, 7, 86], region: 'core', emissive: true },
        { origin: [-5, 19, -24], size: [10, 10, 16], rotation: [0, 0, 25], region: 'primary', emissive: true },
        { origin: [-5, 19, 6], size: [10, 10, 16], rotation: [0, 0, -25], region: 'secondary', emissive: true },
        { origin: [-11, 22, -56], size: [22, 4, 10], region: 'dark' },
      ],
    },
    {
      name: 'shock_ring_0',
      pivot: [0, 24, 0],
      cubes: makeRingCubes(16, 3, 3, 11, 6, 24, 'secondary', true),
    },
    {
      name: 'shock_ring_1',
      pivot: [0, 24, 0],
      cubes: makeRingCubes(21, 2.5, 2.5, 13, 6, 24, 'primary', true),
    },
  ],
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        // Insulated indigo grip
        { origin: [-1.4, 2, -1.4], size: [2.8, 18, 2.8], region: 'dark' },
        // Conductive crossguard
        { origin: [-6, 19.5, -1.8], size: [12, 3, 3.6], region: 'primary', emissive: true },
        // Center electric spike
        { origin: [-1.2, 22, -1.2], size: [2.4, 22, 2.4], region: 'core', emissive: true },
        // Twin sai prongs
        { origin: [-6.5, 22, -1.2], size: [2.4, 16, 2.4], pivot: [-5.3, 22, 0], rotation: [0, 0, -10], region: 'secondary', emissive: true },
        { origin: [4.1, 22, -1.2], size: [2.4, 16, 2.4], pivot: [5.3, 22, 0], rotation: [0, 0, 10], region: 'secondary', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 30, 0],
      cubes: makeRingCubes(6.5, 1.8, 1.8, 5.5, 6, 30, 'core', true),
    },
  ],
  evaluateWeaponPose(boneName, t): BonePose {
    if (boneName === 'weapon_tip') {
      const spin = t * 1080;
      const pulse = lerp(0.85, 1.45, Math.sin(clamp01((t - 0.28) / 0.36) * Math.PI));
      return { rotation: [0, spin, 0], scale: [pulse, 1, pulse] };
    }
    // Tight draw-back coil (0..0.34), laser-crisp forward thrust (0.34..0.60), clean retract
    const draw = easeOutCubic(clamp01(t / 0.34));
    const thrust = easeInOutCubic(clamp01((t - 0.32) / 0.26));
    const rec = easeOutCubic(clamp01((t - 0.64) / 0.36));
    return {
      position: [0, lerp(0, -1, draw) + thrust * 2 - rec * 1, lerp(0, -14, draw) + thrust * 40 - rec * 26],
      rotation: [lerp(18, 90, draw) - rec * 72, 0, thrust * 90 - rec * 90],
      scale: [1, 1, 1],
    };
  },
  // 雷：肩へ引き絞ってから真っ直ぐ一直線に射抜く紫電の閃突き！
  evaluateWeaponCasterPose(t) {
    const draw = easeOutCubic(clamp01(t / 0.34));
    const thrust = easeInOutCubic(clamp01((t - 0.32) / 0.18));
    const rec = easeOutCubic(clamp01((t - 0.58) / 0.42));
    return {
      body: [lerp(0, -4, draw) + thrust * 22 - rec * 18, lerp(0, -24, draw) + thrust * 38 - rec * 14, 0],
      rightArm: [lerp(0, -78, draw) - thrust * 18 + rec * 96, lerp(0, -18, draw) + thrust * 22 - rec * 4, 0],
      leftArm: [lerp(0, -68, draw) + thrust * 92 - rec * 24, lerp(0, 26, draw) - thrust * 26, 0],
      torsoY: -thrust * 0.06 + rec * 0.06,
    };
  },
  evaluateWeaponFirstPersonPose(t) {
    const draw = easeOutCubic(clamp01(t / 0.34));
    const thrust = easeInOutCubic(clamp01((t - 0.32) / 0.16));
    const rec = easeOutCubic(clamp01((t - 0.56) / 0.44));
    return {
      position: [lerp(0, 2, draw) - thrust * 6 + rec * 4, lerp(0, -1, draw) + thrust * 3 - rec * 2, lerp(0, 8, draw) - thrust * 28 + rec * 20],
      rotation: [lerp(0, -14, draw) + thrust * 38 - rec * 24, lerp(0, -8, draw) + thrust * 8, Math.sin(t * Math.PI * 10) * (thrust > 0.2 ? 3 : 0)],
    };
  },
  evaluateSkillPose(boneName, t, phase): BonePose {
    const centerZIdle = 48;
    const radiusIdle = 24;

    if (phase === 'idle') {
      const spin = t * Math.PI * 2;
      if (boneName.startsWith('pylon_')) {
        const i = Number(boneName.split('_')[1] || 0);
        const a = spin + (i * Math.PI * 2) / 3;
        return {
          position: [Math.cos(a) * radiusIdle, Math.sin(spin * 2 + i) * 2.5, centerZIdle + Math.sin(a) * radiusIdle],
          rotation: [0, -(a * 180) / Math.PI, 0],
          scale: [0.8, 0.8, 0.8],
        };
      }
      const j = Number(boneName.split('_')[2] || 0);
      const a0 = spin + (j * Math.PI * 2) / 3;
      const a1 = spin + (((j + 1) % 3) * Math.PI * 2) / 3;
      const mx = ((Math.cos(a0) + Math.cos(a1)) / 2) * radiusIdle;
      const mz = centerZIdle + ((Math.sin(a0) + Math.sin(a1)) / 2) * radiusIdle;
      const yaw = (Math.atan2(Math.cos(a1) - Math.cos(a0), Math.sin(a1) - Math.sin(a0)) * 180) / Math.PI + 90;
      return {
        position: [mx, 0, mz],
        rotation: [0, yaw, 0],
        scale: [0.9, 0.55, 0.9],
      };
    }

    // 3-beat choreography:
    // 0.00..0.42 -> 3 Tesla pylons dart out and form an equilateral triangle ahead
    // 0.42..0.78 -> Electric prism bridges snap on & spin together tightly around the target
    // 0.78..1.00 -> Slam downward into a final pulse
    const moveK = easeOutCubic(clamp01(t / 0.42));
    const linkOn = t >= 0.36 ? easeOutCubic(clamp01((t - 0.36) / 0.14)) : 0;
    const collapse = easeInCubic(clamp01((t - 0.76) / 0.24));
    const centerZ = lerp(16, 16 + 6.5 * 16, moveK);
    const radius = lerp(12, 26, moveK) * (1 - collapse * 0.55);
    const spin = moveK * Math.PI * 0.6 + clamp01((t - 0.4) / 0.6) * Math.PI * 2.2;
    const fade = t > 0.84 ? lerp(1, 0.04, (t - 0.84) / 0.16) : 1;

    if (boneName.startsWith('pylon_')) {
      const i = Number(boneName.split('_')[1] || 0);
      const a = spin + (i * Math.PI * 2) / 3;
      return {
        position: [
          Math.cos(a) * radius,
          lerp(18, 0, moveK) - collapse * 16,
          centerZ + Math.sin(a) * radius,
        ],
        rotation: [0, -(a * 180) / Math.PI, 0],
        scale: [0.95 * fade, 0.95 * fade, 0.95 * fade],
      };
    }

    const j = Number(boneName.split('_')[2] || 0);
    const a0 = spin + (j * Math.PI * 2) / 3;
    const a1 = spin + (((j + 1) % 3) * Math.PI * 2) / 3;
    const mx = ((Math.cos(a0) + Math.cos(a1)) / 2) * radius;
    const mz = centerZ + ((Math.sin(a0) + Math.sin(a1)) / 2) * radius;
    const yaw = (Math.atan2(Math.sin(a1) - Math.sin(a0), Math.cos(a1) - Math.cos(a0)) * 180) / Math.PI;
    const flickerY = Math.sin(t * Math.PI * 18 + j * 2) * 3.5;

    return {
      position: [mx, flickerY, mz],
      rotation: [0, -yaw, 0],
      scale: [linkOn * fade * (1 - collapse * 0.5), linkOn * fade, linkOn * fade],
    };
  },
  evaluateUltPose(boneName, t, phase): BonePose {
    if (phase === 'idle') {
      if (boneName.startsWith('shock_ring')) {
        const dir = boneName.endsWith('0') ? 1 : -1;
        return {
          position: [0, 0, boneName.endsWith('0') ? 40 : 12],
          rotation: [90, dir * t * 360, 0],
          scale: [0.8, 0.8, 0.8],
        };
      }
      return {
        position: [0, Math.sin(t * Math.PI * 2) * 2, 48],
        scale: [0.75, 0.75, 0.75],
      };
    }

    if (phase === 'ult_charge') {
      const k = easeInOutCubic(t);
      if (boneName === 'shock_ring_0') {
        const orbit = t * Math.PI * 3;
        return {
          position: [lerp(Math.cos(orbit) * 32, 0, k), Math.sin(orbit * 2) * lerp(14, 0, k), lerp(8, 28, k)],
          rotation: [90, t * 640, 0],
          scale: [lerp(1.4, 0.95, k), lerp(1.4, 0.95, k), lerp(1.4, 0.95, k)],
        };
      }
      if (boneName === 'shock_ring_1') {
        const orbit = t * Math.PI * 3 + Math.PI;
        return {
          position: [lerp(Math.cos(orbit) * 32, 0, k), Math.sin(orbit * 2) * lerp(14, 0, k), lerp(8, 60, k)],
          rotation: [90, -t * 720, 0],
          scale: [lerp(1.4, 1.1, k), lerp(1.4, 1.1, k), lerp(1.4, 1.1, k)],
        };
      }
      const lock = easeOutCubic(t);
      if (boneName === 'lance_head') {
        return {
          position: [0, 0, lerp(92, 48, lock)],
          scale: [lerp(0.4, 1.0, lock), lerp(0.4, 1.0, lock), lerp(0.4, 1.0, lock)],
        };
      }
      return {
        position: [0, 0, lerp(6, 48, lock)],
        scale: [lerp(0.4, 1.0, lock), lerp(0.4, 1.0, lock), lerp(0.3, 1.0, lock)],
      };
    }

    const p = easeOutCubic(t);
    const zBase = lerp(48, 48 + 7.5 * 16, p);
    const fade = t > 0.82 ? lerp(1, 0.06, (t - 0.82) / 0.18) : 1;
    if (boneName === 'shock_ring_0') {
      return {
        position: [0, 0, zBase + lerp(20, -44, t)],
        rotation: [90, t * 1080, 0],
        scale: [1.15 * fade, 1.15 * fade, 1.15 * fade],
      };
    }
    if (boneName === 'shock_ring_1') {
      return {
        position: [0, 0, zBase + lerp(4, -56, t)],
        rotation: [90, -t * 1080, 0],
        scale: [1.3 * fade, 1.3 * fade, 1.3 * fade],
      };
    }
    return {
      position: [0, 0, zBase],
      scale: [fade, fade, fade],
    };
  },
  evaluateSkillHitboxOffset(t, config) {
    const moveK = easeOutCubic(clamp01(t / 0.42));
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * moveK,
      scale: t > 0.84 ? lerp(1, 0.1, (t - 0.84) / 0.16) : 1,
      active: t >= 0.36 && t <= 0.88,
    };
  },
  evaluateUltHitboxOffset(t, config) {
    const p = easeOutCubic(t);
    return {
      x: 0,
      y: config.hitbox.centerY,
      z: config.hitbox.offsetForward + config.travelDistance * p,
      scale: t > 0.82 ? lerp(1, 0.06, (t - 0.82) / 0.18) : 1,
      active: t >= 0.04 && t <= 0.88,
    };
  },
  evaluateCasterPose(phase, t) {
    if (phase === 'ult_charge') {
      const s = t * Math.PI * 2;
      return {
        leftArm: [-78 + Math.cos(s) * 45, -36 - Math.sin(s) * 24, -18],
        rightArm: [-78 - Math.cos(s) * 45, 36 + Math.sin(s) * 24, 18],
        torsoY: 0.05,
        torsoLean: -8 * easeInOutCubic(t),
      };
    }
    if (phase === 'ult_release') {
      return {
        leftArm: [-35, -32, -16],
        rightArm: [-92, 0, 0],
        torsoY: 0,
        torsoLean: 16 * easeOutCubic(Math.min(1, t * 3)),
      };
    }
    if (phase === 'skill') {
      const lock = easeOutCubic(clamp01((t - 0.36) / 0.2));
      return {
        leftArm: [-lerp(30, 96, lock), lerp(-25, 16, lock), -10],
        rightArm: [-lerp(30, 96, lock), lerp(25, -16, lock), 10],
        torsoY: 0.04 * lock,
        torsoLean: 10 * lock,
      };
    }
    return {
      leftArm: [-18, 0, -10],
      rightArm: [-24, 0, 10],
      torsoY: 0,
      torsoLean: 0,
    };
  },
};

export const ABILITIES: AbilityDefinition[] = [
  fireAbility,
  waterAbility,
  earthAbility,
  airAbility,
  lightningAbility,
  ...EXTRA_ABILITIES,
];

export const ABILITY_BY_ID: Record<ElementId, AbilityDefinition> = {
  fire: fireAbility,
  water: waterAbility,
  earth: earthAbility,
  air: airAbility,
  lightning: lightningAbility,
  magma: EXTRA_ABILITIES[0],
  metal: EXTRA_ABILITIES[1],
  blood: EXTRA_ABILITIES[2],
  sand: EXTRA_ABILITIES[3],
  plant: EXTRA_ABILITIES[4],
};

export function createDefaultParamsMap(): AbilityParamsMap {
  const result = {} as AbilityParamsMap;
  for (const ab of ABILITIES) {
    result[ab.id] = {
      bonusHpHearts: ab.bonusHpHearts,
      weaponDamage: ab.weapon.attackDamage,
      weaponSwingDelaySec: ab.weapon.swingDelaySec,
      weaponSwingCooldownSec: ab.weapon.swingCooldownSec,
      ultFollowCaster: ab.ult.followCasterDuringCharge ?? true,
      ultChargeOffsetForward: ab.ult.chargeOffsetForward ?? 0,
      skill: {
        damage: ab.skill.damage,
        cooldownSec: ab.skill.cooldownSec,
        castTimeSec: ab.skill.castTimeSec,
        activeDurationSec: ab.skill.activeDurationSec,
        travelDistance: ab.skill.travelDistance,
        knockbackHorizontal: ab.skill.knockbackHorizontal,
        knockbackVertical: ab.skill.knockbackVertical,
        hitboxWidth: ab.skill.hitbox.width,
        hitboxHeight: ab.skill.hitbox.height,
        hitboxDepth: ab.skill.hitbox.depth,
        selfShakeIntensity: ab.skill.selfShakeIntensity,
        selfShakeDurationSec: ab.skill.selfShakeDurationSec,
        selfSlowDurationSec: ab.skill.selfSlowDurationSec,
        selfSlowAmplifier: ab.skill.selfSlowAmplifier,
      },
      ult: {
        damage: ab.ult.damage,
        cooldownSec: ab.ult.cooldownSec,
        castTimeSec: ab.ult.castTimeSec,
        activeDurationSec: ab.ult.activeDurationSec,
        travelDistance: ab.ult.travelDistance,
        knockbackHorizontal: ab.ult.knockbackHorizontal,
        knockbackVertical: ab.ult.knockbackVertical,
        hitboxWidth: ab.ult.hitbox.width,
        hitboxHeight: ab.ult.hitbox.height,
        hitboxDepth: ab.ult.hitbox.depth,
        selfShakeIntensity: ab.ult.selfShakeIntensity,
        selfShakeDurationSec: ab.ult.selfShakeDurationSec,
        selfSlowDurationSec: ab.ult.selfSlowDurationSec,
        selfSlowAmplifier: ab.ult.selfSlowAmplifier,
      },
    };
  }
  return result;
}
