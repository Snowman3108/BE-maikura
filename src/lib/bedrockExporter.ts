import JSZip from 'jszip';
import { ABILITIES } from '../data/abilities';
import type {
  AbilityDefinition,
  AbilityParamsMap,
  BedrockBone,
  BonePose,
  ElementId,
  WeaponExportMode,
} from '../types/addon';
import {
  canvasToPngBytes,
  createEntityTextureCanvas,
  createItemIconCanvas,
  createPackIconCanvas,
  createWeaponIconCanvas,
  getRegionUvBounds,
} from './textureGenerator';

/** Generates deterministic RFC-4122 style UUIDs so BP & RP stay linked safely */
function makeUuid(seed: string): string {
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const hex = (n: number, len = 8) => (n >>> 0).toString(16).padStart(len, '0');
  const p1 = hex(h1, 8);
  const p2 = hex(h2, 8).slice(0, 4);
  const p3 = '4' + hex(h1 ^ h2, 8).slice(0, 3);
  const p4 = 'a' + hex(h2 + 12345, 8).slice(0, 3);
  const p5 = hex(Math.imul(h1, 31), 8) + hex(Math.imul(h2, 17), 4).slice(0, 4);
  return `${p1}-${p2}-${p3}-${p4}-${p5}`;
}

const UUIDS = {
  bpHeader: makeUuid('elemental-pvp-bp-header-v1'),
  bpDataModule: makeUuid('elemental-pvp-bp-data-v1'),
  bpScriptModule: makeUuid('elemental-pvp-bp-script-v1'),
  rpHeader: makeUuid('elemental-pvp-rp-header-v1'),
  rpModule: makeUuid('elemental-pvp-rp-module-v1'),
};

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Converts studio preview coords (+Z = forward) into Minecraft Bedrock entity model space (-Z = forward).
 * Without this flip, Bedrock entities fire every attack backward behind the player's head!
 */
const toBedrockOrigin = (
  origin: [number, number, number],
  size: [number, number, number]
): [number, number, number] => [
  round2(origin[0]),
  round2(origin[1]),
  round2(-(origin[2] + size[2])),
];

const toBedrockVec3 = (v: [number, number, number]): [number, number, number] => [
  round2(v[0]),
  round2(v[1]),
  round2(-v[2]),
];

/**
 * Converts studio preview Euler rotation (+Z forward) to Bedrock animation Euler rotation (-Z forward).
 * Mojang's vanilla animations prove X-pitch keeps the SAME sign (e.g. rightArm -90° = forward -Z,
 * upright sword +90° = forward -Z), while Y-yaw flips under Z-reflection.
 */
const toBedrockRot = (r: [number, number, number]): [number, number, number] => [
  round2(r[0]),
  round2(-r[1]),
  round2(r[2]),
];

/**
 * Converts our shared BedrockBone array into valid Minecraft Bedrock 1.12.0 .geo.json
 * Front / Forward is strictly -Z (North in Blockbench) so spawned entities fire straight ahead.
 */
export function buildGeometryJson(
  geometryId: string,
  bones: BedrockBone[]
): string {
  const geoBones = bones.map((bone) => ({
    name: bone.name,
    ...(bone.parent ? { parent: bone.parent } : {}),
    pivot: toBedrockVec3(bone.pivot),
    cubes: bone.cubes.map((cube) => {
      const [u0, v0, u1, v1] = getRegionUvBounds(cube.region);
      const faceUv = { uv: [u0, v0], uv_size: [u1 - u0, v1 - v0] };
      return {
        origin: toBedrockOrigin(cube.origin, cube.size),
        size: cube.size.map(round2),
        ...(cube.pivot ? { pivot: toBedrockVec3(cube.pivot) } : {}),
        ...(cube.rotation ? { rotation: toBedrockRot(cube.rotation) } : {}),
        uv: {
          north: faceUv,
          east: faceUv,
          south: faceUv,
          west: faceUv,
          up: faceUv,
          down: faceUv,
        },
      };
    }),
  }));

  const geo = {
    format_version: '1.12.0',
    'minecraft:geometry': [
      {
        description: {
          identifier: geometryId,
          texture_width: 64,
          texture_height: 64,
          visible_bounds_width: 12,
          visible_bounds_height: 8,
          visible_bounds_offset: [0, 2, 0],
        },
        bones: geoBones,
      },
    ],
  };

  return JSON.stringify(geo, null, 2);
}

/**
 * Samples our exact TypeScript animation evaluator into smooth Bedrock 1.8.0 keyframe JSON
 * using catmullrom interpolation (NO particle spam — pure smooth 3D bone motion!).
 * When hideAtEnd is true, the final keyframes clamp scale strictly to [0, 0, 0] with linear
 * interpolation so the model never flashes back to frame 0 before entity removal.
 */
function samplePoseMap(
  bones: BedrockBone[],
  durationSec: number,
  sampleCount: number,
  evaluator: (boneName: string, t: number) => BonePose,
  hideAtEnd = false
) {
  const boneTracks: Record<
    string,
    {
      position: Record<string, { post: number[]; lerp_mode: string }>;
      rotation: Record<string, { post: number[]; lerp_mode: string }>;
      scale: Record<string, { post: number[]; lerp_mode: string }>;
    }
  > = {};

  for (const b of bones) {
    boneTracks[b.name] = { position: {}, rotation: {}, scale: {} };
  }

  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const isFinal = hideAtEnd && i === sampleCount;
    const secKey = (t * durationSec).toFixed(3);
    for (const b of bones) {
      const pose = evaluator(b.name, t);
      const pos = pose.position ?? [0, 0, 0];
      const rot = pose.rotation ?? [0, 0, 0];
      const scl = isFinal ? [0, 0, 0] : pose.scale ?? [1, 1, 1];
      const lerpMode = isFinal ? 'linear' : 'catmullrom';
      boneTracks[b.name].position[secKey] = {
        post: toBedrockVec3(pos),
        lerp_mode: lerpMode,
      };
      boneTracks[b.name].rotation[secKey] = {
        post: toBedrockRot(rot),
        lerp_mode: lerpMode,
      };
      boneTracks[b.name].scale[secKey] = {
        post: scl.map(round2),
        lerp_mode: lerpMode,
      };
    }
  }

  // Extra zero-scale hold frame slightly past end to prevent any client extrapolation pop
  if (hideAtEnd) {
    const tailKey = (durationSec + 0.08).toFixed(3);
    for (const b of bones) {
      boneTracks[b.name].scale[tailKey] = {
        post: [0, 0, 0],
        lerp_mode: 'linear',
      };
    }
  }

  return boneTracks;
}

export function buildAnimationJson(
  ability: AbilityDefinition,
  params: AbilityParamsMap[ElementId]
): string {
  const skillDur = Math.max(0.4, params.skill.activeDurationSec);
  const chargeDur = Math.max(0.6, params.ult.castTimeSec);
  const releaseDur = Math.max(0.5, params.ult.activeDurationSec);

  const anim = {
    format_version: '1.8.0',
    animations: {
      [`animation.${ability.id}.skill_active`]: {
        // hold_on_last_frame + final [0,0,0] scale prevents flashing back to t=0 bind pose!
        loop: 'hold_on_last_frame',
        animation_length: round2(skillDur + 0.08),
        bones: samplePoseMap(
          ability.skillBones,
          skillDur,
          10,
          (name, t) => ability.evaluateSkillPose(name, t, 'skill'),
          true
        ),
      },
      [`animation.${ability.id}.ult_charge`]: {
        loop: 'hold_on_last_frame',
        animation_length: round2(chargeDur),
        bones: samplePoseMap(ability.ultBones, chargeDur, 12, (name, t) =>
          ability.evaluateUltPose(name, t, 'ult_charge')
        ),
      },
      [`animation.${ability.id}.ult_release`]: {
        // hold_on_last_frame + final [0,0,0] scale prevents ghost model after cast ends!
        loop: 'hold_on_last_frame',
        animation_length: round2(releaseDur + 0.08),
        bones: samplePoseMap(
          ability.ultBones,
          releaseDur,
          12,
          (name, t) => ability.evaluateUltPose(name, t, 'ult_release'),
          true
        ),
      },
    },
  };

  return JSON.stringify(anim, null, 2);
}

export function buildBehaviorEntityJson(
  entityId: string,
  width: number,
  height: number,
  isUlt: boolean
): string {
  // Note: collision_box matches the preview hitbox width/height cleanly!
  const entity = {
    format_version: '1.20.80',
    'minecraft:entity': {
      description: {
        identifier: entityId,
        is_spawnable: false,
        is_summonable: true,
        is_experimental: false,
        properties: {
          'elemental:phase': {
            type: 'int',
            range: [0, 2],
            default: isUlt ? 1 : 2,
            client_sync: true,
          },
        },
      },
      components: {
        'minecraft:collision_box': {
          width: round2(width),
          height: round2(height),
        },
        'minecraft:physics': {
          has_collision: false,
          has_gravity: false,
        },
        'minecraft:pushable': {
          is_pushable: false,
          is_pushable_by_piston: false,
        },
        'minecraft:damage_sensor': {
          triggers: {
            cause: 'all',
            deals_damage: false,
          },
        },
        'minecraft:type_family': {
          family: ['elemental_vfx', 'inanimate'],
        },
      },
      component_groups: {
        'elemental:despawning': {
          'minecraft:instant_despawn': {},
        },
      },
      events: {
        'elemental:start_charge': {
          set_property: { 'elemental:phase': 1 },
        },
        'elemental:start_release': {
          set_property: { 'elemental:phase': 2 },
        },
        // Instant clean despawn so the VFX entity disappears without flashing its initial pose
        'elemental:despawn': {
          add: {
            component_groups: ['elemental:despawning'],
          },
        },
      },
    },
  };
  return JSON.stringify(entity, null, 2);
}

export function buildClientEntityJson(
  ability: AbilityDefinition,
  isUlt: boolean
): string {
  const id = isUlt ? ability.entityUltId : ability.entitySkillId;
  const geoName = `geometry.elemental_${ability.id}_${isUlt ? 'ult' : 'skill'}`;
  const animShort = isUlt ? 'ult' : 'skill';

  const entity = {
    format_version: '1.10.0',
    'minecraft:client_entity': {
      description: {
        identifier: id,
        materials: {
          default: 'entity_emissive_alpha',
        },
        textures: {
          default: `textures/entity/elemental_${ability.id}`,
        },
        geometry: {
          default: geoName,
        },
        animations: isUlt
          ? {
              charge: `animation.${ability.id}.ult_charge`,
              release: `animation.${ability.id}.ult_release`,
              ctrl: `controller.animation.elemental_${ability.id}_ult`,
            }
          : {
              active: `animation.${ability.id}.skill_active`,
              ctrl: `controller.animation.elemental_${ability.id}_skill`,
            },
        scripts: {
          animate: ['ctrl'],
        },
        render_controllers: [`controller.render.elemental_${ability.id}_${animShort}`],
      },
    },
  };
  return JSON.stringify(entity, null, 2);
}

export function buildAnimationControllerJson(
  ability: AbilityDefinition,
  isUlt: boolean
): string {
  if (isUlt) {
    return JSON.stringify(
      {
        format_version: '1.10.0',
        animation_controllers: {
          [`controller.animation.elemental_${ability.id}_ult`]: {
            initial_state: 'charge',
            states: {
              charge: {
                animations: ['charge'],
                transitions: [
                  { release: "q.property('elemental:phase') == 2" },
                ],
              },
              release: {
                animations: ['release'],
              },
            },
          },
        },
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      format_version: '1.10.0',
      animation_controllers: {
        [`controller.animation.elemental_${ability.id}_skill`]: {
          initial_state: 'active',
          states: {
            active: {
              animations: ['active'],
            },
          },
        },
      },
    },
    null,
    2
  );
}

export function buildRenderControllerJson(
  ability: AbilityDefinition,
  isUlt: boolean
): string {
  const short = isUlt ? 'ult' : 'skill';
  return JSON.stringify(
    {
      format_version: '1.8.0',
      render_controllers: {
        [`controller.render.elemental_${ability.id}_${short}`]: {
          geometry: 'Geometry.default',
          materials: [{ '*': 'Material.default' }],
          textures: ['Texture.default'],
        },
      },
    },
    null,
    2
  );
}

export function buildBehaviorItemJson(
  itemId: string,
  iconName: string,
  displayName: string
): string {
  return JSON.stringify(
    {
      format_version: '1.20.80',
      'minecraft:item': {
        description: {
          identifier: itemId,
          menu_category: {
            category: 'equipment',
          },
        },
        components: {
          'minecraft:max_stack_size': 1,
          'minecraft:icon': iconName,
          'minecraft:display_name': {
            value: displayName,
          },
          'minecraft:hand_equipped': false,
          'minecraft:cooldown': {
            category: iconName,
            duration: 0.5,
          },
        },
      },
    },
    null,
    2
  );
}

/** Generates a Bedrock custom melee sword JSON (signature Avatar 3D role weapon) */
export function buildWeaponItemJson(
  itemId: string,
  iconName: string,
  displayName: string,
  damage: number,
  _swingCooldownSec: number
): string {
  return JSON.stringify(
    {
      format_version: '1.20.80',
      'minecraft:item': {
        description: {
          identifier: itemId,
          menu_category: {
            category: 'equipment',
            group: 'itemGroup.name.sword',
          },
        },
        components: {
          'minecraft:max_stack_size': 1,
          'minecraft:icon': iconName,
          'minecraft:display_name': {
            value: displayName,
          },
          'minecraft:hand_equipped': true,
          'minecraft:damage': Math.max(1, Math.round(damage)),
          'minecraft:enchantable': {
            value: 14,
            slot: 'sword',
          },
          'minecraft:tags': {
            tags: ['minecraft:is_sword'],
          },
          // Same as vanilla swords: attack cleanly in creative without smashing blocks behind targets
          'minecraft:can_destroy_in_creative': false,
        },
      },
    },
    null,
    2
  );
}

/**
 * Generates a Bedrock 1.16.0 attachable 3D weapon geometry (.geo.json) bound to the player's
 * right hand bone (`q.item_slot_to_bone_name(c.item_slot)`). Forward is strictly -Z.
 */
export function buildWeaponGeometryJson(ability: AbilityDefinition): string {
  const geoBones = [
    {
      name: 'rightItem',
      binding: 'q.item_slot_to_bone_name(c.item_slot)',
      pivot: toBedrockVec3([0, 14, 0]),
    },
    ...ability.weaponBones.map((bone) => ({
      name: bone.name,
      parent: bone.parent ?? 'rightItem',
      pivot: toBedrockVec3(bone.pivot),
      cubes: bone.cubes.map((cube) => {
        const [u0, v0, u1, v1] = getRegionUvBounds(cube.region);
        const faceUv = { uv: [u0, v0], uv_size: [u1 - u0, v1 - v0] };
        return {
          origin: toBedrockOrigin(cube.origin, cube.size),
          size: cube.size.map(round2),
          ...(cube.pivot ? { pivot: toBedrockVec3(cube.pivot) } : {}),
          ...(cube.rotation ? { rotation: toBedrockRot(cube.rotation) } : {}),
          uv: {
            north: faceUv,
            east: faceUv,
            south: faceUv,
            west: faceUv,
            up: faceUv,
            down: faceUv,
          },
        };
      }),
    })),
  ];

  return JSON.stringify(
    {
      format_version: '1.16.0',
      'minecraft:geometry': [
        {
          description: {
            identifier: `geometry.elemental_${ability.id}_weapon`,
            texture_width: 64,
            texture_height: 64,
            visible_bounds_width: 4,
            visible_bounds_height: 4,
            visible_bounds_offset: [0, 1.5, 0],
          },
          bones: geoBones,
        },
      ],
    },
    null,
    2
  );
}

/**
 * Generates smooth 3D weapon grip + swing animation (.animation.json) matching the preview
 * wind-up delay (`swingDelaySec`) and unique strike motion for each of the 5 role weapons.
 */
export function buildWeaponAnimationJson(
  ability: AbilityDefinition,
  params: AbilityParamsMap[ElementId]
): string {
  const swingDur = round2(Math.max(0.45, params.weaponSwingDelaySec + 0.45));

  // Sample this character's UNIQUE first-person weapon swing (whip / crescent / slam / spin / thrust!)
  const fpPos: Record<string, { post: number[]; lerp_mode: string }> = {};
  const fpRot: Record<string, { post: number[]; lerp_mode: string }> = {};
  const sampleCount = 12;
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const key = (t * swingDur).toFixed(3);
    const pose = ability.evaluateWeaponFirstPersonPose(t);
    fpPos[key] = { post: toBedrockVec3(pose.position), lerp_mode: 'catmullrom' };
    fpRot[key] = { post: toBedrockRot(pose.rotation), lerp_mode: 'catmullrom' };
  }

  return JSON.stringify(
    {
      format_version: '1.8.0',
      animations: {
        // Third-person grip (opponents & F5 view):
        // Applied to child bone `weapon_root` so `rightItem` stays completely free for Bedrock's native swing!
        // In Bedrock, positive +X tilts an upright (+Y) blade FORWARD toward -Z (ahead of the player).
        [`animation.${ability.id}_weapon.third_person`]: {
          loop: true,
          bones: {
            weapon_root: {
              position: [0, -1, 0],
              rotation: [72, 0, 0],
              scale: [0.62, 0.62, 0.62],
            },
          },
        },
        // First-person grip (your own screen!):
        // Applied to `weapon_root` (not `rightItem`) so first-person left-click arm swings are never frozen!
        [`animation.${ability.id}_weapon.first_person`]: {
          loop: true,
          bones: {
            weapon_root: {
              position: [4, -1, -7],
              rotation: [58, -18, -12],
              scale: [0.46, 0.46, 0.46],
            },
          },
        },
        // Third-person articulated swing (unique per element!)
        [`animation.${ability.id}_weapon.swing_tp`]: {
          loop: false,
          animation_length: swingDur,
          bones: samplePoseMap(
            ability.weaponBones,
            swingDur,
            12,
            (name, t) => ability.evaluateWeaponPose(name, t)
          ),
        },
        // First-person unique slash choreography across your own camera view!
        [`animation.${ability.id}_weapon.swing_fp`]: {
          loop: false,
          animation_length: swingDur,
          bones: {
            weapon_root: {
              position: fpPos,
              rotation: fpRot,
            },
          },
        },
      },
    },
    null,
    2
  );
}

export function buildWeaponAnimationControllerJson(ability: AbilityDefinition): string {
  return JSON.stringify(
    {
      format_version: '1.10.0',
      animation_controllers: {
        [`controller.animation.elemental_${ability.id}_weapon`]: {
          initial_state: 'default',
          states: {
            default: {
              // Keep grip transforms active while vanilla Bedrock handles 1P/3P left-click sword swings cleanly
              animations: [
                { third_person: '!c.is_first_person' },
                { first_person: 'c.is_first_person' },
              ],
            },
          },
        },
      },
    },
    null,
    2
  );
}

/**
 * Generates vanilla-compatible player body animations (`animations/elemental_player.animation.json`)
 * played via `player.playAnimation(...)` on every weapon swing, skill, ult charge, and ult release!
 */
export function buildPlayerAnimationsJson(paramsMap: AbilityParamsMap): string {
  const animations: Record<string, unknown> = {};

  const sampleCasterTrack = (
    ability: AbilityDefinition,
    phase: 'skill' | 'ult_charge' | 'ult_release',
    durationSec: number,
    sampleCount = 8
  ) => {
    const bodyRot: Record<string, { post: number[]; lerp_mode: string }> = {};
    const leftArmRot: Record<string, { post: number[]; lerp_mode: string }> = {};
    const rightArmRot: Record<string, { post: number[]; lerp_mode: string }> = {};

    for (let i = 0; i <= sampleCount; i++) {
      const t = i / sampleCount;
      const key = (t * durationSec).toFixed(3);
      const pose = ability.evaluateCasterPose(phase, t);
      bodyRot[key] = {
        post: toBedrockRot([pose.torsoLean, 0, 0]),
        lerp_mode: 'catmullrom',
      };
      leftArmRot[key] = {
        post: toBedrockRot(pose.leftArm),
        lerp_mode: 'catmullrom',
      };
      rightArmRot[key] = {
        post: toBedrockRot(pose.rightArm),
        lerp_mode: 'catmullrom',
      };
    }

    return {
      loop: false,
      animation_length: round2(durationSec),
      bones: {
        body: { rotation: bodyRot },
        leftArm: { rotation: leftArmRot },
        rightArm: { rotation: rightArmRot },
      },
    };
  };

  for (const ab of ABILITIES) {
    const p = paramsMap[ab.id];
    const skillDur = Math.max(0.45, p.skill.activeDurationSec);
    const chargeDur = Math.max(0.6, p.ult.castTimeSec);
    const releaseDur = Math.max(0.55, p.ult.activeDurationSec);
    const swingDur = Math.max(0.45, p.weaponSwingDelaySec + 0.45);

    animations[`animation.elemental_player.${ab.id}_skill`] = sampleCasterTrack(
      ab,
      'skill',
      skillDur
    );
    animations[`animation.elemental_player.${ab.id}_ult_charge`] = sampleCasterTrack(
      ab,
      'ult_charge',
      chargeDur
    );
    animations[`animation.elemental_player.${ab.id}_ult_release`] = sampleCasterTrack(
      ab,
      'ult_release',
      releaseDur
    );

    // Unique player body & arm choreography matching this element's martial weapon style!
    const bodySwing: Record<string, { post: number[]; lerp_mode: string }> = {};
    const rightArmSwing: Record<string, { post: number[]; lerp_mode: string }> = {};
    const leftArmSwing: Record<string, { post: number[]; lerp_mode: string }> = {};

    const swingSamples = 12;
    for (let i = 0; i <= swingSamples; i++) {
      const t = i / swingSamples;
      const key = (t * swingDur).toFixed(3);
      const pose = ab.evaluateWeaponCasterPose(t);
      bodySwing[key] = { post: toBedrockRot(pose.body), lerp_mode: 'catmullrom' };
      rightArmSwing[key] = { post: toBedrockRot(pose.rightArm), lerp_mode: 'catmullrom' };
      leftArmSwing[key] = { post: toBedrockRot(pose.leftArm), lerp_mode: 'catmullrom' };
    }

    animations[`animation.elemental_player.${ab.id}_weapon_swing`] = {
      loop: false,
      animation_length: round2(swingDur),
      bones: {
        body: { rotation: bodySwing },
        leftArm: { rotation: leftArmSwing },
        rightArm: { rotation: rightArmSwing },
      },
    };
  }

  return JSON.stringify(
    {
      format_version: '1.8.0',
      animations,
    },
    null,
    2
  );
}

export function buildWeaponRenderControllerJson(ability: AbilityDefinition): string {
  return JSON.stringify(
    {
      format_version: '1.8.0',
      render_controllers: {
        [`controller.render.elemental_${ability.id}_weapon`]: {
          geometry: 'Geometry.default',
          materials: [{ '*': 'Material.default' }],
          textures: ['Texture.default'],
        },
      },
    },
    null,
    2
  );
}

/** Links the custom Bedrock weapon item to its 3D attachable model & vanilla-compatible grip pose */
export function buildWeaponAttachableJson(ability: AbilityDefinition): string {
  return JSON.stringify(
    {
      format_version: '1.10.0',
      'minecraft:attachable': {
        description: {
          identifier: ability.weapon.itemId,
          materials: {
            default: 'entity_emissive_alpha',
          },
          textures: {
            default: `textures/entity/elemental_${ability.id}`,
          },
          geometry: {
            default: `geometry.elemental_${ability.id}_weapon`,
          },
          animations: {
            third_person: `animation.${ability.id}_weapon.third_person`,
            first_person: `animation.${ability.id}_weapon.first_person`,
          },
          scripts: {
            // Directly apply grip pose without blocking or overriding Bedrock's native left-click swing
            animate: [
              { third_person: '!c.is_first_person' },
              { first_person: 'c.is_first_person' },
            ],
          },
          render_controllers: [`controller.render.elemental_${ability.id}_weapon`],
        },
      },
    },
    null,
    2
  );
}

/**
 * Generates the heavily Japanese-commented Script API file (`scripts/main.js`)
 * where EVERY hitbox, cooldown, cast time, damage, and knockback directly reflects
 * the user's live configuration AND matches the 3D models 1-to-1!
 */
export function buildMainScriptJs(paramsMap: AbilityParamsMap): string {
  const roleEntries = ABILITIES.map((ab) => {
    const p = paramsMap[ab.id];
    const hpBoostAmp = Math.max(0, Math.round(p.bonusHpHearts / 2) - 1);
    return `  // 【${ab.styleJa}】コマンド: /tag @s add ${ab.roleTag}
  "${ab.roleTag}": {
    element: "${ab.id}",
    label: "${ab.styleJa}",
    nameJa: "${ab.nameJa}",
    bonusHpHearts: ${p.bonusHpHearts},          // 増加する最大ハート数（${p.bonusHpHearts * 2} HP分）
    healthBoostAmplifier: ${p.bonusHpHearts > 0 ? hpBoostAmp : -1}, // health_boostの強さ（-1なら無効）
    weaponId: "${ab.weapon.itemId}",            // 自動配布される専用3D武器ID
    weaponName: "${ab.weapon.nameJa}",
    weaponDamage: ${p.weaponDamage},            // 専用武器のダメージ
    weaponSwingDelaySec: ${p.weaponSwingDelaySec},       // 振りかぶり待機時間（秒）
    weaponSwingCooldownSec: ${p.weaponSwingCooldownSec}, // 次の攻撃までの間隔（秒）
    weaponOnHitEffect: "${ab.weapon.onHitEffectId ?? ''}",
    weaponOnHitSec: ${ab.weapon.onHitDurationSec ?? 0},
    weaponOnHitAmp: ${ab.weapon.onHitAmplifier ?? 0},
    weaponOnHitKnockback: ${ab.weapon.onHitKnockback ?? 0},
    skillId: "${ab.itemSkillId}",               // 自動配布される通常スキル巻物ID
    skillName: "${ab.skill.nameJa}",
    ultId: "${ab.itemUltId}",                   // 自動配布されるウルト奥義巻物ID
    ultName: "${ab.ult.nameJa}"
  }`;
  }).join(',\n\n');

  const configEntries = ABILITIES.map((ab) => {
    const p = paramsMap[ab.id];
    return `  // ------------------------------------------------------------------------
  // 【${ab.styleJa}】${ab.nameJa}（${ab.avatarMotifJa}）
  // ------------------------------------------------------------------------
  "${ab.itemSkillId}": {
    element: "${ab.id}",
    displayName: "${ab.skill.nameJa}",       // 画面に表示される技名
    isUlt: false,                            // 通常スキル
    entityId: "${ab.entitySkillId}",         // 召喚する3DモデルエンティティID
    damage: ${p.skill.damage},               // 与えるダメージ（2 = ハート1個）
    cooldownSec: ${p.skill.cooldownSec},     // 再使用までの待ち時間（秒）
    castTimeSec: ${p.skill.castTimeSec},     // 発動前の待機・構え時間（秒）
    activeDurationSec: ${p.skill.activeDurationSec}, // 攻撃モデルの再生時間（秒）
    travelDistance: ${p.skill.travelDistance},       // 前方へ進む距離（ブロック）
    knockbackH: ${p.skill.knockbackHorizontal},      // 横方向の吹っ飛び強さ
    knockbackV: ${p.skill.knockbackVertical},        // 上方向の打ち上げ強さ
    effectId: "${ab.skill.effectId ?? ''}",          // 付与する状態異常（空なら無し）
    effectDurationSec: ${ab.skill.effectDurationSec ?? 0},
    effectAmplifier: ${ab.skill.effectAmplifier ?? 0},
    particleId: "${ab.skill.particleId}",            // 補助パーティクル（最小限のみ）
    particleCount: ${ab.skill.particleCount},        // 1回の発生個数
    // ▼ 発動した自分自身への反動（画面揺れ＆鈍足）
    selfShakeIntensity: ${p.skill.selfShakeIntensity},     // 画面揺れの強さ（0で無効）
    selfShakeDurationSec: ${p.skill.selfShakeDurationSec}, // 画面揺れの長さ（秒）
    selfSlowDurationSec: ${p.skill.selfSlowDurationSec},   // 自分に掛かる鈍足の秒数（0で無効）
    selfSlowAmplifier: ${p.skill.selfSlowAmplifier},       // 鈍足レベル（0=I, 1=II, 2=III...）
    followCasterDuringCharge: false,                       // 通常スキルはその場から発射
    chargeOffsetForward: 0,
    // ▼ 3Dモデルと1:1で一致する当たり判定サイズ（単位：ブロック）
    hitbox: {
      width: ${p.skill.hitboxWidth},
      height: ${p.skill.hitboxHeight},
      depth: ${p.skill.hitboxDepth},
      offsetForward: ${ab.skill.hitbox.offsetForward},
      centerY: ${ab.skill.hitbox.centerY}
    }
  },
  "${ab.itemUltId}": {
    element: "${ab.id}",
    displayName: "${ab.ult.nameJa}",         // ウルト名
    isUlt: true,                             // ウルト（待機モーションあり）
    entityId: "${ab.entityUltId}",           // 召喚するウルト3DモデルID
    damage: ${p.ult.damage},                 // 与えるダメージ（大技）
    cooldownSec: ${p.ult.cooldownSec},       // クールタイム（秒）
    castTimeSec: ${p.ult.castTimeSec},       // 発動前の待機モーション時間（秒）★相手が見て避けられる時間
    activeDurationSec: ${p.ult.activeDurationSec}, // 攻撃の持続・アニメ時間（秒）
    travelDistance: ${p.ult.travelDistance},       // 前進距離（ブロック）
    knockbackH: ${p.ult.knockbackHorizontal},      // 横吹っ飛び
    knockbackV: ${p.ult.knockbackVertical},        // 打ち上げ
    effectId: "${ab.ult.effectId ?? ''}",
    effectDurationSec: ${ab.ult.effectDurationSec ?? 0},
    effectAmplifier: ${ab.ult.effectAmplifier ?? 0},
    particleId: "${ab.ult.particleId}",
    particleCount: ${ab.ult.particleCount},
    // ▼ ウルト発動時の自分自身への反動（画面揺れ＆重い鈍足）
    selfShakeIntensity: ${p.ult.selfShakeIntensity},
    selfShakeDurationSec: ${p.ult.selfShakeDurationSec},
    selfSlowDurationSec: ${p.ult.selfSlowDurationSec},
    selfSlowAmplifier: ${p.ult.selfSlowAmplifier},
    // ▼ 待機モーション中に術者へ追従するか（falseなら最初から前方に離れて出現！）
    followCasterDuringCharge: ${p.ultFollowCaster},
    chargeOffsetForward: ${p.ultFollowCaster ? 0 : p.ultChargeOffsetForward},
    // ▼ ウルトの3Dモデルと完全一致する当たり判定（ブロック）
    hitbox: {
      width: ${p.ult.hitboxWidth},
      height: ${p.ult.hitboxHeight},
      depth: ${p.ult.hitboxDepth},
      offsetForward: ${ab.ult.hitbox.offsetForward},
      centerY: ${ab.ult.hitbox.centerY}
    }
  }`;
  }).join(',\n\n');

  return `// ============================================================================
// Elemental Craft PvP - メインスクリプト (Minecraft Bedrock Script API)
// ============================================================================
// 【役職(tag)の使い方】
// チャット欄で以下のようにタグを付けると、専用武器・スキル・ウルトが自動配布され、
// 最大HPが増加し、画面下（アクションバー）にクールタイムが常時表示されます！
${ABILITIES.map((ab) => `//   /tag @s add ${ab.roleTag.padEnd(10)} → ${ab.styleJa}・${ab.nameJa}`).join('\n')}
//
// 【改造のヒント】
// 下の ROLE_CONFIG と ABILITY_CONFIG の数字を書き換えるだけで、
// 威力・画面揺れ・自分への鈍足・増加HP・クールタイムを自由に変更できます！
// ============================================================================

import { world, system, ItemStack } from "@minecraft/server";

// ▼ 役職(tag)ごとの自動配布・HP増加設定
const ROLE_CONFIG = {
${roleEntries}
};

// ▼ 全${ABILITIES.length}属性・合計${ABILITIES.length * 2}技の設定テーブル（ここを書き換えて改造してください）
const ABILITY_CONFIG = {
${configEntries}
};

// 全役職アイテムID集合（役職切り替え時の古いアイテム回収用）＆専用武器→技マップ
const ALL_ROLE_ITEM_IDS = new Set();
const WEAPON_SKILL_MAP = {};
for (const role of Object.values(ROLE_CONFIG)) {
  ALL_ROLE_ITEM_IDS.add(role.weaponId);
  ALL_ROLE_ITEM_IDS.add(role.skillId);
  ALL_ROLE_ITEM_IDS.add(role.ultId);
  WEAPON_SKILL_MAP[role.weaponId] = {
    skillId: role.skillId,
    ultId: role.ultId,
  };
}

// プレイヤーごとのクールタイム記録 { "playerId:itemId": 解禁時刻(ms) }
const cooldownMap = new Map();

// 専用武器の命中追加効果間隔記録 { playerId: 次に効果が入る時刻(ms) }
const weaponOnHitCooldownMap = new Map();

// 現在チャージ中（ウルト待機モーション中）のプレイヤーID集合
const castingPlayers = new Set();

// 前回確認した役職タグ記録 { playerId: roleTag }（役職変更時のみHP全回復＆装備入れ替え）
const activeRoleMap = new Map();

/**
 * プレイヤーが現在持つ役職タグを返します（複数ある場合は先に見つかった1つ）
 */
function getPlayerRoleTag(player) {
  for (const tag of Object.keys(ROLE_CONFIG)) {
    if (player.hasTag(tag)) return tag;
  }
  return null;
}

/**
 * インベントリ内に指定アイテムがあるか確認し、なければ自動配布します
 */
function ensurePlayerItem(player, itemId) {
  const invComp = player.getComponent("minecraft:inventory");
  if (!invComp || !invComp.container) return;
  const container = invComp.container;
  for (let i = 0; i < container.size; i++) {
    const slot = container.getItem(i);
    if (slot && slot.typeId === itemId) return; // 既に持っている
  }
  try {
    container.addItem(new ItemStack(itemId, 1));
  } catch {
    // 満杯なら足元へドロップさせずスキップ
  }
}

/**
 * 現在の役職以外の専用武器・巻物をインベントリから整理します
 */
function stripOtherRoleItems(player, allowedIds) {
  const invComp = player.getComponent("minecraft:inventory");
  if (!invComp || !invComp.container) return;
  const container = invComp.container;
  for (let i = 0; i < container.size; i++) {
    const slot = container.getItem(i);
    if (slot && ALL_ROLE_ITEM_IDS.has(slot.typeId) && !allowedIds.has(slot.typeId)) {
      container.setItem(i, undefined);
    }
  }
}

/**
 * 自分自身の画面揺れと鈍足（技の反動・硬直）を適用します
 */
function applySelfCastFeedback(player, cfg, isReleasePhase) {
  // カメラ揺れ（ウルトは待機開始時と発射時の両方で軽く揺らして迫力アップ）
  if (cfg.selfShakeIntensity > 0 && cfg.selfShakeDurationSec > 0) {
    const intensity = isReleasePhase
      ? cfg.selfShakeIntensity
      : Math.max(0.12, cfg.selfShakeIntensity * 0.45);
    const dur = isReleasePhase
      ? cfg.selfShakeDurationSec
      : Math.max(0.2, Math.min(0.45, cfg.selfShakeDurationSec));
    try {
      player
        .runCommandAsync(
          "camerashake add @s " + intensity.toFixed(2) + " " + dur.toFixed(2) + " positional"
        )
        .catch(() => {});
    } catch {
      // camerashake未許可環境でも処理を止めない
    }
  }

  // 自分への鈍足効果（技の溜め・反動を体感しやすくする）
  if (!isReleasePhase && cfg.selfSlowDurationSec > 0) {
    try {
      player.addEffect("slowness", Math.max(1, Math.round(cfg.selfSlowDurationSec * 20)), {
        amplifier: Math.max(0, cfg.selfSlowAmplifier),
        showParticles: false,
      });
    } catch {
      // エフェクト失敗時は無視
    }
  }
}

/**
 * 役職タグの残りクールタイムをわかりやすい文字列に整形します
 */
function formatCooldownLabel(playerId, itemId, label) {
  const readyAt = cooldownMap.get(playerId + ":" + itemId) ?? 0;
  const remainMs = readyAt - Date.now();
  if (remainMs <= 0) {
    return "§a" + label + ":OK";
  }
  return "§c" + label + ":" + (remainMs / 1000).toFixed(1) + "s";
}

// ============================================================================
// ★ 定期処理：tag監視・装備自動配布・最大HP増加・クールタイムHUD表示
// ============================================================================
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    if (!player.isValid()) continue;

    const roleTag = getPlayerRoleTag(player);
    const prevTag = activeRoleMap.get(player.id) ?? null;

    if (!roleTag) {
      // タグが外れたらHPブーストを解除して記録クリア
      if (prevTag !== null) {
        activeRoleMap.delete(player.id);
        stripOtherRoleItems(player, new Set());
        try {
          player.removeEffect("health_boost");
        } catch {
          // 無視
        }
      }
      continue;
    }

    const role = ROLE_CONFIG[roleTag];
    const allowed = new Set([role.weaponId, role.skillId, role.ultId]);

    // 1) 役職が新しく付いた / 切り替わった時の初期化
    if (prevTag !== roleTag) {
      activeRoleMap.set(player.id, roleTag);
      stripOtherRoleItems(player, allowed);
      ensurePlayerItem(player, role.weaponId);
      ensurePlayerItem(player, role.skillId);
      ensurePlayerItem(player, role.ultId);
      if (role.healthBoostAmplifier >= 0) {
        try {
          player.addEffect("health_boost", 20 * 60 * 10, {
            amplifier: role.healthBoostAmplifier,
            showParticles: false,
          });
          player.addEffect("instant_health", 1, {
            amplifier: 5,
            showParticles: false,
          });
        } catch {
          // 無視
        }
      }
      player.onScreenDisplay.setActionBar(
        "§e§l【" + role.label + "・" + role.nameJa + "】装備配布 ＆ HP+" + role.bonusHpHearts * 2
      );
      continue;
    }

    // 2) 常時：欠けている専用装備の補充＆HPブースト維持
    stripOtherRoleItems(player, allowed);
    ensurePlayerItem(player, role.weaponId);
    ensurePlayerItem(player, role.skillId);
    ensurePlayerItem(player, role.ultId);
    if (role.healthBoostAmplifier >= 0) {
      const existing = player.getEffect("health_boost");
      if (!existing || existing.duration < 200) {
        try {
          player.addEffect("health_boost", 20 * 60 * 10, {
            amplifier: role.healthBoostAmplifier,
            showParticles: false,
          });
        } catch {
          // 無視
        }
      }
    }

    // 3) 詠唱中でなければアクションバーにスキル＆ウルトのクールタイムを常時表示！
    if (!castingPlayers.has(player.id)) {
      const skillText = formatCooldownLabel(player.id, role.skillId, "スキル");
      const ultText = formatCooldownLabel(player.id, role.ultId, "奥義");
      player.onScreenDisplay.setActionBar(
        "§f[" + role.label + "] §7HP+" + role.bonusHpHearts * 2 + "  |  " + skillText + "  §7|  " + ultText
      );
    }
  }
}, 5); // 0.25秒ごとに更新（滑らか＆軽量）

// リスポーン時にもHP増加＆回復を掛け直し、万が一残ったジャンプ禁止も解除する
world.afterEvents.playerSpawn.subscribe((ev) => {
  const player = ev.player;
  if (!player || !player.isValid()) return;
  lockPlayerJump(player, false, 0);
  const roleTag = getPlayerRoleTag(player);
  if (!roleTag) return;
  const role = ROLE_CONFIG[roleTag];
  activeRoleMap.delete(player.id); // 次ティックで再付与＆全回復
  ensurePlayerItem(player, role.weaponId);
  ensurePlayerItem(player, role.skillId);
  ensurePlayerItem(player, role.ultId);
});

/**
 * プレイヤー自身の全身アニメーションを専用コントローラで再生します
 * （自分・相手のどちらから見ても確実に腕や体が動くように分離！）
 */
function playPlayerAnim(player, animName, blendOut = 0.12) {
  if (!player || !player.isValid()) return;
  try {
    player.playAnimation(animName, {
      blendOutTime: blendOut,
      controller: "controller.animation.elemental_action",
    });
    return;
  } catch {
    // 非対応環境ではplayanimationコマンドへフォールバック
  }
  try {
    player
      .runCommandAsync(
        'playanimation @s ' +
          animName +
          ' default ' +
          blendOut.toFixed(2) +
          ' "" controller.animation.elemental_action'
      )
      .catch(() => {});
  } catch {
    // 無視
  }
}

/**
 * スキル・ウルト発動中のジャンプだけを完全に無効化／解除します
 * ※ジャンプ力上昇(jump_boost)は一切使わず、公式の inputpermission で制御します！
 */
function lockPlayerJump(player, locked, _maxTicks = 40) {
  if (!player || !player.isValid()) return;
  try {
    if (
      player.inputPermissions &&
      typeof player.inputPermissions.setPermissionCategory === "function"
    ) {
      player.inputPermissions.setPermissionCategory("Jump", !locked);
    }
  } catch {
    // 古いバージョンではコマンドにフォールバック
  }
  try {
    player
      .runCommandAsync(
        "inputpermission set @s jump " + (locked ? "disabled" : "enabled")
      )
      .catch(() => {});
  } catch {
    // 無視
  }
  // 安全策：以前付いてしまったjump_boostがあれば念のため除去
  if (locked) {
    try {
      player.removeEffect("jump_boost");
    } catch {
      // 無視
    }
  }
}

// 専用武器での通常攻撃（左クリック）時に追加効果を発動
// ※腕を振るアニメーションや基本ダメージはマイクラ標準の通常攻撃をそのまま使うため、
//   一人称・三人称・空振り・モブ攻撃・ブロック叩きのすべてで通常武器どおり快適に振れます！
world.afterEvents.entityHitEntity.subscribe((ev) => {
  const attacker = ev.damagingEntity;
  const target = ev.hitEntity;
  if (!attacker || attacker.typeId !== "minecraft:player" || !target || !target.isValid()) return;

  const invComp = attacker.getComponent("minecraft:inventory");
  if (!invComp || !invComp.container) return;
  const held = invComp.container.getItem(attacker.selectedSlotIndex);
  if (!held) return;

  for (const role of Object.values(ROLE_CONFIG)) {
    if (held.typeId !== role.weaponId) continue;

    // 連打防止：追加効果のみ間隔を管理（左クリックの通常攻撃＆ダメージは毎回そのまま通る）
    const now = Date.now();
    const readyAt = weaponOnHitCooldownMap.get(attacker.id) ?? 0;
    if (now < readyAt) {
      break;
    }
    weaponOnHitCooldownMap.set(attacker.id, now + role.weaponSwingCooldownSec * 1000);

    applyWeaponOnHitEffects(attacker, target, role);
    break;
  }
});

/**
 * 専用武器の命中時効果（状態異常・ノックバック・軽い手応えの画面揺れ）を適用
 */
function applyWeaponOnHitEffects(attacker, target, role) {
  if (role.weaponOnHitEffect && role.weaponOnHitSec > 0) {
    const effectTarget =
      role.weaponOnHitEffect === "speed" ||
      role.weaponOnHitEffect === "resistance" ||
      role.weaponOnHitEffect === "jump_boost"
        ? attacker
        : target;
    try {
      effectTarget.addEffect(role.weaponOnHitEffect, role.weaponOnHitSec * 20, {
        amplifier: role.weaponOnHitAmp,
        showParticles: false,
      });
    } catch {
      // 無視
    }
  }

  if (role.weaponOnHitKnockback > 0) {
    const fwd = getFlatForwardVector(attacker.getViewDirection());
    try {
      target.applyKnockback(fwd.x, fwd.z, role.weaponOnHitKnockback, 0.25);
    } catch {
      // 無視
    }
  }

  try {
    attacker.runCommandAsync("camerashake add @s 0.12 0.18 positional").catch(() => {});
  } catch {
    // 無視
  }
}

/**
 * プレイヤーの水平向き（yaw角度）から正面ベクトル・右ベクトル・Bedrock用yawを正確に算出します
 * ※真上・真下を向いていても正面方向が崩れません！
 */
function getPlayerForwardAndYaw(player) {
  let yawDeg = 0;
  try {
    const rot = player.getRotation();
    if (rot && typeof rot.y === "number" && Number.isFinite(rot.y)) {
      yawDeg = rot.y;
    }
  } catch {
    // 非対応環境では視線ベクトルへフォールバック
    const v = player.getViewDirection();
    yawDeg = (Math.atan2(-v.x, v.z) * 180) / Math.PI;
  }
  const yawRad = (yawDeg * Math.PI) / 180;
  const forward = { x: -Math.sin(yawRad), y: 0, z: Math.cos(yawRad) };
  const right = { x: -forward.z, y: 0, z: forward.x };
  return { yawDeg, forward, right };
}

/**
 * 水平方向（XZ平面）の単位ベクトルを計算します
 */
function getFlatForwardVector(viewDir) {
  const len = Math.hypot(viewDir.x, viewDir.z) || 1;
  return { x: viewDir.x / len, y: 0, z: viewDir.z / len };
}

/**
 * 3Dモデルエンティティの位置と水平向き（-Z正面）を確実に揃えます
 */
function alignVfxEntity(entity, loc, yawDeg) {
  if (!entity || !entity.isValid()) return;
  try {
    entity.teleport(loc, { rotation: { x: 0, y: yawDeg } });
  } catch {
    try {
      const rad = (yawDeg * Math.PI) / 180;
      entity.teleport(loc, {
        facingLocation: {
          x: loc.x - Math.sin(rad) * 10,
          y: loc.y,
          z: loc.z + Math.cos(rad) * 10,
        },
      });
    } catch {
      // 無視
    }
  }
  try {
    entity.setRotation({ x: 0, y: yawDeg });
  } catch {
    // 無視
  }
}

/**
 * 3Dモデルの実際の見た目と同じ「回転付きボックス（OBB）」で
 * ターゲットが当たり判定の中に入っているか厳密に判定します
 *
 * @param {object} targetPos ターゲットの中心座標
 * @param {object} boxCenter 3Dモデルの現在の中心座標
 * @param {object} forward   技が進む正面方向の単位ベクトル
 * @param {object} right     技の右方向の単位ベクトル
 * @param {object} hitbox    { width, height, depth }（単位：ブロック）
 * @returns {boolean}        当たっていれば true
 */
function isInsideOrientedHitbox(targetPos, boxCenter, forward, right, hitbox) {
  const dx = targetPos.x - boxCenter.x;
  const dy = targetPos.y - boxCenter.y;
  const dz = targetPos.z - boxCenter.z;

  // ローカル座標（左右 / 上下 / 前後）へ射影
  const localX = dx * right.x + dz * right.z;
  const localY = dy;
  const localZ = dx * forward.x + dz * forward.z;

  // プレイヤー本体の太さ（半径約0.35ブロック）を考慮した厳密チェック
  const halfW = hitbox.width * 0.5 + 0.3;
  const halfH = hitbox.height * 0.5 + 0.6;
  const halfD = hitbox.depth * 0.5 + 0.3;

  return (
    Math.abs(localX) <= halfW &&
    Math.abs(localY) <= halfH &&
    Math.abs(localZ) <= halfD
  );
}

/**
 * イージング関数（急激すぎず、目で追える滑らかな動きにする）
 */
function easeOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

/**
 * 技アイテムを使用したときのメイン処理
 */
world.afterEvents.itemUse.subscribe((ev) => {
  const player = ev.source;
  const item = ev.itemStack;
  if (!player || player.typeId !== "minecraft:player" || !item) return;

  // 専用武器を右クリック → スキル発動（スニークしながら右クリック → 奥義発動）
  // ※左クリックは通常どおり剣の近接攻撃＆追加効果が入ります！
  let targetItemId = item.typeId;
  const weaponMapping = WEAPON_SKILL_MAP[item.typeId];
  if (weaponMapping) {
    targetItemId = player.isSneaking ? weaponMapping.ultId : weaponMapping.skillId;
  }

  const cfg = ABILITY_CONFIG[targetItemId];
  if (!cfg) return; // このアドオンの技アイテムでなければ無視

  // 1) すでにウルト待機モーション中なら二重発動を防ぐ
  if (castingPlayers.has(player.id)) {
    player.onScreenDisplay.setActionBar("§e技を詠唱中です…");
    return;
  }

  // 2) クールタイムチェック（巻物と武器の右クリックで同じクールタイムを共有）
  const now = Date.now();
  const cdKey = player.id + ":" + targetItemId;
  const readyAt = cooldownMap.get(cdKey) ?? 0;
  if (now < readyAt) {
    const remain = ((readyAt - now) / 1000).toFixed(1);
    player.onScreenDisplay.setActionBar("§7[" + cfg.displayName + "] クールタイム中: " + remain + "秒");
    return;
  }

  // クールタイム開始
  cooldownMap.set(cdKey, now + cfg.cooldownSec * 1000);

  // 発動時の基準座標・プレイヤーの正確な水平向き（yaw）を取得
  let origin = {
    x: player.location.x,
    y: player.location.y,
    z: player.location.z,
  };
  let aim = getPlayerForwardAndYaw(player);
  let yawDeg = aim.yawDeg;
  let forward = aim.forward;
  let right = aim.right;

  // 紫電の槍など「最初から離れて出るウルト」は、待機中も術者の前方に固定出現させる
  const detachedStart = cfg.isUlt && !cfg.followCasterDuringCharge && cfg.chargeOffsetForward > 0;
  if (detachedStart) {
    origin = {
      x: origin.x + forward.x * cfg.chargeOffsetForward,
      y: origin.y,
      z: origin.z + forward.z * cfg.chargeOffsetForward,
    };
  }

  // 3) 3Dモデルエンティティを召喚し、正確なyawで「正面(-Z)」を自分の向きへ固定！
  const dim = player.dimension;
  const vfxEntity = dim.spawnEntity(cfg.entityId, {
    x: origin.x,
    y: origin.y,
    z: origin.z,
  });
  alignVfxEntity(vfxEntity, origin, yawDeg);

  const chargeTicks = Math.max(1, Math.round(cfg.castTimeSec * 20));
  const activeTicks = Math.max(1, Math.round(cfg.activeDurationSec * 20));

  // スキル・ウルト発動中はジャンプだけを無効化（安全タイマー付きで必ず解除！）
  lockPlayerJump(player, true, chargeTicks + activeTicks + 6);
  system.runTimeout(() => {
    if (player.isValid() && !castingPlayers.has(player.id)) {
      lockPlayerJump(player, false, 0);
    }
  }, chargeTicks + activeTicks + 8);

  // 発動時の自分自身への反動（画面揺れ＆鈍足）を即適用！
  applySelfCastFeedback(player, cfg, false);

  // 自分自身の体術アニメーションを再生！
  if (cfg.isUlt) {
    castingPlayers.add(player.id);
    playPlayerAnim(player, "animation.elemental_player." + cfg.element + "_ult_charge", 0.14);
    vfxEntity.triggerEvent("elemental:start_charge");
    player.onScreenDisplay.setActionBar("§6§l≪ " + cfg.displayName + " ≫ §e発動準備中…");
  } else {
    playPlayerAnim(player, "animation.elemental_player." + cfg.element + "_skill", 0.14);
  }

  let tick = 0;

  // 同じ1回の発動で同じ相手に連続多段ヒットしないための記録
  const hitEntityIds = new Set();

  // 4) 毎ティック(0.05秒ごと)の進行ループ
  const runId = system.runInterval(() => {
    tick++;

    // スポーン直後の1ティック目にも向きを再同期して、一瞬南を向くクライアントズレを防止
    if (tick === 1 && vfxEntity.isValid()) {
      alignVfxEntity(vfxEntity, origin, yawDeg);
    }

    // --- フェーズA: 待機モーション中（当たり判定はまだ発生しない） ---
    if (tick <= chargeTicks) {
      if (vfxEntity.isValid() && player.isValid() && cfg.followCasterDuringCharge) {
        // 追従型のウルト（火・水・風・血潮など）のみ待機中に術者へついてくる
        const pLoc = player.location;
        const pAim = getPlayerForwardAndYaw(player);
        alignVfxEntity(vfxEntity, { x: pLoc.x, y: pLoc.y, z: pLoc.z }, pAim.yawDeg);
      }
      // 待機完了の瞬間に攻撃フェーズへ切り替え（追従型ならこの瞬間に離れて発射！）
      if (tick === chargeTicks) {
        castingPlayers.delete(player.id);
        if (player.isValid()) {
          if (cfg.followCasterDuringCharge) {
            origin = {
              x: player.location.x,
              y: player.location.y,
              z: player.location.z,
            };
            aim = getPlayerForwardAndYaw(player);
            yawDeg = aim.yawDeg;
            forward = aim.forward;
            right = aim.right;
          }
          // 発射時の自分自身の体術モーション＆強い画面揺れ！
          if (cfg.isUlt) {
            playPlayerAnim(player, "animation.elemental_player." + cfg.element + "_ult_release", 0.16);
          }
          applySelfCastFeedback(player, cfg, true);
        }
        if (vfxEntity.isValid()) {
          alignVfxEntity(vfxEntity, origin, yawDeg);
          // 最小限の補助パーティクルのみ発生
          if (cfg.particleId && cfg.particleCount > 0) {
            for (let i = 0; i < cfg.particleCount; i++) {
              try {
                dim.spawnParticle(cfg.particleId, {
                  x: origin.x + forward.x * 1.4,
                  y: origin.y + 1.2,
                  z: origin.z + forward.z * 1.4,
                });
              } catch {
                // 未対応パーティクル名でもゲームを止めない
              }
            }
          }
          // 3Dモデルに「攻撃モーション（release）」を開始させる
          vfxEntity.triggerEvent("elemental:start_release");
        }
        player.onScreenDisplay.setActionBar("§f§l" + cfg.displayName + "！");
      }
      return;
    }

    // --- フェーズB: 攻撃発動・移動・厳密なOBB当たり判定 ---
    const activeStep = tick - chargeTicks;
    const progress = Math.min(1, activeStep / activeTicks);
    const eased = easeOutCubic(progress);

    // 現在の3Dモデル＆当たり判定の中心座標（完全に同じ計算式！）
    const forwardDist = cfg.hitbox.offsetForward + cfg.travelDistance * eased;
    const boxCenter = {
      x: origin.x + forward.x * forwardDist,
      y: origin.y + cfg.hitbox.centerY,
      z: origin.z + forward.z * forwardDist,
    };

    // 周囲のエンティティを検索して厳密にボックス内か判定
    const searchRadius = Math.max(cfg.hitbox.width, cfg.hitbox.depth, cfg.hitbox.height) * 0.75 + 1.5;
    const candidates = dim.getEntities({
      location: boxCenter,
      maxDistance: searchRadius,
      excludeTypes: ["elemental_vfx", "item"],
    });

    for (const target of candidates) {
      if (target.id === player.id) continue;          // 自分には当てない
      if (hitEntityIds.has(target.id)) continue;      // 1回の技につき1ヒット

      const targetCenter = {
        x: target.location.x,
        y: target.location.y + 0.9,
        z: target.location.z,
      };

      if (isInsideOrientedHitbox(targetCenter, boxCenter, forward, right, cfg.hitbox)) {
        hitEntityIds.add(target.id);

        // ダメージ適用
        target.applyDamage(cfg.damage, {
          damagingEntity: player,
          cause: "entityAttack",
        });

        // 爽快感のあるノックバック適用
        try {
          target.applyKnockback(
            forward.x,
            forward.z,
            cfg.knockbackH,
            cfg.knockbackV
          );
        } catch {
          // ノックバック非対応エンティティを無視
        }

        // 状態異常の付与（氷の鈍化・風の浮遊など）
        if (cfg.effectId && cfg.effectDurationSec > 0) {
          try {
            target.addEffect(cfg.effectId, cfg.effectDurationSec * 20, {
              amplifier: cfg.effectAmplifier,
              showParticles: false, // 画面をパーティクルで埋め尽くさない
            });
          } catch {
            // 無効なエフェクトIDは無視
          }
        }
      }
    }

    // 終了1ティック前からinstant_despawnで即消去し、最初のポーズが一瞬映り込むのを完全防止！
    if (activeStep >= activeTicks - 1) {
      system.clearRun(runId);
      castingPlayers.delete(player.id);
      lockPlayerJump(player, false, 0);
      if (vfxEntity.isValid()) {
        try {
          vfxEntity.triggerEvent("elemental:despawn");
        } catch {
          // 非対応時は通常のremoveで消去
        }
        try {
          vfxEntity.remove();
        } catch {
          // 既に消去済みなら無視
        }
      }
    }
  }, 1);
});

// ワールド開始時のお知らせログ
world.afterEvents.worldInitialize.subscribe(() => {
  console.warn("[Elemental Craft PvP] ${ABILITIES.length}属性・${ABILITIES.length * 2}技の読み込みが完了しました！");
});
`;
}

export function buildLangFile(): string {
  const lines = [
    '## Elemental Craft PvP - 日本語テキスト',
    '## アイテム名・武器名・エンティティ名を自由に変更できます',
    '',
  ];
  for (const ab of ABILITIES) {
    lines.push(`item.${ab.weapon.itemId}.name=[${ab.styleJa}・武器] ${ab.weapon.nameJa}`);
    lines.push(`item.${ab.itemSkillId}.name=[${ab.styleJa}] ${ab.skill.nameJa}`);
    lines.push(`item.${ab.itemUltId}.name=[${ab.styleJa}・奥義] ${ab.ult.nameJa}`);
    lines.push(`entity.${ab.entitySkillId}.name=${ab.skill.nameJa}`);
    lines.push(`entity.${ab.entityUltId}.name=${ab.ult.nameJa}`);
  }
  return lines.join('\n');
}

export function buildReadmeGuide(): string {
  return `================================================================
Elemental Craft PvP（統合版アドオン） 改造ガイド
================================================================

【導入方法】
1. ダウンロードした .mcaddon ファイルをダブルクリック（またはスマホで開く）
2. マインクラフト統合版が起動し、自動でビヘイビアー＆リソースパックがインポートされます
3. 実験的機能（ホリデークリエイター機能など）は基本オン不要です（安定版 @minecraft/server 1.14.0 で動作します）。もし古いバージョンでスクリプトが動かない場合のみ「ベータ API（Beta APIs）」をオンにしてください
4. ワールド内でチャット欄に次のタグコマンドを入力すると役職に就けます：
${ABILITIES.map((ab) => `   /tag @s add ${ab.roleTag}   → ${ab.styleJa}・${ab.nameJa}（武器: ${ab.weapon.nameJa} / HP+${ab.bonusHpHearts * 2}）`).join('\n')}
   ※タグを付けるだけで武器・スキル・ウルトが自動配布され、HPが増加し、
     画面下にスキルとウルトのクールタイムが常時表示されます！

【全アイテム一括取得コマンド】
   /function give_all

【役職切り替えコマンド】
${ABILITIES.map((ab) => `   /function role_${ab.roleTag}`).join('\n')}

【改造しやすいファイル構成】
■ ElementalPvP_BP（ビヘイビアーパック / 能力と当たり判定）
  - scripts/main.js
      → ROLE_CONFIG（役職タグ・HP増加・専用武器効果）と
        ABILITY_CONFIG（技威力・画面揺れ・自分への鈍足・当たり判定）を日本語コメント付きで集約。
  - items/*.json
      → 専用武器${ABILITIES.length}種＋技アイテム（巻物）${ABILITIES.length * 2}種の定義。
  - entities/*.json
      → 技の3Dモデルエンティティのcollision_box定義。

■ ElementalPvP_RP（リソースパック / 3Dモデルとテクスチャ）
  - models/entity/*.geo.json
      → 技＆専用3D武器モデルの立方体（Cube）とボーン座標。Blockbenchでそのまま開いて編集可能！
  - attachables/*.json
      → プレイヤーの右手に持たせる専用3D武器のアタッチャブル定義。
  - animations/*.animation.json
      → スキル・ウルト待機・ウルト発動・専用武器の振りかぶりスイングアニメーション。
  - textures/entity/*.png
      → 64x64ドットのテクスチャ画像（左上:メイン / 右上:サブ / 左下:発光芯 / 右下:暗部）。
  - texts/ja_JP.lang
      → ゲーム内の技名・アイテム名。

【このアドオンの設計ポイント】
・パーティクルを大量に使わず、滑らかな3Dモデルのアニメーションで派手さを演出
・専用武器は左クリック＝通常攻撃（追加効果付き）、右クリック＝スキル発動（スニーク＋右クリック＝奥義発動）
・技終了時は scale:[0,0,0] 保持と instant_despawn で残像・初期モデルの一瞬表示を完全防止
・すべてのウルトに1.5〜2.1秒の個性的な待機モーションがあり、何の技か事前に視認可能
・3Dモデルとスクリプト側のOBB当たり判定を完全同期
`;
}

export function buildManifestBp(): string {
  return JSON.stringify(
    {
      format_version: 2,
      header: {
        name: 'Elemental Craft PvP [BP]',
        description: `アバター元素モチーフの${ABILITIES.length}属性PvP能力（日本語コメント付き・改造しやすい設計）`,
        uuid: UUIDS.bpHeader,
        version: [1, 0, 0],
        min_engine_version: [1, 20, 80],
      },
      modules: [
        {
          type: 'data',
          uuid: UUIDS.bpDataModule,
          version: [1, 0, 0],
        },
        {
          type: 'script',
          language: 'javascript',
          uuid: UUIDS.bpScriptModule,
          version: [1, 0, 0],
          entry: 'scripts/main.js',
        },
      ],
      dependencies: [
        {
          uuid: UUIDS.rpHeader,
          version: [1, 0, 0],
        },
        {
          module_name: '@minecraft/server',
          version: '1.14.0',
        },
      ],
    },
    null,
    2
  );
}

export function buildManifestRp(): string {
  return JSON.stringify(
    {
      format_version: 2,
      header: {
        name: 'Elemental Craft PvP [RP / テクスチャ]',
        description: `${ABILITIES.length}属性の3Dモデル・滑らかなアニメーション・独自ピクセルテクスチャパック`,
        uuid: UUIDS.rpHeader,
        version: [1, 0, 0],
        min_engine_version: [1, 20, 80],
      },
      modules: [
        {
          type: 'resources',
          uuid: UUIDS.rpModule,
          version: [1, 0, 0],
        },
      ],
    },
    null,
    2
  );
}

function populateBehaviorPack(folder: JSZip, paramsMap: AbilityParamsMap, iconBytes: Uint8Array) {
  folder.file('manifest.json', buildManifestBp());
  folder.file('pack_icon.png', iconBytes);
  folder.file('scripts/main.js', buildMainScriptJs(paramsMap));
  folder.file('README_改造ガイド.txt', buildReadmeGuide());

  const giveLines: string[] = [];

  for (const ab of ABILITIES) {
    const p = paramsMap[ab.id];
    const skillIcon = `elemental_${ab.id}_skill`;
    const ultIcon = `elemental_${ab.id}_ult`;

    folder.file(
      `items/${ab.id}_weapon.json`,
      buildWeaponItemJson(
        ab.weapon.itemId,
        ab.weapon.iconName,
        `[${ab.styleJa}・武器] ${ab.weapon.nameJa}`,
        p.weaponDamage,
        p.weaponSwingCooldownSec
      )
    );
    folder.file(
      `items/${ab.id}_skill.json`,
      buildBehaviorItemJson(ab.itemSkillId, skillIcon, `[${ab.styleJa}] ${ab.skill.nameJa}`)
    );
    folder.file(
      `items/${ab.id}_ult.json`,
      buildBehaviorItemJson(ab.itemUltId, ultIcon, `[${ab.styleJa}・奥義] ${ab.ult.nameJa}`)
    );

    folder.file(
      `entities/${ab.id}_skill.json`,
      buildBehaviorEntityJson(ab.entitySkillId, p.skill.hitboxWidth, p.skill.hitboxHeight, false)
    );
    folder.file(
      `entities/${ab.id}_ult.json`,
      buildBehaviorEntityJson(ab.entityUltId, p.ult.hitboxWidth, p.ult.hitboxHeight, true)
    );

    // Role switch helper function (strips other role tags & adds this role tag)
    const removeLines = ABILITIES.filter((other) => other.id !== ab.id).map(
      (other) => `tag @s remove ${other.roleTag}`
    );
    folder.file(
      `functions/role_${ab.roleTag}.mcfunction`,
      [...removeLines, `tag @s add ${ab.roleTag}`].join('\n') + '\n'
    );

    giveLines.push(`give @s ${ab.weapon.itemId}`);
    giveLines.push(`give @s ${ab.itemSkillId}`);
    giveLines.push(`give @s ${ab.itemUltId}`);
  }

  folder.file('functions/give_all.mcfunction', giveLines.join('\n') + '\n');
}

async function populateResourcePack(
  folder: JSZip,
  paramsMap: AbilityParamsMap,
  iconBytes: Uint8Array,
  weaponMode: WeaponExportMode = '3d'
) {
  folder.file('manifest.json', buildManifestRp());
  folder.file('pack_icon.png', iconBytes);
  folder.file('texts/ja_JP.lang', buildLangFile());
  folder.file('texts/languages.json', JSON.stringify(['ja_JP'], null, 2));

  const itemTextureData: Record<string, { textures: string }> = {};

  for (const ab of ABILITIES) {
    const p = paramsMap[ab.id];

    // 3D Geometry files (.geo.json)
    folder.file(
      `models/entity/elemental_${ab.id}_skill.geo.json`,
      buildGeometryJson(`geometry.elemental_${ab.id}_skill`, ab.skillBones)
    );
    folder.file(
      `models/entity/elemental_${ab.id}_ult.geo.json`,
      buildGeometryJson(`geometry.elemental_${ab.id}_ult`, ab.ultBones)
    );

    // Smooth Animations (.animation.json)
    folder.file(
      `animations/elemental_${ab.id}.animation.json`,
      buildAnimationJson(ab, p)
    );

    // Animation Controllers
    folder.file(
      `animation_controllers/elemental_${ab.id}_skill.animation_controller.json`,
      buildAnimationControllerJson(ab, false)
    );
    folder.file(
      `animation_controllers/elemental_${ab.id}_ult.animation_controller.json`,
      buildAnimationControllerJson(ab, true)
    );

    // Render Controllers
    folder.file(
      `render_controllers/elemental_${ab.id}_skill.render_controller.json`,
      buildRenderControllerJson(ab, false)
    );
    folder.file(
      `render_controllers/elemental_${ab.id}_ult.render_controller.json`,
      buildRenderControllerJson(ab, true)
    );

    // Client Entity JSONs
    folder.file(
      `entity/${ab.id}_skill.entity.json`,
      buildClientEntityJson(ab, false)
    );
    folder.file(
      `entity/${ab.id}_ult.entity.json`,
      buildClientEntityJson(ab, true)
    );

    // 3D Signature Weapon Attachable (skipped in vanilla_hand mode for pure 2D sword left-click swing)
    if (weaponMode === '3d') {
      folder.file(
        `models/entity/elemental_${ab.id}_weapon.geo.json`,
        buildWeaponGeometryJson(ab)
      );
      folder.file(
        `animations/elemental_${ab.id}_weapon.animation.json`,
        buildWeaponAnimationJson(ab, p)
      );
      folder.file(
        `animation_controllers/elemental_${ab.id}_weapon.animation_controller.json`,
        buildWeaponAnimationControllerJson(ab)
      );
      folder.file(
        `render_controllers/elemental_${ab.id}_weapon.render_controller.json`,
        buildWeaponRenderControllerJson(ab)
      );
      folder.file(
        `attachables/${ab.id}_weapon.json`,
        buildWeaponAttachableJson(ab)
      );
    }

    // Procedural Minecraft PNG entity atlas texture (64x64)
    const entityBytes = await canvasToPngBytes(createEntityTextureCanvas(ab));
    folder.file(`textures/entity/elemental_${ab.id}.png`, entityBytes);

    // Procedural 16x16 weapon & item scroll textures
    const weaponIconBytes = await canvasToPngBytes(createWeaponIconCanvas(ab));
    const skillIconBytes = await canvasToPngBytes(createItemIconCanvas(ab, false));
    const ultIconBytes = await canvasToPngBytes(createItemIconCanvas(ab, true));
    folder.file(`textures/items/${ab.weapon.iconName}.png`, weaponIconBytes);
    folder.file(`textures/items/elemental_${ab.id}_skill.png`, skillIconBytes);
    folder.file(`textures/items/elemental_${ab.id}_ult.png`, ultIconBytes);

    itemTextureData[ab.weapon.iconName] = {
      textures: `textures/items/${ab.weapon.iconName}`,
    };
    itemTextureData[`elemental_${ab.id}_skill`] = {
      textures: `textures/items/elemental_${ab.id}_skill`,
    };
    itemTextureData[`elemental_${ab.id}_ult`] = {
      textures: `textures/items/elemental_${ab.id}_ult`,
    };
  }

  folder.file(
    'animations/elemental_player.animation.json',
    buildPlayerAnimationsJson(paramsMap)
  );

  folder.file(
    'textures/item_texture.json',
    JSON.stringify(
      {
        resource_pack_name: 'Elemental Craft PvP',
        texture_name: 'atlas.items',
        texture_data: itemTextureData,
      },
      null,
      2
    )
  );
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export async function downloadMcAddon(
  paramsMap: AbilityParamsMap,
  weaponMode: WeaponExportMode = '3d'
): Promise<void> {
  const iconBytes = await canvasToPngBytes(createPackIconCanvas());
  const root = new JSZip();
  const bpFolder = root.folder('ElementalPvP_BP')!;
  const rpFolder = root.folder('ElementalPvP_RP')!;

  populateBehaviorPack(bpFolder, paramsMap, iconBytes);
  await populateResourcePack(rpFolder, paramsMap, iconBytes, weaponMode);

  const blob = await root.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, 'ElementalCraft_PvP.mcaddon');
}

export async function downloadBehaviorPack(paramsMap: AbilityParamsMap): Promise<void> {
  const iconBytes = await canvasToPngBytes(createPackIconCanvas());
  const bpZip = new JSZip();
  populateBehaviorPack(bpZip, paramsMap, iconBytes);
  const blob = await bpZip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, 'ElementalCraft_BP.mcpack');
}

export async function downloadResourcePack(
  paramsMap: AbilityParamsMap,
  weaponMode: WeaponExportMode = '3d'
): Promise<void> {
  const iconBytes = await canvasToPngBytes(createPackIconCanvas());
  const rpZip = new JSZip();
  await populateResourcePack(rpZip, paramsMap, iconBytes, weaponMode);
  const blob = await rpZip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, 'ElementalCraft_RP_Texture.mcpack');
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, filename);
}
