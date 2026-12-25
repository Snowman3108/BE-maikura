import type {
  AbilityDefinition,
  BedrockBone,
  BedrockCube,
  BonePose,
} from '../types/addon';

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeInCubic = (t: number): number => Math.pow(clamp01(t), 3);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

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
      origin: [cx - segLenPx / 2, yOffsetPx - heightPx / 2, cz - thicknessPx / 2],
      size: [segLenPx, heightPx, thicknessPx],
      pivot: [cx, yOffsetPx, cz],
      rotation: [0, angleDeg, 0],
      region,
      emissive,
    });
  }
  return cubes;
}

/* ============================================================================
 * 6. 溶岩の型：焦土の業 (Lavabending)
 *    Skill: 噴火裂地波 (Erupting Magma Fissure Spikes)
 *    Ult:   火山円環の滅 (Caldera Ring Eruption — detached 2.5m ahead)
 * ============================================================================ */
const magmaSkillBones: BedrockBone[] = [];
for (let i = 0; i < 4; i++) {
  const h = 16 + i * 7;
  const w = 10 + i * 2.5;
  magmaSkillBones.push({
    name: `fissure_${i}`,
    pivot: [0, 0, 14 + i * 16],
    cubes: [
      { origin: [-w / 2, 0, 10 + i * 16], size: [w, h, 8], region: 'dark' },
      {
        origin: [-w * 0.34, 2, 11 + i * 16],
        size: [w * 0.68, h + 4, 6],
        region: i === 3 ? 'core' : 'primary',
        emissive: true,
      },
      {
        origin: [-w * 0.58, h * 0.45, 11.5 + i * 16],
        size: [w * 1.16, 4.5, 5],
        region: 'secondary',
        emissive: true,
      },
    ],
  });
}

const magmaUltBones: BedrockBone[] = [
  {
    name: 'caldera_ring',
    pivot: [0, 6, 0],
    cubes: [
      ...makeRingCubes(30, 10, 7, 15, 10, 6, 'dark', false),
      ...makeRingCubes(23, 5, 4, 12, 10, 11, 'primary', true),
    ],
  },
  {
    name: 'lava_pillar',
    pivot: [0, 0, 0],
    cubes: [
      { origin: [-11, 0, -11], size: [22, 62, 22], region: 'primary', emissive: true },
      { origin: [-7, 0, -7], size: [14, 70, 14], region: 'core', emissive: true },
      { origin: [-16, 52, -16], size: [32, 8, 32], region: 'secondary', emissive: true },
    ],
  },
  {
    name: 'magma_wave',
    pivot: [0, 4, 0],
    cubes: makeRingCubes(34, 7, 5, 16, 12, 5, 'core', true),
  },
];

const magmaAbility: AbilityDefinition = {
  id: 'magma',
  entitySkillId: 'elemental:magma_fissure',
  entityUltId: 'elemental:magma_caldera',
  itemSkillId: 'elemental:magma_skill_scroll',
  itemUltId: 'elemental:magma_ult_scroll',
  nameJa: '焦土の業',
  styleJa: '溶岩の型',
  avatarMotifJa: '溶岩の技・噴火の構え',
  descriptionJa:
    '地中から灼熱の溶岩刃が連鎖噴火する重火力型。ウルトでは前方に黒曜石の火口円環を出現させ、巨大な溶岩柱を噴き上げて周囲を吹き飛ばす。',
  accentHex: '#DC2626',
  secondaryHex: '#FB923C',
  coreHex: '#FEF08A',
  darkHex: '#2B1012',
  ambientTintHex: '#260C0E',
  roleTag: 'magma',
  bonusHpHearts: 13,
  weapon: {
    itemId: 'elemental:magma_weapon',
    iconName: 'elemental_magma_weapon',
    nameJa: '溶岩の巨斧',
    summaryJa: '高威力かつ強いノックバックで相手を吹き飛ばす黒曜溶岩の巨斧。',
    attackDamage: 9,
    onHitEffectId: 'slowness',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 0.75,
    swingDelaySec: 0.34,
    swingCooldownSec: 1.05,
  },
  telegraphCueJa: '前方の地面に黒曜石の火口円環が浮かび、中心から溶岩の脈動が高まる',
  skill: {
    id: 'magma_fissure',
    nameJa: '噴火裂地波',
    summaryJa: '直線上の地面から4連続で灼熱の溶岩刃が突き出し、敵を連続で打ち上げる。',
    damage: 9,
    cooldownSec: 5.5,
    castTimeSec: 0.34,
    activeDurationSec: 1.15,
    travelDistance: 6.8,
    knockbackHorizontal: 1.1,
    knockbackVertical: 0.65,
    effectId: 'slowness',
    effectDurationSec: 2,
    effectAmplifier: 0,
    hitbox: { width: 2.6, height: 2.5, depth: 2.8, offsetForward: 1.8, centerY: 1.25 },
    particleId: 'minecraft:lava_particle',
    particleCount: 2,
    selfShakeIntensity: 0.32,
    selfShakeDurationSec: 0.35,
    selfSlowDurationSec: 0.8,
    selfSlowAmplifier: 1,
  },
  ult: {
    id: 'magma_caldera',
    nameJa: '火山円環の滅',
    summaryJa: '1.9秒の火口出現モーションの後、巨大な溶岩柱と衝撃輪が噴火する。',
    damage: 18,
    cooldownSec: 20,
    castTimeSec: 1.9,
    activeDurationSec: 1.8,
    travelDistance: 3.5,
    knockbackHorizontal: 2.2,
    knockbackVertical: 0.95,
    effectId: 'slowness',
    effectDurationSec: 3,
    effectAmplifier: 1,
    hitbox: { width: 4.8, height: 4.2, depth: 4.8, offsetForward: 2.5, centerY: 2.0 },
    particleId: 'minecraft:lava_particle',
    particleCount: 3,
    selfShakeIntensity: 0.68,
    selfShakeDurationSec: 0.65,
    selfSlowDurationSec: 1.9,
    selfSlowAmplifier: 2,
    followCasterDuringCharge: false,
    chargeOffsetForward: 2.5,
  },
  skillBones: magmaSkillBones,
  ultBones: magmaUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        { origin: [-1.7, 3, -1.7], size: [3.4, 24, 3.4], region: 'dark' },
        { origin: [-2.4, 2, -2.4], size: [4.8, 3, 4.8], region: 'primary', emissive: true },
        { origin: [-2.6, 26, -2.6], size: [5.2, 4, 5.2], region: 'secondary', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 28, 0],
      cubes: [
        { origin: [-3, 27, -2.5], size: [6, 12, 5], region: 'dark' },
        { origin: [-2.5, 25, 2], size: [5, 16, 11], region: 'primary', emissive: true },
        { origin: [-1.2, 26.5, 9], size: [2.4, 13, 6], region: 'core', emissive: true },
        { origin: [-2, 29, -8], size: [4, 7, 6], region: 'secondary', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose: (name, t): BonePose => {
    const s = easeInOutCubic(t);
    if (name === 'weapon_root') {
      if (t < 0.35) {
        const w = easeOutCubic(t / 0.35);
        return { position: [0, w * 4, -w * 3], rotation: [-w * 58, 0, w * 12], scale: [1, 1, 1] };
      }
      if (t < 0.7) {
        const k = easeOutCubic((t - 0.35) / 0.35);
        return {
          position: [0, lerp(4, -3, k), lerp(-3, 7, k)],
          rotation: [lerp(-58, 86, k), 0, lerp(12, -8, k)],
          scale: [1, 1, 1],
        };
      }
      const r = easeOutCubic((t - 0.7) / 0.3);
      return {
        position: [0, lerp(-3, 0, r), lerp(7, 0, r)],
        rotation: [lerp(86, 0, r), 0, lerp(-8, 0, r)],
        scale: [1, 1, 1],
      };
    }
    return { position: [0, 0, 0], rotation: [Math.sin(s * Math.PI) * 14, 0, 0], scale: [1, 1, 1] };
  },
  evaluateWeaponCasterPose: (t) => {
    if (t < 0.35) {
      const w = easeOutCubic(t / 0.35);
      return {
        body: [-w * 20, -w * 14, 0],
        rightArm: [-w * 138, 0, w * 18],
        leftArm: [-w * 112, 0, -w * 22],
        torsoY: w * 2,
      };
    }
    if (t < 0.7) {
      const k = easeOutCubic((t - 0.35) / 0.35);
      return {
        body: [lerp(-20, 30, k), lerp(-14, 18, k), 0],
        rightArm: [lerp(-138, 42, k), 0, lerp(18, -14, k)],
        leftArm: [lerp(-112, 26, k), 0, lerp(-22, 16, k)],
        torsoY: lerp(2, -3.5, k),
      };
    }
    const r = easeOutCubic((t - 0.7) / 0.3);
    return {
      body: [lerp(30, 0, r), lerp(18, 0, r), 0],
      rightArm: [lerp(42, 0, r), 0, lerp(-14, 0, r)],
      leftArm: [lerp(26, 0, r), 0, lerp(16, 0, r)],
      torsoY: lerp(-3.5, 0, r),
    };
  },
  evaluateWeaponFirstPersonPose: (t) => {
    if (t < 0.35) {
      const w = easeOutCubic(t / 0.35);
      return { position: [w * 4, w * 10, -w * 4], rotation: [-w * 42, -w * 14, w * 18] };
    }
    if (t < 0.7) {
      const k = easeOutCubic((t - 0.35) / 0.35);
      return {
        position: [lerp(4, -5, k), lerp(10, -10, k), lerp(-4, 10, k)],
        rotation: [lerp(-42, 68, k), lerp(-14, 16, k), lerp(18, -24, k)],
      };
    }
    const r = easeOutCubic((t - 0.7) / 0.3);
    return {
      position: [lerp(-5, 0, r), lerp(-10, 0, r), lerp(10, 0, r)],
      rotation: [lerp(68, 0, r), lerp(16, 0, r), lerp(-24, 0, r)],
    };
  },
  evaluateSkillPose: (boneName, t, phase): BonePose => {
    if (phase === 'idle') {
      const h = Math.sin(t * Math.PI * 2) * 1.6;
      return { position: [0, h, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
    }
    const idx = Number(boneName.split('_')[1] ?? '0');
    const start = idx * 0.12;
    const local = clamp01((t - start) / 0.55);
    const rise = easeOutCubic(local);
    const fade = t > 0.78 ? 1 - easeInCubic((t - 0.78) / 0.22) : 1;
    const sy = Math.max(0.01, rise * fade);
    return {
      position: [0, lerp(-16, 0, rise), idx * 14 * easeOutCubic(t)],
      rotation: [lerp(18, -8, rise), 0, 0],
      scale: [Math.max(0.01, fade), sy, Math.max(0.01, fade)],
    };
  },
  evaluateUltPose: (boneName, t, phase): BonePose => {
    if (phase === 'idle') {
      const bob = Math.sin(t * Math.PI * 2) * 2.5;
      if (boneName === 'caldera_ring') {
        return { position: [0, bob * 0.5, 0], rotation: [0, t * 90, 0], scale: [0.85, 0.85, 0.85] };
      }
      return { position: [0, bob, 0], rotation: [0, 0, 0], scale: [0.4, 0.25, 0.4] };
    }
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      const pulse = 1 + Math.sin(t * Math.PI * 8) * 0.08 * t;
      if (boneName === 'caldera_ring') {
        return {
          position: [0, lerp(-10, 0, p), 0],
          rotation: [0, t * 240, 0],
          scale: [lerp(0.25, 1.05, p) * pulse, lerp(0.2, 1.0, p), lerp(0.25, 1.05, p) * pulse],
        };
      }
      if (boneName === 'lava_pillar') {
        return {
          position: [0, lerp(-14, 0, p), 0],
          rotation: [0, t * 180, 0],
          scale: [lerp(0.1, 0.42, p) * pulse, lerp(0.05, 0.28, p), lerp(0.1, 0.42, p) * pulse],
        };
      }
      return { position: [0, 0, 0], rotation: [0, -t * 160, 0], scale: [0.05, 0.05, 0.05] };
    }
    const burst = easeOutCubic(clamp01(t / 0.38));
    const fade = t > 0.72 ? 1 - easeInCubic((t - 0.72) / 0.28) : 1;
    if (boneName === 'lava_pillar') {
      return {
        position: [0, lerp(-10, 12, burst), 0],
        rotation: [0, t * 320, 0],
        scale: [lerp(0.45, 1.25, burst) * fade, lerp(0.25, 1.35, burst) * fade, lerp(0.45, 1.25, burst) * fade],
      };
    }
    if (boneName === 'magma_wave') {
      const expand = easeOutCubic(t);
      return {
        position: [0, lerp(0, 6, expand), 0],
        rotation: [0, -t * 280, 0],
        scale: [lerp(0.3, 2.2, expand) * fade, Math.max(0.01, fade), lerp(0.3, 2.2, expand) * fade],
      };
    }
    return {
      position: [0, 0, 0],
      rotation: [0, t * 180, 0],
      scale: [lerp(1.05, 1.28, burst) * fade, Math.max(0.01, fade), lerp(1.05, 1.28, burst) * fade],
    };
  },
  evaluateSkillHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward + cfg.travelDistance * easeOutCubic(t),
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.08 && t <= 0.86,
  }),
  evaluateUltHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward,
    scale: t < 0.86 ? lerp(0.9, 1.15, easeOutCubic(t)) : 0,
    active: t >= 0.06 && t <= 0.84,
  }),
  evaluateCasterPose: (phase, t) => {
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      return {
        leftArm: [-p * 115, 0, -p * 28],
        rightArm: [-p * 115, 0, p * 28],
        torsoY: -p * 2,
        torsoLean: -p * 12,
      };
    }
    if (phase === 'ult_release') {
      const p = easeOutCubic(t);
      return {
        leftArm: [lerp(-115, 32, p), 0, -18],
        rightArm: [lerp(-115, 32, p), 0, 18],
        torsoY: lerp(-2, -4, p),
        torsoLean: lerp(-12, 28, p),
      };
    }
    if (phase === 'skill') {
      const p = Math.sin(t * Math.PI);
      return {
        leftArm: [-p * 75, 0, -p * 20],
        rightArm: [-p * 95, 0, p * 20],
        torsoY: -p * 2,
        torsoLean: p * 18,
      };
    }
    return { leftArm: [0, 0, 0], rightArm: [0, 0, 0], torsoY: 0, torsoLean: 0 };
  },
};

/* ============================================================================
 * 7. 鋼鉄の型：鋼糸の陣 (Metalbending)
 *    Skill: 鋼線の十字縛 (Twin Steel Cable Pincer Blades)
 *    Ult:   鋼鉄障壁の圧殺 (Iron Fortress Crush — detached 2.6m ahead)
 * ============================================================================ */
const metalSkillBones: BedrockBone[] = [];
for (const side of ['l', 'r'] as const) {
  const sx = side === 'l' ? 1 : -1;
  metalSkillBones.push({
    name: `cable_${side}`,
    pivot: [sx * 24, 18, 12],
    cubes: [
      { origin: [sx * 24 - 2, 16.5, 10], size: [4, 3, 44], region: 'secondary', emissive: false },
      { origin: [sx * 24 - 4, 15, 48], size: [8, 6, 12], region: 'core', emissive: true },
      { origin: [sx * 24 - 5, 14, 36], size: [10, 8, 5], region: 'dark' },
    ],
  });
}

const metalUltBones: BedrockBone[] = [
  {
    name: 'wall_left',
    pivot: [-36, 22, 0],
    cubes: [
      { origin: [-42, 0, -24], size: [12, 46, 48], region: 'primary' },
      { origin: [-30, 8, -20], size: [3, 30, 40], region: 'secondary', emissive: true },
      { origin: [-44, 16, -26], size: [16, 12, 52], region: 'dark' },
    ],
  },
  {
    name: 'wall_right',
    pivot: [36, 22, 0],
    cubes: [
      { origin: [30, 0, -24], size: [12, 46, 48], region: 'primary' },
      { origin: [27, 8, -20], size: [3, 30, 40], region: 'secondary', emissive: true },
      { origin: [28, 16, -26], size: [16, 12, 52], region: 'dark' },
    ],
  },
  {
    name: 'clamp_core',
    pivot: [0, 22, 0],
    cubes: makeRingCubes(18, 5, 4, 12, 8, 22, 'core', true),
  },
];

const metalAbility: AbilityDefinition = {
  id: 'metal',
  entitySkillId: 'elemental:metal_cable',
  entityUltId: 'elemental:metal_fortress',
  itemSkillId: 'elemental:metal_skill_scroll',
  itemUltId: 'elemental:metal_ult_scroll',
  nameJa: '鋼糸の陣',
  styleJa: '鋼鉄の型',
  avatarMotifJa: 'メタルベンディング・縄縛の構え',
  descriptionJa:
    '精製された鋼鉄ケーブルの鋏撃で敵を拘束し、ウルトでは左右から巨大な鋼鉄障壁を出現させて一気に挟み潰す鉄壁の防御・制圧型。',
  accentHex: '#64748B',
  secondaryHex: '#CBD5E1',
  coreHex: '#E0F2FE',
  darkHex: '#1E293B',
  ambientTintHex: '#121923',
  roleTag: 'metal',
  bonusHpHearts: 15,
  weapon: {
    itemId: 'elemental:metal_weapon',
    iconName: 'elemental_metal_weapon',
    nameJa: '鋼鉄の双鎌刃',
    summaryJa: '斬りつけるたびに自分の防御力を短時間高める鋼鉄の鎌刃。',
    attackDamage: 8,
    onHitEffectId: 'resistance',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 0.45,
    swingDelaySec: 0.26,
    swingCooldownSec: 0.85,
  },
  telegraphCueJa: '左右に巨大な鋼鉄障壁が立ち上がり、中央の照準リングが鋭く回転する',
  skill: {
    id: 'metal_cable',
    nameJa: '鋼線の十字縛',
    summaryJa: '左右に展開した二本の鋼線刃が前方で一気に噛み合い、敵を切り裂き鈍足を与える。',
    damage: 8,
    cooldownSec: 4.8,
    castTimeSec: 0.26,
    activeDurationSec: 0.95,
    travelDistance: 6.5,
    knockbackHorizontal: 0.75,
    knockbackVertical: 0.2,
    effectId: 'slowness',
    effectDurationSec: 2,
    effectAmplifier: 1,
    hitbox: { width: 3.2, height: 1.8, depth: 2.6, offsetForward: 1.8, centerY: 1.2 },
    particleId: 'minecraft:crit_particle',
    particleCount: 2,
    selfShakeIntensity: 0.22,
    selfShakeDurationSec: 0.24,
    selfSlowDurationSec: 0.55,
    selfSlowAmplifier: 0,
  },
  ult: {
    id: 'metal_fortress',
    nameJa: '鋼鉄障壁の圧殺',
    summaryJa: '1.7秒かけて左右に出現させた鋼鉄の巨壁を中央へ一気に叩き閉じて圧殺する。',
    damage: 17,
    cooldownSec: 19,
    castTimeSec: 1.7,
    activeDurationSec: 1.5,
    travelDistance: 2.0,
    knockbackHorizontal: 1.35,
    knockbackVertical: 0.55,
    effectId: 'slowness',
    effectDurationSec: 3,
    effectAmplifier: 2,
    hitbox: { width: 4.6, height: 3.0, depth: 3.4, offsetForward: 2.6, centerY: 1.6 },
    particleId: 'minecraft:crit_particle',
    particleCount: 3,
    selfShakeIntensity: 0.6,
    selfShakeDurationSec: 0.55,
    selfSlowDurationSec: 1.7,
    selfSlowAmplifier: 2,
    followCasterDuringCharge: false,
    chargeOffsetForward: 2.6,
  },
  skillBones: metalSkillBones,
  ultBones: metalUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        { origin: [-1.4, 3, -1.4], size: [2.8, 22, 2.8], region: 'dark' },
        { origin: [-2.2, 23, -2.2], size: [4.4, 3.5, 4.4], region: 'secondary', emissive: true },
        { origin: [-2.1, 2, -2.1], size: [4.2, 2.5, 4.2], region: 'primary' },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 26, 0],
      cubes: [
        { origin: [-1.2, 25, -1.5], size: [2.4, 15, 3], region: 'primary' },
        { origin: [-1, 35, 1], size: [2, 4, 13], region: 'secondary', emissive: true },
        { origin: [-0.9, 29, 10], size: [1.8, 9, 4], region: 'core', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose: (name, t): BonePose => {
    if (name === 'weapon_root') {
      if (t < 0.3) {
        const w = easeOutCubic(t / 0.3);
        return { position: [w * 4, w * 2, -w * 2], rotation: [-w * 28, -w * 52, w * 22], scale: [1, 1, 1] };
      }
      if (t < 0.72) {
        const k = easeOutCubic((t - 0.3) / 0.42);
        return {
          position: [lerp(4, -5, k), lerp(2, 0, k), lerp(-2, 6, k)],
          rotation: [lerp(-28, 36, k), lerp(-52, 74, k), lerp(22, -32, k)],
          scale: [1, 1, 1],
        };
      }
      const r = easeOutCubic((t - 0.72) / 0.28);
      return {
        position: [lerp(-5, 0, r), 0, lerp(6, 0, r)],
        rotation: [lerp(36, 0, r), lerp(74, 0, r), lerp(-32, 0, r)],
        scale: [1, 1, 1],
      };
    }
    return { position: [0, 0, 0], rotation: [0, Math.sin(t * Math.PI) * 18, 0], scale: [1, 1, 1] };
  },
  evaluateWeaponCasterPose: (t) => {
    if (t < 0.3) {
      const w = easeOutCubic(t / 0.3);
      return {
        body: [0, -w * 32, 0],
        rightArm: [-w * 82, -w * 38, w * 40],
        leftArm: [-w * 40, w * 22, -w * 24],
        torsoY: 0,
      };
    }
    if (t < 0.72) {
      const k = easeOutCubic((t - 0.3) / 0.42);
      return {
        body: [k * 10, lerp(-32, 36, k), 0],
        rightArm: [lerp(-82, -32, k), lerp(-38, 48, k), lerp(40, -18, k)],
        leftArm: [lerp(-40, 22, k), lerp(22, -18, k), lerp(-24, 18, k)],
        torsoY: -k * 1.5,
      };
    }
    const r = easeOutCubic((t - 0.72) / 0.28);
    return {
      body: [lerp(10, 0, r), lerp(36, 0, r), 0],
      rightArm: [lerp(-32, 0, r), lerp(48, 0, r), lerp(-18, 0, r)],
      leftArm: [lerp(22, 0, r), lerp(-18, 0, r), lerp(18, 0, r)],
      torsoY: lerp(-1.5, 0, r),
    };
  },
  evaluateWeaponFirstPersonPose: (t) => {
    if (t < 0.3) {
      const w = easeOutCubic(t / 0.3);
      return { position: [w * 8, w * 3, -w * 3], rotation: [-w * 15, -w * 48, w * 42] };
    }
    if (t < 0.72) {
      const k = easeOutCubic((t - 0.3) / 0.42);
      return {
        position: [lerp(8, -10, k), lerp(3, -3, k), lerp(-3, 7, k)],
        rotation: [lerp(-15, 22, k), lerp(-48, 66, k), lerp(42, -52, k)],
      };
    }
    const r = easeOutCubic((t - 0.72) / 0.28);
    return {
      position: [lerp(-10, 0, r), lerp(-3, 0, r), lerp(7, 0, r)],
      rotation: [lerp(22, 0, r), lerp(66, 0, r), lerp(-52, 0, r)],
    };
  },
  evaluateSkillPose: (boneName, t, phase): BonePose => {
    const isLeft = boneName.endsWith('_l');
    const sx = isLeft ? 1 : -1;
    if (phase === 'idle') {
      return { position: [0, Math.sin(t * Math.PI * 2) * 1.4, 0], rotation: [0, sx * 12, 0], scale: [1, 1, 1] };
    }
    const snap = easeInOutCubic(clamp01(t / 0.65));
    const fade = t > 0.78 ? 1 - easeInCubic((t - 0.78) / 0.22) : 1;
    return {
      position: [lerp(0, -sx * 22, snap), 0, lerp(0, 6.5 * 16, easeOutCubic(t))],
      rotation: [0, lerp(-sx * 28, sx * 22, snap), 0],
      scale: [Math.max(0.01, fade), Math.max(0.01, fade), Math.max(0.01, fade)],
    };
  },
  evaluateUltPose: (boneName, t, phase): BonePose => {
    if (phase === 'idle') {
      return { position: [0, Math.sin(t * Math.PI * 2) * 1.6, 0], rotation: [0, boneName === 'clamp_core' ? t * 90 : 0, 0], scale: [0.85, 0.85, 0.85] };
    }
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      if (boneName === 'wall_left') {
        return { position: [lerp(-18, 0, p), lerp(-26, 0, p), 0], rotation: [0, 0, -lerp(18, 0, p)], scale: [1, lerp(0.15, 1, p), 1] };
      }
      if (boneName === 'wall_right') {
        return { position: [lerp(18, 0, p), lerp(-26, 0, p), 0], rotation: [0, 0, lerp(18, 0, p)], scale: [1, lerp(0.15, 1, p), 1] };
      }
      return { position: [0, 0, 0], rotation: [0, t * 280, 0], scale: [lerp(0.3, 1.1, p), 1, lerp(0.3, 1.1, p)] };
    }
    const slam = easeInCubic(clamp01(t / 0.35));
    const holdFade = t > 0.72 ? 1 - easeInCubic((t - 0.72) / 0.28) : 1;
    if (boneName === 'wall_left') {
      return { position: [lerp(0, 29, slam), 0, 0], rotation: [0, 0, 0], scale: [holdFade, holdFade, holdFade] };
    }
    if (boneName === 'wall_right') {
      return { position: [lerp(0, -29, slam), 0, 0], rotation: [0, 0, 0], scale: [holdFade, holdFade, holdFade] };
    }
    const expand = easeOutCubic(clamp01((t - 0.3) / 0.45));
    return {
      position: [0, 0, 0],
      rotation: [0, -t * 260, 0],
      scale: [lerp(0.9, 2.3, expand) * holdFade, holdFade, lerp(0.9, 2.3, expand) * holdFade],
    };
  },
  evaluateSkillHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward + cfg.travelDistance * easeOutCubic(t),
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.1 && t <= 0.84,
  }),
  evaluateUltHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward,
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.22 && t <= 0.82,
  }),
  evaluateCasterPose: (phase, t) => {
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      return { leftArm: [-p * 75, 0, -p * 78], rightArm: [-p * 75, 0, p * 78], torsoY: 0, torsoLean: -p * 8 };
    }
    if (phase === 'ult_release') {
      const p = easeInCubic(clamp01(t / 0.4));
      return { leftArm: [-80, p * 42, lerp(-78, -8, p)], rightArm: [-80, -p * 42, lerp(78, 8, p)], torsoY: -p * 2, torsoLean: p * 22 };
    }
    if (phase === 'skill') {
      const p = Math.sin(t * Math.PI);
      return { leftArm: [-p * 85, p * 28, -p * 30], rightArm: [-p * 85, -p * 28, p * 30], torsoY: 0, torsoLean: p * 12 };
    }
    return { leftArm: [0, 0, 0], rightArm: [0, 0, 0], torsoY: 0, torsoLean: 0 };
  },
};

/* ============================================================================
 * 8. 血潮の型：緋月の操 (Bloodbending)
 *    Skill: 緋棘の束縛 (Triple Crimson Tendril Lance)
 *    Ult:   満月血陣の縛 (Blood Moon Astral Seal — follows caster)
 * ============================================================================ */
const bloodSkillBones: BedrockBone[] = [];
for (let i = -1; i <= 1; i++) {
  bloodSkillBones.push({
    name: `tendril_${i + 1}`,
    pivot: [i * 12, 18, 6],
    cubes: [
      { origin: [i * 12 - 2.2, 16, 4], size: [4.4, 4, 24], region: 'primary', emissive: true },
      { origin: [i * 12 - 1.8, 16.4, 26], size: [3.6, 3.2, 22], region: 'secondary', emissive: true },
      { origin: [i * 12 - 2.5, 15.5, 45], size: [5, 5, 10], region: 'core', emissive: true },
    ],
  });
}

const bloodUltBones: BedrockBone[] = [
  {
    name: 'blood_halo',
    pivot: [0, 32, -16],
    cubes: makeRingCubes(28, 8, 5, 14, 12, 32, 'primary', true).map((c) => ({
      ...c,
      origin: [c.origin[0], c.origin[1] - 32 + 32, c.origin[2] - 16],
      pivot: [0, 32, -16],
    })),
  },
  {
    name: 'blood_moon_core',
    pivot: [0, 32, -16],
    cubes: [
      { origin: [-11, 21, -20], size: [22, 22, 8], region: 'core', emissive: true },
      { origin: [-15, 17, -21], size: [30, 30, 4], region: 'secondary', emissive: true },
    ],
  },
  {
    name: 'blood_wave',
    pivot: [0, 16, 0],
    cubes: makeRingCubes(34, 6, 5, 16, 12, 16, 'secondary', true),
  },
];

const bloodAbility: AbilityDefinition = {
  id: 'blood',
  entitySkillId: 'elemental:blood_tendril',
  entityUltId: 'elemental:blood_moon',
  itemSkillId: 'elemental:blood_skill_scroll',
  itemUltId: 'elemental:blood_ult_scroll',
  nameJa: '緋月の操',
  styleJa: '血潮の型',
  avatarMotifJa: '満月の水技・血潮の傀儡',
  descriptionJa:
    '三本の緋色の触棘で相手を弱体化させ、ウルトでは背後に巨大な満月血陣を掲げて周囲一帯を制圧波動で吹き飛ばす奇襲・妨害特化型。',
  accentHex: '#BE123C',
  secondaryHex: '#F43F5E',
  coreHex: '#FECDD3',
  darkHex: '#2A0610',
  ambientTintHex: '#22060E',
  roleTag: 'blood',
  bonusHpHearts: 11,
  weapon: {
    itemId: 'elemental:blood_weapon',
    iconName: 'elemental_blood_weapon',
    nameJa: '緋月の曲刀',
    summaryJa: '斬りつけた相手の攻撃力を下げる（弱体化）満月の曲刀。',
    attackDamage: 8,
    onHitEffectId: 'weakness',
    onHitDurationSec: 3,
    onHitAmplifier: 0,
    onHitKnockback: 0.45,
    swingDelaySec: 0.25,
    swingCooldownSec: 0.85,
  },
  telegraphCueJa: '術者の背後に巨大な緋い満月輪が昇り、脈打つように赤く輝く',
  skill: {
    id: 'blood_tendril',
    nameJa: '緋棘の束縛',
    summaryJa: '三本の紅い触棘が扇状に伸びて中央へ収束し、命中した敵を弱体化＆減速させる。',
    damage: 8,
    cooldownSec: 5.2,
    castTimeSec: 0.28,
    activeDurationSec: 1.0,
    travelDistance: 7.4,
    knockbackHorizontal: 0.9,
    knockbackVertical: 0.35,
    effectId: 'weakness',
    effectDurationSec: 3,
    effectAmplifier: 0,
    hitbox: { width: 3.3, height: 1.9, depth: 2.6, offsetForward: 1.8, centerY: 1.2 },
    particleId: 'minecraft:redstone_wire_dust_particle',
    particleCount: 2,
    selfShakeIntensity: 0.24,
    selfShakeDurationSec: 0.26,
    selfSlowDurationSec: 0.6,
    selfSlowAmplifier: 1,
  },
  ult: {
    id: 'blood_moon',
    nameJa: '満月血陣の縛',
    summaryJa: '1.8秒かけて背後に緋月の光輪を掲げ、前方へ巨大な血潮波動を放って敵を弱体・吹っ飛びさせる。',
    damage: 16,
    cooldownSec: 20,
    castTimeSec: 1.8,
    activeDurationSec: 1.65,
    travelDistance: 9.0,
    knockbackHorizontal: 2.0,
    knockbackVertical: 0.65,
    effectId: 'weakness',
    effectDurationSec: 4,
    effectAmplifier: 1,
    hitbox: { width: 4.5, height: 2.6, depth: 3.0, offsetForward: 1.8, centerY: 1.5 },
    particleId: 'minecraft:redstone_wire_dust_particle',
    particleCount: 3,
    selfShakeIntensity: 0.52,
    selfShakeDurationSec: 0.52,
    selfSlowDurationSec: 1.8,
    selfSlowAmplifier: 2,
    followCasterDuringCharge: true,
    chargeOffsetForward: 0,
  },
  skillBones: bloodSkillBones,
  ultBones: bloodUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        { origin: [-1.4, 4, -1.4], size: [2.8, 17, 2.8], region: 'dark' },
        { origin: [-2.4, 2, -2.4], size: [4.8, 2.5, 4.8], region: 'primary', emissive: true },
        { origin: [-3.5, 20.5, -2.5], size: [7, 2.5, 5], region: 'core', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 22, 0],
      cubes: [
        { origin: [-1, 22, -1], size: [2, 13, 4], rotation: [8, 0, 0], region: 'primary', emissive: true },
        { origin: [-0.9, 32, 0.5], size: [1.8, 12, 4.5], rotation: [24, 0, 0], region: 'secondary', emissive: true },
        { origin: [-0.8, 40, 5], size: [1.6, 8, 3.5], rotation: [42, 0, 0], region: 'core', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose: (name, t): BonePose => {
    if (name === 'weapon_root') {
      if (t < 0.28) {
        const w = easeOutCubic(t / 0.28);
        return { position: [-w * 3, w * 4, -w * 2], rotation: [-w * 24, w * 42, -w * 30], scale: [1, 1, 1] };
      }
      if (t < 0.72) {
        const k = easeOutCubic((t - 0.28) / 0.44);
        return {
          position: [lerp(-3, 5, k), lerp(4, -2, k), lerp(-2, 7, k)],
          rotation: [lerp(-24, 48, k), lerp(42, -62, k), lerp(-30, 38, k)],
          scale: [1, 1, 1],
        };
      }
      const r = easeOutCubic((t - 0.72) / 0.28);
      return {
        position: [lerp(5, 0, r), lerp(-2, 0, r), lerp(7, 0, r)],
        rotation: [lerp(48, 0, r), lerp(-62, 0, r), lerp(38, 0, r)],
        scale: [1, 1, 1],
      };
    }
    return { position: [0, 0, 0], rotation: [Math.sin(t * Math.PI) * 16, 0, 0], scale: [1, 1, 1] };
  },
  evaluateWeaponCasterPose: (t) => {
    if (t < 0.28) {
      const w = easeOutCubic(t / 0.28);
      return {
        body: [0, w * 28, 0],
        rightArm: [-w * 98, w * 22, w * 32],
        leftArm: [-w * 42, -w * 16, -w * 28],
        torsoY: 0,
      };
    }
    if (t < 0.72) {
      const k = easeOutCubic((t - 0.28) / 0.44);
      return {
        body: [k * 14, lerp(28, -32, k), 0],
        rightArm: [lerp(-98, 28, k), lerp(22, -40, k), lerp(32, -22, k)],
        leftArm: [lerp(-42, 14, k), lerp(-16, 20, k), lerp(-28, 20, k)],
        torsoY: -k * 1.5,
      };
    }
    const r = easeOutCubic((t - 0.72) / 0.28);
    return {
      body: [lerp(14, 0, r), lerp(-32, 0, r), 0],
      rightArm: [lerp(28, 0, r), lerp(-40, 0, r), lerp(-22, 0, r)],
      leftArm: [lerp(14, 0, r), lerp(20, 0, r), lerp(20, 0, r)],
      torsoY: lerp(-1.5, 0, r),
    };
  },
  evaluateWeaponFirstPersonPose: (t) => {
    if (t < 0.28) {
      const w = easeOutCubic(t / 0.28);
      return { position: [-w * 7, w * 5, -w * 2], rotation: [-w * 18, w * 36, -w * 48] };
    }
    if (t < 0.72) {
      const k = easeOutCubic((t - 0.28) / 0.44);
      return {
        position: [lerp(-7, 9, k), lerp(5, -5, k), lerp(-2, 8, k)],
        rotation: [lerp(-18, 30, k), lerp(36, -54, k), lerp(-48, 56, k)],
      };
    }
    const r = easeOutCubic((t - 0.72) / 0.28);
    return {
      position: [lerp(9, 0, r), lerp(-5, 0, r), lerp(8, 0, r)],
      rotation: [lerp(30, 0, r), lerp(-54, 0, r), lerp(56, 0, r)],
    };
  },
  evaluateSkillPose: (boneName, t, phase): BonePose => {
    const idx = Number(boneName.split('_')[1] ?? '1') - 1;
    if (phase === 'idle') {
      return { position: [0, Math.sin(t * Math.PI * 2 + idx) * 1.5, 0], rotation: [0, idx * 14, 0], scale: [1, 1, 1] };
    }
    const extend = easeOutCubic(clamp01(t / 0.55));
    const close = easeInOutCubic(clamp01((t - 0.25) / 0.45));
    const fade = t > 0.78 ? 1 - easeInCubic((t - 0.78) / 0.22) : 1;
    return {
      position: [-idx * 9 * close, Math.sin(t * Math.PI) * 3, lerp(0, 7.4 * 16, extend)],
      rotation: [0, lerp(idx * 24, -idx * 10, close), Math.sin(t * Math.PI * 2) * 8],
      scale: [Math.max(0.01, fade), Math.max(0.01, fade), lerp(0.3, 1.25, extend) * fade],
    };
  },
  evaluateUltPose: (boneName, t, phase): BonePose => {
    if (phase === 'idle') {
      const bob = Math.sin(t * Math.PI * 2) * 2;
      if (boneName === 'blood_halo') {
        return { position: [0, bob, 0], rotation: [0, 0, t * 90], scale: [0.9, 0.9, 0.9] };
      }
      return { position: [0, bob, 0], rotation: [0, 0, 0], scale: [0.85, 0.85, 0.85] };
    }
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      const pulse = 1 + Math.sin(t * Math.PI * 6) * 0.08 * t;
      if (boneName === 'blood_halo') {
        return { position: [0, lerp(-14, 2, p), 0], rotation: [0, 0, t * 240], scale: [lerp(0.2, 1.1, p) * pulse, lerp(0.2, 1.1, p) * pulse, 1] };
      }
      if (boneName === 'blood_moon_core') {
        return { position: [0, lerp(-14, 2, p), 0], rotation: [0, 0, -t * 140], scale: [lerp(0.2, 1.05, p) * pulse, lerp(0.2, 1.05, p) * pulse, 1] };
      }
      return { position: [0, 0, 0], rotation: [0, t * 180, 0], scale: [0.05, 0.05, 0.05] };
    }
    const launch = easeOutCubic(t);
    const fade = t > 0.74 ? 1 - easeInCubic((t - 0.74) / 0.26) : 1;
    if (boneName === 'blood_wave') {
      return {
        position: [0, 0, lerp(12, 12 + 9.0 * 16, launch)],
        rotation: [0, t * 300, 0],
        scale: [lerp(0.4, 1.5, launch) * fade, fade, lerp(0.4, 1.5, launch) * fade],
      };
    }
    return {
      position: [0, 2, 0],
      rotation: [0, 0, t * 220],
      scale: [lerp(1.1, 1.35, launch) * fade, lerp(1.1, 1.35, launch) * fade, fade],
    };
  },
  evaluateSkillHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward + cfg.travelDistance * easeOutCubic(t),
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.08 && t <= 0.84,
  }),
  evaluateUltHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward + cfg.travelDistance * easeOutCubic(t),
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.08 && t <= 0.84,
  }),
  evaluateCasterPose: (phase, t) => {
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      return { leftArm: [-p * 145, 0, -p * 42], rightArm: [-p * 145, 0, p * 42], torsoY: p * 3, torsoLean: -p * 18 };
    }
    if (phase === 'ult_release') {
      const p = easeOutCubic(t);
      return { leftArm: [lerp(-145, -75, p), p * 22, -20], rightArm: [lerp(-145, -75, p), -p * 22, 20], torsoY: lerp(3, 0, p), torsoLean: lerp(-18, 22, p) };
    }
    if (phase === 'skill') {
      const p = Math.sin(t * Math.PI);
      return { leftArm: [-p * 88, 0, -p * 32], rightArm: [-p * 88, 0, p * 32], torsoY: p * 1.5, torsoLean: p * 14 };
    }
    return { leftArm: [0, 0, 0], rightArm: [0, 0, 0], torsoY: 0, torsoLean: 0 };
  },
};

/* ============================================================================
 * 9. 砂塵の型：黄砂の渦 (Sandbending)
 *    Skill: 黄砂の旋輪 (Rolling Sand Blade Wheel)
 *    Ult:   砂牢の巨旋風 (Colossal Sand Vortex — detached 2.4m ahead)
 * ============================================================================ */
const sandSkillBones: BedrockBone[] = [
  {
    name: 'sand_wheel',
    pivot: [0, 18, 12],
    cubes: [
      ...makeRingCubes(20, 7, 5, 13, 10, 18, 'primary', false).map((c) => ({
        ...c,
        pivot: [0, 18, 12] as [number, number, number],
        origin: [c.origin[0], c.origin[1], c.origin[2] + 12] as [number, number, number],
      })),
      { origin: [-6, 12, 8], size: [12, 12, 8], region: 'core', emissive: true },
    ],
  },
];

const sandUltBones: BedrockBone[] = [0, 1, 2, 3].map((i) => ({
  name: `sand_tier_${i}`,
  pivot: [0, 8 + i * 13, 0],
  cubes: makeRingCubes(16 + i * 8, 9, 5, 12 + i * 3, 10, 8 + i * 13, i === 3 ? 'core' : i % 2 === 0 ? 'primary' : 'secondary', i === 3),
}));

const sandAbility: AbilityDefinition = {
  id: 'sand',
  entitySkillId: 'elemental:sand_wheel',
  entityUltId: 'elemental:sand_vortex',
  itemSkillId: 'elemental:sand_skill_scroll',
  itemUltId: 'elemental:sand_ult_scroll',
  nameJa: '黄砂の渦',
  styleJa: '砂塵の型',
  avatarMotifJa: '砂船の術・砂嵐の操法',
  descriptionJa:
    '黄金の砂輪を高速回転させて敵の視界を奪い、ウルトでは前方に巨大な多層砂旋風を起こして敵を巻き上げる撹乱・高速遊撃型。',
  accentHex: '#D97706',
  secondaryHex: '#FBBF24',
  coreHex: '#FEF3C7',
  darkHex: '#451A03',
  ambientTintHex: '#251808',
  roleTag: 'sand',
  bonusHpHearts: 11,
  weapon: {
    itemId: 'elemental:sand_weapon',
    iconName: 'elemental_sand_weapon',
    nameJa: '砂風の円月刃',
    summaryJa: '命中した相手の視界を一瞬砂塵で覆う（盲目）黄金の円月刃。',
    attackDamage: 7,
    onHitEffectId: 'blindness',
    onHitDurationSec: 2,
    onHitAmplifier: 0,
    onHitKnockback: 0.45,
    swingDelaySec: 0.22,
    swingCooldownSec: 0.78,
  },
  telegraphCueJa: '前方に黄金の砂輪が4層に積み上がり、回転を速めて砂嵐になる',
  skill: {
    id: 'sand_wheel',
    nameJa: '黄砂の旋輪',
    summaryJa: '水平に高速回転する黄金の砂輪を真っ直ぐ放ち、命中した敵に盲目を与える。',
    damage: 7,
    cooldownSec: 4.2,
    castTimeSec: 0.22,
    activeDurationSec: 1.0,
    travelDistance: 8.5,
    knockbackHorizontal: 1.0,
    knockbackVertical: 0.3,
    effectId: 'blindness',
    effectDurationSec: 2,
    effectAmplifier: 0,
    hitbox: { width: 2.8, height: 1.6, depth: 2.8, offsetForward: 1.8, centerY: 1.15 },
    particleId: 'minecraft:falling_dust',
    particleCount: 2,
    selfShakeIntensity: 0.2,
    selfShakeDurationSec: 0.22,
    selfSlowDurationSec: 0.45,
    selfSlowAmplifier: 0,
  },
  ult: {
    id: 'sand_vortex',
    nameJa: '砂牢の巨旋風',
    summaryJa: '1.8秒で前方に巨大な砂の竜巻を発生させ、周囲の敵を高く巻き上げて吹き飛ばす。',
    damage: 15,
    cooldownSec: 18,
    castTimeSec: 1.8,
    activeDurationSec: 1.7,
    travelDistance: 4.5,
    knockbackHorizontal: 1.85,
    knockbackVertical: 0.95,
    effectId: 'blindness',
    effectDurationSec: 3,
    effectAmplifier: 0,
    hitbox: { width: 4.6, height: 3.8, depth: 4.6, offsetForward: 2.4, centerY: 1.9 },
    particleId: 'minecraft:falling_dust',
    particleCount: 3,
    selfShakeIntensity: 0.48,
    selfShakeDurationSec: 0.48,
    selfSlowDurationSec: 1.5,
    selfSlowAmplifier: 1,
    followCasterDuringCharge: false,
    chargeOffsetForward: 2.4,
  },
  skillBones: sandSkillBones,
  ultBones: sandUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        { origin: [-1.4, 5, -1.4], size: [2.8, 16, 2.8], region: 'dark' },
        { origin: [-2.2, 3, -2.2], size: [4.4, 2.5, 4.4], region: 'secondary' },
        { origin: [-2.5, 20, -2.5], size: [5, 3, 5], region: 'core', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 29, 0],
      cubes: [
        { origin: [-1.2, 23, -8], size: [2.4, 3, 16], region: 'primary' },
        { origin: [-1.2, 33, -8], size: [2.4, 3, 16], region: 'secondary', emissive: true },
        { origin: [-1.1, 25, 6], size: [2.2, 9, 3], region: 'core', emissive: true },
        { origin: [-1.1, 25, -9], size: [2.2, 9, 3], region: 'primary' },
      ],
    },
  ],
  evaluateWeaponPose: (name, t): BonePose => {
    if (name === 'weapon_root') {
      const spin = easeInOutCubic(t) * 360;
      const push = Math.sin(t * Math.PI) * 5;
      return { position: [0, 0, push], rotation: [Math.sin(t * Math.PI) * 18, spin * 0.5, Math.sin(t * Math.PI) * 28], scale: [1, 1, 1] };
    }
    return { position: [0, 0, 0], rotation: [0, easeInOutCubic(t) * 360, 0], scale: [1, 1, 1] };
  },
  evaluateWeaponCasterPose: (t) => {
    const s = Math.sin(t * Math.PI);
    return {
      body: [s * 12, Math.sin(t * Math.PI * 2) * 34, 0],
      rightArm: [-s * 76, Math.sin(t * Math.PI * 2) * 32, s * 22],
      leftArm: [-s * 42, -s * 24, -s * 30],
      torsoY: s * 1.5,
    };
  },
  evaluateWeaponFirstPersonPose: (t) => {
    const s = Math.sin(t * Math.PI);
    const spin = easeInOutCubic(t);
    return {
      position: [s * -4, s * 2, s * 6],
      rotation: [s * 16, spin * 360, s * 28],
    };
  },
  evaluateSkillPose: (_boneName, t, phase): BonePose => {
    if (phase === 'idle') {
      return { position: [0, Math.sin(t * Math.PI * 2) * 2, 0], rotation: [0, t * 220, 0], scale: [0.9, 0.9, 0.9] };
    }
    const move = easeOutCubic(t);
    const fade = t > 0.78 ? 1 - easeInCubic((t - 0.78) / 0.22) : 1;
    return {
      position: [0, Math.sin(t * Math.PI) * 4, lerp(0, 8.5 * 16, move)],
      rotation: [0, t * 900, Math.sin(t * Math.PI * 4) * 6],
      scale: [fade, fade, fade],
    };
  },
  evaluateUltPose: (boneName, t, phase): BonePose => {
    const idx = Number(boneName.split('_')[2] ?? '0');
    const dir = idx % 2 === 0 ? 1 : -1;
    if (phase === 'idle') {
      return { position: [0, Math.sin(t * Math.PI * 2 + idx) * 2, 0], rotation: [0, dir * t * 180, 0], scale: [0.8, 0.8, 0.8] };
    }
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      return {
        position: [0, lerp(-12, 0, p), 0],
        rotation: [0, dir * t * (280 + idx * 90), 0],
        scale: [lerp(0.25, 1.0, p), lerp(0.2, 1.0, p), lerp(0.25, 1.0, p)],
      };
    }
    const expand = easeOutCubic(t);
    const fade = t > 0.74 ? 1 - easeInCubic((t - 0.74) / 0.26) : 1;
    return {
      position: [0, lerp(0, 8 + idx * 2, expand), lerp(0, 62, expand)],
      rotation: [0, dir * t * (720 + idx * 120), 0],
      scale: [lerp(1.0, 1.75, expand) * fade, lerp(1.0, 1.2, expand) * fade, lerp(1.0, 1.75, expand) * fade],
    };
  },
  evaluateSkillHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward + cfg.travelDistance * easeOutCubic(t),
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.05 && t <= 0.84,
  }),
  evaluateUltHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward + cfg.travelDistance * easeOutCubic(t),
    scale: t < 0.85 ? lerp(0.95, 1.2, easeOutCubic(t)) : 0,
    active: t >= 0.06 && t <= 0.84,
  }),
  evaluateCasterPose: (phase, t) => {
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      return { leftArm: [-p * 95, 0, -p * 48], rightArm: [-p * 95, 0, p * 48], torsoY: p * 2, torsoLean: -p * 10 };
    }
    if (phase === 'ult_release') {
      const p = easeOutCubic(t);
      return { leftArm: [lerp(-95, -45, p), p * 35, -32], rightArm: [lerp(-95, -45, p), -p * 35, 32], torsoY: 0, torsoLean: p * 18 };
    }
    if (phase === 'skill') {
      const p = Math.sin(t * Math.PI);
      return { leftArm: [-p * 40, 0, -p * 25], rightArm: [-p * 90, p * 38, p * 25], torsoY: 0, torsoLean: p * 14 };
    }
    return { leftArm: [0, 0, 0], rightArm: [0, 0, 0], torsoY: 0, torsoLean: 0 };
  },
};

/* ============================================================================
 * 10. 翠蔦の型：森羅の檻 (Plantbending)
 *     Skill: 荊棘の双蔓 (Twin Snaring Thorn Vines)
 *     Ult:   巨木の森羅檻 (Ancient Root Cage — detached 2.5m ahead)
 * ============================================================================ */
const plantSkillBones: BedrockBone[] = [];
for (const side of ['l', 'r'] as const) {
  const sx = side === 'l' ? 1 : -1;
  plantSkillBones.push({
    name: `vine_${side}`,
    pivot: [sx * 16, 4, 8],
    cubes: [
      { origin: [sx * 16 - 3, 2, 6], size: [6, 6, 22], region: 'dark' },
      { origin: [sx * 16 - 2.5, 4, 24], size: [5, 5.5, 22], region: 'primary' },
      { origin: [sx * 16 - 3.5, 5, 42], size: [7, 7, 12], region: 'secondary', emissive: true },
      { origin: [sx * 16 - 1.8, 11, 44], size: [3.6, 5, 5], region: 'core', emissive: true },
    ],
  });
}

const plantUltBones: BedrockBone[] = [
  ...[0, 1, 2, 3, 4, 5].map((i): BedrockBone => {
    const angle = (i * Math.PI * 2) / 6;
    const rx = Math.sin(angle) * 28;
    const rz = Math.cos(angle) * 28;
    return {
      name: `root_${i}`,
      pivot: [rx, 0, rz],
      cubes: [
        { origin: [rx - 4, 0, rz - 4], size: [8, 42, 8], region: 'dark' },
        { origin: [rx - 5, 24, rz - 5], size: [10, 14, 10], region: 'primary' },
        { origin: [rx - 3, 36, rz - 3], size: [6, 9, 6], region: 'secondary', emissive: true },
      ],
    };
  }),
  {
    name: 'canopy_core',
    pivot: [0, 32, 0],
    cubes: [
      { origin: [-10, 22, -10], size: [20, 20, 20], region: 'primary' },
      { origin: [-6, 26, -6], size: [12, 12, 12], region: 'core', emissive: true },
    ],
  },
];

const plantAbility: AbilityDefinition = {
  id: 'plant',
  entitySkillId: 'elemental:plant_vine',
  entityUltId: 'elemental:plant_cage',
  itemSkillId: 'elemental:plant_skill_scroll',
  itemUltId: 'elemental:plant_ult_scroll',
  nameJa: '森羅の檻',
  styleJa: '翠蔦の型',
  avatarMotifJa: '霧の沼の技・巨蔓の守護',
  descriptionJa:
    '毒茨の双蔓で相手を絡め取り、最高クラスのHPを誇るタフネス型。ウルトでは前方に6本の巨根を生やして閉じ込め、森羅の核で一気に炸裂させる。',
  accentHex: '#16A34A',
  secondaryHex: '#4ADE80',
  coreHex: '#D9F99D',
  darkHex: '#052E16',
  ambientTintHex: '#071F11',
  roleTag: 'plant',
  bonusHpHearts: 17,
  weapon: {
    itemId: 'elemental:plant_weapon',
    iconName: 'elemental_plant_weapon',
    nameJa: '翠蔓の護杖槍',
    summaryJa: '命中時に毒（じわじわ削る）を付与する生きた霊木の槍。',
    attackDamage: 7,
    onHitEffectId: 'poison',
    onHitDurationSec: 3,
    onHitAmplifier: 0,
    onHitKnockback: 0.4,
    swingDelaySec: 0.27,
    swingCooldownSec: 0.88,
  },
  telegraphCueJa: '前方の地面から6本の巨根が円形に生え揃い、中央へ倒れ込み始める',
  skill: {
    id: 'plant_vine',
    nameJa: '荊棘の双蔓',
    summaryJa: '地表から伸びる二本の茨蔓が敵を挟み込み、毒と軽度の鈍足を与える。',
    damage: 7,
    cooldownSec: 5.0,
    castTimeSec: 0.28,
    activeDurationSec: 1.05,
    travelDistance: 7.0,
    knockbackHorizontal: 0.85,
    knockbackVertical: 0.45,
    effectId: 'poison',
    effectDurationSec: 3,
    effectAmplifier: 0,
    hitbox: { width: 3.2, height: 1.9, depth: 2.5, offsetForward: 1.8, centerY: 1.1 },
    particleId: 'minecraft:villager_happy',
    particleCount: 2,
    selfShakeIntensity: 0.22,
    selfShakeDurationSec: 0.24,
    selfSlowDurationSec: 0.55,
    selfSlowAmplifier: 0,
  },
  ult: {
    id: 'plant_cage',
    nameJa: '巨木の森羅檻',
    summaryJa: '1.9秒で前方に巨根の檻を出現させ、一斉に中央へ倒し込んで森羅の核を炸裂させる。',
    damage: 16,
    cooldownSec: 20,
    castTimeSec: 1.9,
    activeDurationSec: 1.75,
    travelDistance: 1.5,
    knockbackHorizontal: 1.45,
    knockbackVertical: 0.85,
    effectId: 'poison',
    effectDurationSec: 4,
    effectAmplifier: 1,
    hitbox: { width: 4.8, height: 3.2, depth: 4.8, offsetForward: 2.5, centerY: 1.6 },
    particleId: 'minecraft:villager_happy',
    particleCount: 3,
    selfShakeIntensity: 0.56,
    selfShakeDurationSec: 0.55,
    selfSlowDurationSec: 1.8,
    selfSlowAmplifier: 1,
    followCasterDuringCharge: false,
    chargeOffsetForward: 2.5,
  },
  skillBones: plantSkillBones,
  ultBones: plantUltBones,
  weaponBones: [
    {
      name: 'weapon_root',
      pivot: [0, 14, 0],
      cubes: [
        { origin: [-1.4, 2, -1.4], size: [2.8, 28, 2.8], region: 'dark' },
        { origin: [-2.3, 18, -2.3], size: [4.6, 3, 4.6], region: 'primary' },
        { origin: [-2.6, 28, -2.6], size: [5.2, 3.5, 5.2], region: 'secondary', emissive: true },
      ],
    },
    {
      name: 'weapon_tip',
      parent: 'weapon_root',
      pivot: [0, 31, 0],
      cubes: [
        { origin: [-1.2, 30, -1.2], size: [2.4, 15, 2.4], region: 'primary' },
        { origin: [-3.2, 34, -1], size: [6.4, 7, 2], region: 'secondary', emissive: true },
        { origin: [-1.8, 43, -1.8], size: [3.6, 6, 3.6], region: 'core', emissive: true },
      ],
    },
  ],
  evaluateWeaponPose: (name, t): BonePose => {
    if (name === 'weapon_root') {
      if (t < 0.25) {
        const w = easeOutCubic(t / 0.25);
        return { position: [0, 0, -w * 8], rotation: [-w * 12, 0, 0], scale: [1, 1, 1] };
      }
      if (t < 0.62) {
        const k = easeOutCubic((t - 0.25) / 0.37);
        return { position: [0, k * 2, lerp(-8, 16, k)], rotation: [lerp(-12, 6, k), 0, 0], scale: [1, 1, 1] };
      }
      const r = easeOutCubic((t - 0.62) / 0.38);
      return { position: [0, lerp(2, 0, r), lerp(16, 0, r)], rotation: [lerp(6, 0, r), 0, 0], scale: [1, 1, 1] };
    }
    return { position: [0, 0, 0], rotation: [0, Math.sin(t * Math.PI) * 12, 0], scale: [1, 1, 1] };
  },
  evaluateWeaponCasterPose: (t) => {
    if (t < 0.25) {
      const w = easeOutCubic(t / 0.25);
      return { body: [0, -w * 18, 0], rightArm: [-w * 64, 0, w * 14], leftArm: [-w * 28, 0, -w * 18], torsoY: 0 };
    }
    if (t < 0.62) {
      const k = easeOutCubic((t - 0.25) / 0.37);
      return { body: [k * 18, lerp(-18, 12, k), 0], rightArm: [lerp(-64, -92, k), 0, lerp(14, -6, k)], leftArm: [lerp(-28, 28, k), 0, lerp(-18, 14, k)], torsoY: -k * 1.5 };
    }
    const r = easeOutCubic((t - 0.62) / 0.38);
    return { body: [lerp(18, 0, r), lerp(12, 0, r), 0], rightArm: [lerp(-92, 0, r), 0, lerp(-6, 0, r)], leftArm: [lerp(28, 0, r), 0, lerp(14, 0, r)], torsoY: lerp(-1.5, 0, r) };
  },
  evaluateWeaponFirstPersonPose: (t) => {
    if (t < 0.25) {
      const w = easeOutCubic(t / 0.25);
      return { position: [0, -w * 2, -w * 8], rotation: [-w * 6, 0, 0] };
    }
    if (t < 0.62) {
      const k = easeOutCubic((t - 0.25) / 0.37);
      return { position: [0, lerp(-2, 3, k), lerp(-8, 14, k)], rotation: [lerp(-6, 4, k), 0, 0] };
    }
    const r = easeOutCubic((t - 0.62) / 0.38);
    return { position: [0, lerp(3, 0, r), lerp(14, 0, r)], rotation: [lerp(4, 0, r), 0, 0] };
  },
  evaluateSkillPose: (boneName, t, phase): BonePose => {
    const isLeft = boneName.endsWith('_l');
    const sx = isLeft ? 1 : -1;
    if (phase === 'idle') {
      return { position: [0, Math.sin(t * Math.PI * 2) * 1.2, 0], rotation: [Math.sin(t * Math.PI * 2) * 6, sx * 8, 0], scale: [1, 1, 1] };
    }
    const grow = easeOutCubic(clamp01(t / 0.55));
    const snap = easeInOutCubic(clamp01((t - 0.25) / 0.45));
    const fade = t > 0.78 ? 1 - easeInCubic((t - 0.78) / 0.22) : 1;
    return {
      position: [-sx * 10 * snap, lerp(-8, 10, grow), lerp(0, 7.0 * 16, grow)],
      rotation: [lerp(18, -10, grow), -sx * 18 * snap, 0],
      scale: [Math.max(0.01, fade), Math.max(0.01, fade), lerp(0.25, 1.25, grow) * fade],
    };
  },
  evaluateUltPose: (boneName, t, phase): BonePose => {
    if (boneName === 'canopy_core') {
      if (phase === 'idle') {
        return { position: [0, Math.sin(t * Math.PI * 2) * 2.2, 0], rotation: [0, t * 90, 0], scale: [0.6, 0.6, 0.6] };
      }
      if (phase === 'ult_charge') {
        const p = easeOutCubic(t);
        return { position: [0, lerp(-16, 0, p), 0], rotation: [0, t * 200, 0], scale: [lerp(0.15, 0.75, p), lerp(0.15, 0.75, p), lerp(0.15, 0.75, p)] };
      }
      const boom = easeOutCubic(t);
      const fade = t > 0.72 ? 1 - easeInCubic((t - 0.72) / 0.28) : 1;
      return {
        position: [0, 0, 0],
        rotation: [0, t * 320, 0],
        scale: [lerp(0.75, 2.2, boom) * fade, lerp(0.75, 1.6, boom) * fade, lerp(0.75, 2.2, boom) * fade],
      };
    }
    const idx = Number(boneName.split('_')[1] ?? '0');
    const angle = (idx * Math.PI * 2) / 6;
    const tx = -Math.sin(angle);
    const tz = -Math.cos(angle);
    if (phase === 'idle') {
      return { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 0.85, 1] };
    }
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      return {
        position: [0, lerp(-28, 0, p), 0],
        rotation: [tz * -10 * p, 0, -tx * -10 * p],
        scale: [1, lerp(0.15, 1.0, p), 1],
      };
    }
    const clampIn = easeInOutCubic(clamp01(t / 0.42));
    const fade = t > 0.72 ? 1 - easeInCubic((t - 0.72) / 0.28) : 1;
    return {
      position: [tx * 16 * clampIn, 0, tz * 16 * clampIn],
      rotation: [tz * 38 * clampIn, 0, -tx * 38 * clampIn],
      scale: [fade, fade, fade],
    };
  },
  evaluateSkillHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward + cfg.travelDistance * easeOutCubic(t),
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.08 && t <= 0.84,
  }),
  evaluateUltHitboxOffset: (t, cfg) => ({
    x: 0,
    y: cfg.hitbox.centerY,
    z: cfg.hitbox.offsetForward,
    scale: t < 0.85 ? 1 : 0,
    active: t >= 0.14 && t <= 0.82,
  }),
  evaluateCasterPose: (phase, t) => {
    if (phase === 'ult_charge') {
      const p = easeOutCubic(t);
      return { leftArm: [-p * 110, 0, -p * 32], rightArm: [-p * 110, 0, p * 32], torsoY: -p * 2, torsoLean: -p * 8 };
    }
    if (phase === 'ult_release') {
      const p = easeOutCubic(t);
      return { leftArm: [lerp(-110, 20, p), p * 24, -18], rightArm: [lerp(-110, 20, p), -p * 24, 18], torsoY: lerp(-2, -3.5, p), torsoLean: p * 24 };
    }
    if (phase === 'skill') {
      const p = Math.sin(t * Math.PI);
      return { leftArm: [-p * 78, 0, -p * 22], rightArm: [-p * 78, 0, p * 22], torsoY: -p * 1.5, torsoLean: p * 14 };
    }
    return { leftArm: [0, 0, 0], rightArm: [0, 0, 0], torsoY: 0, torsoLean: 0 };
  },
};

export const EXTRA_ABILITIES: AbilityDefinition[] = [
  magmaAbility,
  metalAbility,
  bloodAbility,
  sandAbility,
  plantAbility,
];
