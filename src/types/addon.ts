export type ElementId =
  | 'fire'
  | 'water'
  | 'earth'
  | 'air'
  | 'lightning'
  | 'magma'
  | 'metal'
  | 'blood'
  | 'sand'
  | 'plant';

export type AnimationPhase =
  | 'idle'
  | 'skill'
  | 'ult_charge'
  | 'ult_release'
  | 'sequence'
  | 'weapon';

export type MaterialRegion = 'primary' | 'secondary' | 'core' | 'dark';

export interface BedrockCube {
  /** Cube origin in Bedrock pixel coordinates (16px = 1 block). Center X=0, Ground Y=0, Forward Z=+ */
  origin: [number, number, number];
  /** Cube size [width, height, depth] in Bedrock pixels */
  size: [number, number, number];
  /** Optional local pivot point in Bedrock pixels */
  pivot?: [number, number, number];
  /** Optional initial rotation [x, y, z] in degrees */
  rotation?: [number, number, number];
  /** UV atlas color region inside the 64x64 procedural entity texture */
  region: MaterialRegion;
  /** Optional emissive glow tint multiplier in preview */
  emissive?: boolean;
}

export interface BedrockBone {
  name: string;
  parent?: string;
  /** Pivot point in Bedrock pixel coordinates */
  pivot: [number, number, number];
  cubes: BedrockCube[];
}

export interface BonePose {
  position?: [number, number, number]; // Bedrock pixels delta
  rotation?: [number, number, number]; // Degrees [x, y, z]
  scale?: [number, number, number];
}

export interface HitboxSpec {
  /** Width (X axis) in Minecraft blocks */
  width: number;
  /** Height (Y axis) in Minecraft blocks */
  height: number;
  /** Depth (Z axis / forward length) in Minecraft blocks */
  depth: number;
  /** Base forward offset from player center in blocks (positive = forward) */
  offsetForward: number;
  /** Center Y height from ground in blocks */
  centerY: number;
}

export interface MoveConfig {
  id: string;
  nameJa: string;
  summaryJa: string;
  damage: number;
  cooldownSec: number;
  /** Wind-up / telegraph duration in seconds before hitbox activates */
  castTimeSec: number;
  /** Duration of the active animated attack in seconds */
  activeDurationSec: number;
  /** Forward travel distance (blocks) during active phase */
  travelDistance: number;
  /** Knockback horizontal force */
  knockbackHorizontal: number;
  /** Knockback vertical lift */
  knockbackVertical: number;
  /** Status effect applied on hit (optional Minecraft Bedrock effect ID) */
  effectId?: string;
  effectDurationSec?: number;
  effectAmplifier?: number;
  /** Exact 1:1 Hitbox dimensions matching the 3D model */
  hitbox: HitboxSpec;
  /** Optional minimal particle count (kept low by design, 0-3) */
  particleId: string;
  particleCount: number;
  /** Recoil camera shake applied to caster on use (intensity 0..4, duration sec) */
  selfShakeIntensity: number;
  selfShakeDurationSec: number;
  /** Self slowness applied during cast / recoil (0 sec disables it) */
  selfSlowDurationSec: number;
  selfSlowAmplifier: number;
  /** If true, ult tracks caster during charge then detaches on release; if false, spawns detached from start */
  followCasterDuringCharge?: boolean;
  /** Forward distance (blocks) from caster when followCasterDuringCharge is false */
  chargeOffsetForward?: number;
}

export interface WeaponConfig {
  itemId: string;
  iconName: string;
  nameJa: string;
  summaryJa: string;
  attackDamage: number;
  /** Wind-up pause (seconds) before the swing impact lands */
  swingDelaySec: number;
  /** Cooldown interval (seconds) between consecutive weapon swings */
  swingCooldownSec: number;
  /** Bonus effect on melee hit (optional Minecraft effect ID) */
  onHitEffectId?: string;
  onHitDurationSec?: number;
  onHitAmplifier?: number;
  /** Optional extra melee knockback */
  onHitKnockback?: number;
}

export interface AbilityDefinition {
  id: ElementId;
  entitySkillId: string;
  entityUltId: string;
  itemSkillId: string;
  itemUltId: string;
  nameJa: string;
  styleJa: string;
  avatarMotifJa: string;
  descriptionJa: string;
  accentHex: string;
  secondaryHex: string;
  coreHex: string;
  darkHex: string;
  /** Color for the procedural sky dome / lighting tint */
  ambientTintHex: string;
  /** Minecraft entity tag name used to assign this role (e.g. "fire") */
  roleTag: string;
  /** Bonus max HP hearts added while player has roleTag (+1 heart = +2 HP) */
  bonusHpHearts: number;
  /** Unique signature weapon for this role */
  weapon: WeaponConfig;
  /** Minimal particle type for cast cue */
  telegraphCueJa: string;
  skill: MoveConfig;
  ult: MoveConfig;
  /** Bedrock bones for Normal Skill 3D model */
  skillBones: BedrockBone[];
  /** Bedrock bones for Ultimate 3D model */
  ultBones: BedrockBone[];
  /** Bedrock bones for Signature 3D Weapon model (held in right hand) */
  weaponBones: BedrockBone[];
  /** Evaluates smooth bone poses for the 3D weapon swing (t in [0..1], includes wind-up!) */
  evaluateWeaponPose: (boneName: string, t: number) => BonePose;
  /** Unique player body & arm choreography while swinging this character's signature weapon */
  evaluateWeaponCasterPose: (t: number) => {
    body: [number, number, number];
    rightArm: [number, number, number];
    leftArm: [number, number, number];
    torsoY: number;
  };
  /** Unique first-person weapon motion (position in Bedrock px, rotation in degrees) */
  evaluateWeaponFirstPersonPose: (t: number) => {
    position: [number, number, number];
    rotation: [number, number, number];
  };
  /** Evaluates smooth bone poses for a given phase and normalized time t in [0..1] */
  evaluateSkillPose: (
    boneName: string,
    t: number,
    phase: 'idle' | 'skill'
  ) => BonePose;
  /** Evaluates smooth bone poses for Ultimate (idle hover, ult_charge telegraph, ult_release impact) */
  evaluateUltPose: (
    boneName: string,
    t: number,
    phase: 'idle' | 'ult_charge' | 'ult_release'
  ) => BonePose;
  /** Returns exact hitbox center offset (forward Z, center Y) at normalized time t in [0..1] */
  evaluateSkillHitboxOffset: (t: number, config: MoveConfig) => {
    x: number;
    y: number;
    z: number;
    scale: number;
    active: boolean;
  };
  evaluateUltHitboxOffset: (t: number, config: MoveConfig) => {
    x: number;
    y: number;
    z: number;
    scale: number;
    active: boolean;
  };
  /** Returns player caster pose (Bedrock degrees / delta) so the player telegraphs with martial stances */
  evaluateCasterPose: (
    phase: 'idle' | 'skill' | 'ult_charge' | 'ult_release',
    t: number
  ) => {
    leftArm: [number, number, number];
    rightArm: [number, number, number];
    torsoY: number;
    torsoLean: number;
  };
}

export interface CustomMoveParams {
  damage: number;
  cooldownSec: number;
  castTimeSec: number;
  activeDurationSec: number;
  travelDistance: number;
  knockbackHorizontal: number;
  knockbackVertical: number;
  hitboxWidth: number;
  hitboxHeight: number;
  hitboxDepth: number;
  selfShakeIntensity: number;
  selfShakeDurationSec: number;
  selfSlowDurationSec: number;
  selfSlowAmplifier: number;
}

export interface CustomAbilityParams {
  bonusHpHearts: number;
  weaponDamage: number;
  weaponSwingDelaySec: number;
  weaponSwingCooldownSec: number;
  ultFollowCaster: boolean;
  ultChargeOffsetForward: number;
  skill: CustomMoveParams;
  ult: CustomMoveParams;
}

export type AbilityParamsMap = Record<ElementId, CustomAbilityParams>;

export type ActiveTab = 'preview' | 'params' | 'code' | 'guide';

export type CameraPreset = 'hero' | 'front' | 'side' | 'top';

export type WeaponExportMode = '3d' | 'vanilla_hand';
