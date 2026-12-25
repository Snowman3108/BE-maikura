import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ABILITIES, ABILITY_BY_ID } from '../data/abilities';
import type {
  AbilityDefinition,
  AbilityParamsMap,
  AnimationPhase,
  BedrockBone,
  CameraPreset,
  ElementId,
} from '../types/addon';
import {
  canvasToMinecraftTexture,
  createArenaFloorTexture,
  createEntityTextureCanvas,
  getRegionUvBounds,
} from '../lib/textureGenerator';
import { soundEngine } from '../lib/soundEffects';

const PX = 1 / 16; // Minecraft Bedrock scale: 16 pixels = 1 block = 1 Three.js unit
const DEG = Math.PI / 180;

// Reusable temp vectors outside render loop (zero GC)
const _tmpPos = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();

interface Viewport3DProps {
  selectedId: ElementId;
  onSelectAbility: (id: ElementId) => void;
  paramsMap: AbilityParamsMap;
}

interface BuiltModel {
  root: THREE.Group;
  bones: Map<string, THREE.Group>;
  materials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
  texture: THREE.CanvasTexture;
}

/** Remaps BoxGeometry UVs so every face pulls crisply from its 32x32 atlas quadrant */
function applyRegionUv(geo: THREE.BoxGeometry, region: BedrockBone['cubes'][number]['region']) {
  const [u0, v0, u1, v1] = getRegionUvBounds(region);
  const uv = geo.attributes.uv;
  // Flip V because HTML canvas Y=0 is top while WebGL UV V=1 is top
  const minU = (u0 + 0.5) / 64;
  const maxU = (u1 - 0.5) / 64;
  const minV = 1 - (v1 - 0.5) / 64;
  const maxV = 1 - (v0 + 0.5) / 64;

  for (let i = 0; i < uv.count; i++) {
    const ux = uv.getX(i);
    const vy = uv.getY(i);
    uv.setXY(i, minU + ux * (maxU - minU), minV + vy * (maxV - minV));
  }
  uv.needsUpdate = true;
}

/** Builds a Three.js hierarchy directly from our exact Bedrock .geo.json bone/cube definitions */
function buildBedrockGroup(
  ability: AbilityDefinition,
  bonesDef: BedrockBone[],
  texture: THREE.CanvasTexture
): BuiltModel {
  const root = new THREE.Group();
  const boneGroups = new Map<string, THREE.Group>();
  const geometries: THREE.BufferGeometry[] = [];

  const standardMat = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.58,
    metalness: 0.14,
  });

  const emissiveMat = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: new THREE.Color(ability.coreHex),
    emissiveMap: texture,
    emissiveIntensity: ability.id === 'earth' ? 0.55 : 0.92,
    roughness: 0.28,
    metalness: 0.08,
  });

  // Create bone pivot groups first
  for (const b of bonesDef) {
    const g = new THREE.Group();
    g.name = b.name;
    g.userData.basePivot = [b.pivot[0] * PX, b.pivot[1] * PX, b.pivot[2] * PX];
    g.position.set(b.pivot[0] * PX, b.pivot[1] * PX, b.pivot[2] * PX);
    boneGroups.set(b.name, g);
  }

  // Attach parent-child hierarchy and place cubes in exact Bedrock pixel coords
  for (const b of bonesDef) {
    const g = boneGroups.get(b.name)!;
    const parentBone = b.parent ? boneGroups.get(b.parent) : undefined;
    if (parentBone) {
      const pp = parentBone.userData.basePivot as [number, number, number];
      g.position.set(
        b.pivot[0] * PX - pp[0],
        b.pivot[1] * PX - pp[1],
        b.pivot[2] * PX - pp[2]
      );
      parentBone.add(g);
    } else {
      root.add(g);
    }

    for (const c of b.cubes) {
      const w = Math.max(0.01, c.size[0] * PX);
      const h = Math.max(0.01, c.size[1] * PX);
      const d = Math.max(0.01, c.size[2] * PX);
      const geo = new THREE.BoxGeometry(w, h, d);
      applyRegionUv(geo, c.region);
      geometries.push(geo);

      const mesh = new THREE.Mesh(geo, c.emissive ? emissiveMat : standardMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const cubeCenterX = (c.origin[0] + c.size[0] / 2) * PX;
      const cubeCenterY = (c.origin[1] + c.size[1] / 2) * PX;
      const cubeCenterZ = (c.origin[2] + c.size[2] / 2) * PX;

      if (c.pivot && c.rotation) {
        const subPivot = new THREE.Group();
        const px = c.pivot[0] * PX;
        const py = c.pivot[1] * PX;
        const pz = c.pivot[2] * PX;
        subPivot.position.set(
          px - b.pivot[0] * PX,
          py - b.pivot[1] * PX,
          pz - b.pivot[2] * PX
        );
        subPivot.rotation.set(
          c.rotation[0] * DEG,
          c.rotation[1] * DEG,
          c.rotation[2] * DEG
        );
        mesh.position.set(cubeCenterX - px, cubeCenterY - py, cubeCenterZ - pz);
        subPivot.add(mesh);
        g.add(subPivot);
      } else {
        mesh.position.set(
          cubeCenterX - b.pivot[0] * PX,
          cubeCenterY - b.pivot[1] * PX,
          cubeCenterZ - b.pivot[2] * PX
        );
        if (c.rotation) {
          mesh.rotation.set(
            c.rotation[0] * DEG,
            c.rotation[1] * DEG,
            c.rotation[2] * DEG
          );
        }
        g.add(mesh);
      }
    }
  }

  return {
    root,
    bones: boneGroups,
    materials: [standardMat, emissiveMat],
    geometries,
    texture,
  };
}

/** Builds a clean Minecraft-proportioned voxel fighter figure (caster or target dummy) */
function buildMinecraftFigure(isDummy: boolean) {
  const root = new THREE.Group();
  const bodyColor = isDummy ? 0x64748b : 0x334155;
  const tunicColor = isDummy ? 0x475569 : 0x0f766e;
  const skinColor = isDummy ? 0x94a3b8 : 0xd6a580;

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.78 });
  const tunicMat = new THREE.MeshStandardMaterial({ color: tunicColor, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.8 });

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.75, 0);
  root.add(bodyPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.25), tunicMat);
  torso.position.set(0, 0.375, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), skinMat);
  head.position.set(0, 1.0, 0);
  head.castShadow = true;
  bodyPivot.add(head);

  // Subtle visor strip so facing direction (+Z) is unmistakable
  const visorMat = new THREE.MeshStandardMaterial({
    color: isDummy ? 0xf87171 : 0xf8fafc,
    roughness: 0.35,
  });
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.04), visorMat);
  visor.position.set(0, 1.03, 0.255);
  bodyPivot.add(visor);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.375, 0.68, 0);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.72, 0.25), skinMat);
  leftArm.position.set(0, -0.28, 0);
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);
  bodyPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.375, 0.68, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.72, 0.25), skinMat);
  rightArm.position.set(0, -0.28, 0);
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);
  bodyPivot.add(rightArmPivot);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.75, 0.25), pantsMat);
  leftLeg.position.set(0.125, 0.375, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.75, 0.25), pantsMat);
  rightLeg.position.set(-0.125, 0.375, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  // Target chest marker ring for dummy readability (faces caster when rotated 180 deg)
  let hitFlashMeshes: THREE.Mesh[] = [torso, head, leftArm, rightArm];
  if (isDummy) {
    const bullseye = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.24, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xf43f5e,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      })
    );
    bullseye.position.set(0, 0.42, 0.135);
    bodyPivot.add(bullseye);
    hitFlashMeshes = [torso, head, leftArm, rightArm, leftLeg, rightLeg];
  }

  return { root, bodyPivot, leftArmPivot, rightArmPivot, hitFlashMeshes, skinMat, tunicMat, pantsMat };
}

function getCameraPresetCoords(preset: CameraPreset): {
  pos: [number, number, number];
  target: [number, number, number];
} {
  switch (preset) {
    case 'front':
      return { pos: [0, 3.0, 12.5], target: [0, 1.8, 3.0] };
    case 'side':
      return { pos: [12.5, 3.6, 4.5], target: [0, 1.8, 4.5] };
    case 'top':
      return { pos: [0, 16.0, 5.8], target: [0, 0.5, 4.5] };
    case 'hero':
    default:
      return { pos: [9.4, 4.6, -4.6], target: [0, 1.8, 4.0] };
  }
}

export function Viewport3D({
  selectedId,
  onSelectAbility,
  paramsMap,
}: Viewport3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<AnimationPhase>('sequence');
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [showHitbox, setShowHitbox] = useState(true);
  const [showDummy, setShowDummy] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [dockOpen, setDockOpen] = useState(true);
  const [muted, setMuted] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [hitConfirmed, setHitConfirmed] = useState(false);
  const [activeStageLabel, setActiveStageLabel] = useState('ウルト前兆（待機モーション）');
  const [webglError, setWebglError] = useState(false);

  // Refs synced cleanly into the persistent Three.js animation loop
  const stateRef = useRef({
    selectedId,
    phase,
    playing,
    speed,
    showHitbox,
    showDummy,
    paramsMap,
    scrubT: null as number | null,
    cameraTargetPreset: null as CameraPreset | null,
    phaseElapsed: 0,
    lastSeqStage: '' as string,
  });

  useEffect(() => {
    stateRef.current.selectedId = selectedId;
  }, [selectedId]);
  useEffect(() => {
    stateRef.current.phase = phase;
    stateRef.current.phaseElapsed = 0;
    stateRef.current.lastSeqStage = '';
  }, [phase]);
  useEffect(() => {
    stateRef.current.playing = playing;
  }, [playing]);
  useEffect(() => {
    stateRef.current.speed = speed;
  }, [speed]);
  useEffect(() => {
    stateRef.current.showHitbox = showHitbox;
  }, [showHitbox]);
  useEffect(() => {
    stateRef.current.showDummy = showDummy;
  }, [showDummy]);
  useEffect(() => {
    stateRef.current.paramsMap = paramsMap;
  }, [paramsMap]);
  useEffect(() => {
    soundEngine.muted = muted;
  }, [muted]);

  // Keyboard shortcut: H to hide/show bottom dock, Space to play/pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h') setDockOpen((v) => !v);
      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL cleanly without touching scene fidelity
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B0E14');
    scene.fog = new THREE.FogExp2('#0B0E14', 0.022);

    // Studio environment reflection via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      44,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      120
    );
    const initCam = getCameraPresetCoords('hero');
    camera.position.set(...initCam.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initCam.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 4.2;
    controls.maxDistance = 30;
    controls.update();

    // Cancel automatic camera glide if user grabs the viewport
    const onOrbitStart = () => {
      stateRef.current.cameraTargetPreset = null;
    };
    controls.addEventListener('start', onOrbitStart);

    // 3-point balanced studio rig + cool sky/ground HemisphereLight
    const hemiLight = new THREE.HemisphereLight(0xcbe0ff, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
    keyLight.position.set(11, 16, -6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xea580c, 1.15);
    rimLight.position.set(-10, 8, 16);
    scene.add(rimLight);

    // Arena ground disk & subtle distance markers (4m, 8m, 12m in Minecraft blocks!)
    const floorTex = createArenaFloorTexture();
    const floorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 24, 0.4, 48),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.9,
        metalness: 0.08,
      })
    );
    floorMesh.position.y = -0.2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const gridHelper = new THREE.GridHelper(32, 32, 0x334155, 0x1e293b);
    gridHelper.position.y = 0.01;
    scene.add(gridHelper);

    // Forward lane guide bars showing Minecraft block distances
    const laneMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const lanePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 13.5), laneMat);
    lanePlane.rotation.x = -Math.PI / 2;
    lanePlane.position.set(0, 0.018, 6.75);
    scene.add(lanePlane);

    const ringGroup = new THREE.Group();
    [4, 8, 12].forEach((r) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.04, r + 0.04, 64),
        new THREE.MeshBasicMaterial({
          color: 0x64748b,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      ringGroup.add(ring);
    });
    scene.add(ringGroup);

    // Grounded telegraph ring beneath caster (glows during ult_charge)
    const telegraphRingMat = new THREE.MeshBasicMaterial({
      color: 0xea580c,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const telegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 2.35, 36),
      telegraphRingMat
    );
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.03;
    scene.add(telegraphRing);

    // Forward direction chevron arrow right ahead of caster (makes +Z attack direction unmistakable)
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.7);
    arrowShape.lineTo(-0.55, 0);
    arrowShape.lineTo(-0.22, 0);
    arrowShape.lineTo(-0.22, -0.65);
    arrowShape.lineTo(0.22, -0.65);
    arrowShape.lineTo(0.22, 0);
    arrowShape.lineTo(0.55, 0);
    arrowShape.closePath();
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const forwardArrow = new THREE.Mesh(
      new THREE.ShapeGeometry(arrowShape),
      arrowMat
    );
    forwardArrow.rotation.x = Math.PI / 2;
    forwardArrow.position.set(0, 0.032, 2.0);
    scene.add(forwardArrow);

    // Minecraft Caster & Target Dummy (Dummy rotated 180 deg so face & bullseye face caster!)
    const caster = buildMinecraftFigure(false);
    caster.root.position.set(0, 0, 0);
    scene.add(caster.root);

    const dummy = buildMinecraftFigure(true);
    const DUMMY_BASE_Z = 7.0;
    dummy.root.position.set(0, 0, DUMMY_BASE_Z);
    dummy.root.rotation.y = Math.PI;
    scene.add(dummy.root);

    let dummyKnockZ = 0;
    let dummyKnockY = 0;
    let dummyVelZ = 0;
    let dummyVelY = 0;
    let dummyFlash = 0;

    // Exact 1:1 Hitbox Wireframe Overlay (matches exported script OBB dimensions!)
    const hitboxGroup = new THREE.Group();
    const hbGeo = new THREE.BoxGeometry(1, 1, 1);
    const hbFillMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const hbFill = new THREE.Mesh(hbGeo, hbFillMat);
    const hbEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(hbGeo),
      new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.92 })
    );
    hitboxGroup.add(hbFill, hbEdges);
    scene.add(hitboxGroup);

    // Hand socket on caster's right arm so every weapon's grip pivot [0,14,0] stays locked inside the palm
    // Tilted +72° X (matches Bedrock's +72° X forward tilt!) so blades point cleanly forward out of the fist
    const WEAPON_SCALE = 0.56;
    const weaponHandSocket = new THREE.Group();
    weaponHandSocket.position.set(0, -0.58, 0.12);
    weaponHandSocket.rotation.set(72 * DEG, 0, 0);
    caster.rightArmPivot.add(weaponHandSocket);

    // Pre-build all 5 elemental models (skill + ult + 3D weapon) for instant zero-lag switching!
    const modelCache = new Map<
      ElementId,
      { skill: BuiltModel; ult: BuiltModel; weapon: BuiltModel }
    >();
    for (const ab of ABILITIES) {
      const tex = canvasToMinecraftTexture(createEntityTextureCanvas(ab));
      const skillModel = buildBedrockGroup(ab, ab.skillBones, tex);
      const ultModel = buildBedrockGroup(ab, ab.ultBones, tex);
      const weaponModel = buildBedrockGroup(ab, ab.weaponBones, tex);
      weaponModel.root.scale.setScalar(WEAPON_SCALE);
      weaponModel.root.position.set(0, -14 * PX * WEAPON_SCALE, 0);
      skillModel.root.visible = false;
      ultModel.root.visible = false;
      weaponModel.root.visible = false;
      scene.add(skillModel.root);
      scene.add(ultModel.root);
      weaponHandSocket.add(weaponModel.root);
      modelCache.set(ab.id, { skill: skillModel, ult: ultModel, weapon: weaponModel });
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Software WebGL friendly frame pacing (`afterDraw`)
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let uiSyncAccum = 0;
    let lastHitState = false;
    let lastStageText = '';
    let shakeTimeLeft = 0;
    let shakePower = 0;
    let shakeAppliedX = 0;
    let shakeAppliedY = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const applyBonePose = (
      model: BuiltModel,
      evalFn: (boneName: string) => {
        position?: [number, number, number];
        rotation?: [number, number, number];
        scale?: [number, number, number];
      },
      hideZeroScale = false
    ) => {
      model.bones.forEach((group, name) => {
        const bp = group.userData.basePivot as [number, number, number];
        const pose = evalFn(name);
        const dp = pose.position ?? [0, 0, 0];
        const dr = pose.rotation ?? [0, 0, 0];
        const ds = pose.scale ?? [1, 1, 1];
        group.position.set(bp[0] + dp[0] * PX, bp[1] + dp[1] * PX, bp[2] + dp[2] * PX);
        group.rotation.set(dr[0] * DEG, dr[1] * DEG, dr[2] * DEG);
        group.scale.set(ds[0], ds[1], ds[2]);
        group.visible = hideZeroScale ? Math.max(ds[0], ds[1], ds[2]) > 0.025 : true;
      });
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const s = stateRef.current;
      const ab = ABILITY_BY_ID[s.selectedId];
      const p = s.paramsMap[s.selectedId];
      const cache = modelCache.get(s.selectedId)!;

      // Update accent lighting, forward arrow & ground fog smoothly to match element
      rimLight.color.set(ab.accentHex);
      telegraphRingMat.color.set(ab.coreHex);
      arrowMat.color.set(ab.accentHex);

      // Hide all non-selected models
      modelCache.forEach((entry, id) => {
        if (id !== s.selectedId) {
          entry.skill.root.visible = false;
          entry.ult.root.visible = false;
          entry.weapon.root.visible = false;
        }
      });

      // Compute active animation timeline duration
      const chargeDur = Math.max(0.6, p.ult.castTimeSec);
      const releaseDur = Math.max(0.5, p.ult.activeDurationSec);
      const skillDur = Math.max(0.4, p.skill.activeDurationSec);
      const weaponSwingDur = Math.max(0.45, p.weaponSwingDelaySec + 0.45);
      const weaponTotalDur = weaponSwingDur + Math.max(0.2, p.weaponSwingCooldownSec * 0.65);
      const idleDur = 2.6;

      let totalDur = skillDur;
      if (s.phase === 'idle') totalDur = idleDur;
      else if (s.phase === 'ult_charge') totalDur = chargeDur;
      else if (s.phase === 'ult_release') totalDur = releaseDur;
      else if (s.phase === 'weapon') totalDur = weaponTotalDur;
      else if (s.phase === 'sequence') totalDur = chargeDur + releaseDur + 0.55;

      if (s.scrubT !== null) {
        s.phaseElapsed = s.scrubT * totalDur;
      } else if (s.playing) {
        s.phaseElapsed += rawDt * s.speed;
        if (s.phaseElapsed > totalDur) {
          s.phaseElapsed = 0;
          s.lastSeqStage = '';
        }
      }

      const normOverall = Math.max(0, Math.min(1, s.phaseElapsed / totalDur));

      // Resolve sub-phase & local t in [0..1]
      let subPhase: 'idle' | 'skill' | 'ult_charge' | 'ult_release' | 'weapon' | 'hidden' = 'idle';
      let localT = normOverall;
      let stageLabel = '待機モーション';
      let weaponSwingT = 0;

      if (s.phase === 'sequence') {
        if (s.phaseElapsed < chargeDur) {
          subPhase = 'ult_charge';
          localT = s.phaseElapsed / chargeDur;
          stageLabel = `ウルト前兆・待機（${chargeDur.toFixed(1)}秒）`;
          if (s.lastSeqStage !== 'charge' && s.playing) {
            s.lastSeqStage = 'charge';
            soundEngine.playTelegraph(ab.id);
            shakePower = Math.max(0.05, p.ult.selfShakeIntensity * 0.14);
            shakeTimeLeft = Math.min(0.4, p.ult.selfShakeDurationSec);
          }
        } else if (s.phaseElapsed < chargeDur + releaseDur) {
          subPhase = 'ult_release';
          localT = (s.phaseElapsed - chargeDur) / releaseDur;
          stageLabel = 'ウルト発動（3Dアニメーション）';
          if (s.lastSeqStage !== 'release' && s.playing) {
            s.lastSeqStage = 'release';
            soundEngine.playImpact(ab.id, true);
            shakePower = p.ult.selfShakeIntensity * 0.28;
            shakeTimeLeft = Math.max(0.25, p.ult.selfShakeDurationSec);
          }
        } else {
          // Completely hide VFX during tail reset gap so no ghost frame ever shows!
          subPhase = 'hidden';
          localT = 1;
          stageLabel = '終了（完全消去・再発動準備）';
        }
      } else if (s.phase === 'weapon') {
        subPhase = 'weapon';
        if (s.phaseElapsed < weaponSwingDur) {
          weaponSwingT = Math.min(1, s.phaseElapsed / weaponSwingDur);
          const windupRatio = Math.min(0.65, p.weaponSwingDelaySec / weaponSwingDur);
          if (weaponSwingT < windupRatio) {
            stageLabel = `専用武器：振りかぶり待機（${p.weaponSwingDelaySec.toFixed(2)}秒）`;
          } else {
            stageLabel = `専用武器：${ab.weapon.nameJa} 斬撃`;
            if (s.lastSeqStage !== 'weapon_strike' && s.playing) {
              s.lastSeqStage = 'weapon_strike';
              soundEngine.playImpact(ab.id, false);
              shakePower = 0.14;
              shakeTimeLeft = 0.2;
            }
          }
        } else {
          weaponSwingT = 1;
          stageLabel = `専用武器：攻撃間隔（${p.weaponSwingCooldownSec.toFixed(2)}秒）`;
        }
      } else {
        subPhase = s.phase;
        if (s.phase === 'skill') {
          stageLabel = localT >= 0.98 ? '終了（完全消去）' : '通常スキル再生';
          if (s.lastSeqStage !== 'skill' && normOverall < 0.08 && s.playing) {
            s.lastSeqStage = 'skill';
            soundEngine.playImpact(ab.id, false);
            shakePower = p.skill.selfShakeIntensity * 0.26;
            shakeTimeLeft = Math.max(0.2, p.skill.selfShakeDurationSec);
          }
        } else if (s.phase === 'ult_charge') {
          stageLabel = `ウルト前兆（${chargeDur.toFixed(1)}秒の予告動作）`;
        } else if (s.phase === 'ult_release') {
          stageLabel = localT >= 0.98 ? '終了（完全消去）' : 'ウルト発動（攻撃中）';
        }
      }

      // Always keep signature 3D weapon visibly equipped in caster's hand!
      cache.weapon.root.visible = true;
      if (subPhase === 'weapon') {
        applyBonePose(cache.weapon, (name) => ab.evaluateWeaponPose(name, weaponSwingT), false);
      } else {
        // Gentle ready-stance pose while idle or casting elemental arts
        applyBonePose(cache.weapon, (name) => {
          if (name === 'weapon_root') {
            return { position: [0, 0, 0], rotation: [8, 0, 0], scale: [1, 1, 1] };
          }
          return { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
        }, false);
      }

      // Evaluate model bones + exact 1:1 hitbox bounds
      let hbCenter = { x: 0, y: 1.5, z: 2.0 };
      let hbSize = { w: 1, h: 1, d: 1 };
      let hbActive = false;

      if (subPhase === 'hidden') {
        cache.skill.root.visible = false;
        cache.ult.root.visible = false;
        hbActive = false;
        telegraphRingMat.opacity = 0;
      } else if (subPhase === 'weapon') {
        cache.skill.root.visible = false;
        cache.ult.root.visible = false;
        const windupRatio = Math.min(0.65, p.weaponSwingDelaySec / weaponSwingDur);
        const strikeWindow = weaponSwingT >= windupRatio && weaponSwingT <= Math.min(1, windupRatio + 0.3);
        hbCenter = { x: 0, y: 1.15, z: 2.2 };
        hbSize = { w: 2.6, h: 2.1, d: 3.2 };
        hbActive = strikeWindow;
        telegraphRingMat.opacity = weaponSwingT < windupRatio ? 0.14 : 0;
      } else if (subPhase === 'skill') {
        const finished = localT >= 0.985;
        cache.skill.root.visible = !finished;
        cache.ult.root.visible = false;
        if (!finished) {
          applyBonePose(cache.skill, (name) => ab.evaluateSkillPose(name, localT, 'skill'), true);
        }
        const offset = ab.evaluateSkillHitboxOffset(localT, {
          ...ab.skill,
          travelDistance: p.skill.travelDistance,
          hitbox: {
            ...ab.skill.hitbox,
            width: p.skill.hitboxWidth,
            height: p.skill.hitboxHeight,
            depth: p.skill.hitboxDepth,
          },
        });
        hbCenter = { x: offset.x, y: offset.y, z: offset.z };
        hbSize = {
          w: p.skill.hitboxWidth * offset.scale,
          h: p.skill.hitboxHeight * offset.scale,
          d: p.skill.hitboxDepth * offset.scale,
        };
        hbActive = !finished && offset.active;
        telegraphRingMat.opacity = 0;
      } else if (subPhase === 'idle') {
        const detachedZ = p.ultFollowCaster ? 0 : p.ultChargeOffsetForward;
        cache.skill.root.visible = false;
        cache.ult.root.visible = true;
        cache.ult.root.position.z = detachedZ;
        applyBonePose(cache.ult, (name) => ab.evaluateUltPose(name, localT, 'idle'), false);
        hbSize = {
          w: p.ult.hitboxWidth,
          h: p.ult.hitboxHeight,
          d: p.ult.hitboxDepth,
        };
        hbCenter = {
          x: 0,
          y: ab.ult.hitbox.centerY,
          z: ab.ult.hitbox.offsetForward + detachedZ,
        };
        hbActive = false;
        telegraphRingMat.opacity = 0.08 + Math.sin(localT * Math.PI * 2) * 0.04;
      } else if (subPhase === 'ult_charge') {
        const detachedZ = p.ultFollowCaster ? 0 : p.ultChargeOffsetForward;
        cache.skill.root.visible = false;
        cache.ult.root.visible = true;
        cache.ult.root.position.z = detachedZ;
        applyBonePose(cache.ult, (name) => ab.evaluateUltPose(name, localT, 'ult_charge'), false);
        hbCenter = {
          x: 0,
          y: ab.ult.hitbox.centerY,
          z: ab.ult.hitbox.offsetForward + detachedZ,
        };
        hbActive = false;
        // Expanding glowing ground ring during unmistakable charge phase
        telegraphRingMat.opacity = 0.25 + localT * 0.45;
        const ringScale = 0.8 + localT * 0.85;
        telegraphRing.scale.set(ringScale, ringScale, 1);
      } else {
        // ult_release (hide cleanly at end so zero ghost sliver remains)
        const detachedZ = p.ultFollowCaster ? 0 : p.ultChargeOffsetForward;
        const finished = localT >= 0.985;
        cache.skill.root.visible = false;
        cache.ult.root.visible = !finished;
        cache.ult.root.position.z = detachedZ;
        if (!finished) {
          applyBonePose(cache.ult, (name) => ab.evaluateUltPose(name, localT, 'ult_release'), true);
        }
        const offset = ab.evaluateUltHitboxOffset(localT, {
          ...ab.ult,
          travelDistance: p.ult.travelDistance,
          hitbox: {
            ...ab.ult.hitbox,
            width: p.ult.hitboxWidth,
            height: p.ult.hitboxHeight,
            depth: p.ult.hitboxDepth,
          },
        });
        hbCenter = { x: offset.x, y: offset.y, z: offset.z + detachedZ };
        hbSize = {
          w: p.ult.hitboxWidth * offset.scale,
          h: p.ult.hitboxHeight * offset.scale,
          d: p.ult.hitboxDepth * offset.scale,
        };
        hbActive = !finished && offset.active;
        telegraphRingMat.opacity = Math.max(0, 0.4 * (1 - localT * 2.5));
      }

      // Sync exact Minecraft caster martial-arts stance (unique weapon swing per character!)
      if (subPhase === 'weapon') {
        const wPose = ab.evaluateWeaponCasterPose(weaponSwingT);
        caster.bodyPivot.position.y = 0.75 + wPose.torsoY;
        caster.bodyPivot.rotation.set(wPose.body[0] * DEG, wPose.body[1] * DEG, wPose.body[2] * DEG);
        caster.rightArmPivot.rotation.set(
          wPose.rightArm[0] * DEG,
          wPose.rightArm[1] * DEG,
          wPose.rightArm[2] * DEG
        );
        caster.leftArmPivot.rotation.set(
          wPose.leftArm[0] * DEG,
          wPose.leftArm[1] * DEG,
          wPose.leftArm[2] * DEG
        );
      } else {
        const casterPhase = subPhase === 'hidden' ? 'idle' : subPhase;
        const cPose = ab.evaluateCasterPose(casterPhase, subPhase === 'hidden' ? 0 : localT);
        caster.bodyPivot.position.y = 0.75 + cPose.torsoY;
        caster.bodyPivot.rotation.x = cPose.torsoLean * DEG;
        caster.bodyPivot.rotation.y = 0;
        caster.leftArmPivot.rotation.set(
          cPose.leftArm[0] * DEG,
          cPose.leftArm[1] * DEG,
          cPose.leftArm[2] * DEG
        );
        caster.rightArmPivot.rotation.set(
          cPose.rightArm[0] * DEG,
          cPose.rightArm[1] * DEG,
          cPose.rightArm[2] * DEG
        );
      }

      // Update exact 1:1 Hitbox wireframe
      hitboxGroup.visible = s.showHitbox && (hbActive || subPhase === 'idle' || subPhase === 'ult_charge');
      hitboxGroup.position.set(hbCenter.x, hbCenter.y, hbCenter.z);
      hitboxGroup.scale.set(
        Math.max(0.05, hbSize.w),
        Math.max(0.05, hbSize.h),
        Math.max(0.05, hbSize.d)
      );
      hbFillMat.color.set(hbActive ? '#FB7185' : '#38BDF8');
      hbFillMat.opacity = hbActive ? 0.16 : 0.06;

      // Exact OBB Hit Check against Target Dummy (proving 1:1 hitbox parity!)
      dummy.root.visible = s.showDummy;
      let isHit = false;
      if (s.showDummy && hbActive) {
        const dx = Math.abs(dummy.root.position.x - hbCenter.x);
        const dy = Math.abs(0.9 + dummyKnockY - hbCenter.y);
        const dz = Math.abs(dummy.root.position.z - hbCenter.z);
        isHit =
          dx <= hbSize.w * 0.5 + 0.3 &&
          dy <= hbSize.h * 0.5 + 0.6 &&
          dz <= hbSize.d * 0.5 + 0.3;
      }

      if (isHit) {
        dummyFlash = 1.0;
        const isUlt = subPhase === 'ult_release';
        const kbH = isUlt ? p.ult.knockbackHorizontal : p.skill.knockbackHorizontal;
        const kbV = isUlt ? p.ult.knockbackVertical : p.skill.knockbackVertical;
        dummyVelZ = Math.max(dummyVelZ, kbH * 3.8);
        dummyVelY = Math.max(dummyVelY, kbV * 3.5);
      }

      // Spring dummy smoothly back to its base stance after knockback
      dummyVelY -= 14 * rawDt;
      dummyKnockY += dummyVelY * rawDt;
      if (dummyKnockY < 0) {
        dummyKnockY = 0;
        dummyVelY = 0;
      }
      dummyKnockZ += dummyVelZ * rawDt;
      dummyVelZ *= Math.exp(-5 * rawDt);
      dummyKnockZ = THREE.MathUtils.damp(dummyKnockZ, 0, 2.5, rawDt);
      dummy.root.position.set(0, dummyKnockY, DUMMY_BASE_Z + dummyKnockZ);

      dummyFlash = Math.max(0, dummyFlash - rawDt * 2.8);
      dummy.skinMat.emissive.setHex(0xf43f5e);
      dummy.skinMat.emissiveIntensity = dummyFlash * 0.85;
      dummy.tunicMat.emissive.setHex(0xf43f5e);
      dummy.tunicMat.emissiveIntensity = dummyFlash * 0.85;

      // Damped camera preset transitions
      if (s.cameraTargetPreset) {
        const goal = getCameraPresetCoords(s.cameraTargetPreset);
        _tmpPos.set(...goal.pos);
        _tmpTarget.set(...goal.target);
        camera.position.lerp(_tmpPos, 1 - Math.exp(-6.5 * rawDt));
        controls.target.lerp(_tmpTarget, 1 - Math.exp(-6.5 * rawDt));
        if (camera.position.distanceTo(_tmpPos) < 0.08) {
          s.cameraTargetPreset = null;
        }
      }

      // Undo previous frame's tiny preview shake so OrbitControls never drifts
      if (shakeAppliedX !== 0 || shakeAppliedY !== 0) {
        camera.position.x -= shakeAppliedX;
        camera.position.y -= shakeAppliedY;
        shakeAppliedX = 0;
        shakeAppliedY = 0;
      }

      controls.update();

      // Apply transient recoil camera shake matching Minecraft camerashake
      if (shakeTimeLeft > 0 && s.playing) {
        shakeTimeLeft = Math.max(0, shakeTimeLeft - rawDt);
        const fade = Math.min(1, shakeTimeLeft * 4);
        shakeAppliedX = (Math.random() - 0.5) * shakePower * fade;
        shakeAppliedY = (Math.random() - 0.5) * shakePower * fade;
        camera.position.x += shakeAppliedX;
        camera.position.y += shakeAppliedY;
      }

      renderer.render(scene, camera);

      // Throttled React UI sync so slider & status stay crisp without re-render churn
      uiSyncAccum += rawDt;
      if (uiSyncAccum >= 0.06 || isHit !== lastHitState || stageLabel !== lastStageText) {
        uiSyncAccum = 0;
        lastHitState = isHit;
        lastStageText = stageLabel;
        if (s.scrubT === null) setProgress(normOverall);
        setHitConfirmed(dummyFlash > 0.2);
        setActiveStageLabel(stageLabel);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onOrbitStart);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTex.dispose();
      floorTex.dispose();
      modelCache.forEach((entry) => {
        entry.skill.geometries.forEach((g) => g.dispose());
        entry.skill.materials.forEach((m) => m.dispose());
        entry.skill.texture.dispose();
        entry.ult.geometries.forEach((g) => g.dispose());
        entry.ult.materials.forEach((m) => m.dispose());
        entry.weapon.geometries.forEach((g) => g.dispose());
        entry.weapon.materials.forEach((m) => m.dispose());
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeAbility = ABILITY_BY_ID[selectedId];
  const activeParams = paramsMap[selectedId];

  const handleCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    stateRef.current.cameraTargetPreset = preset;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0B0E14]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="h-full w-full" />

      {webglError && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B0E14] px-6 text-center">
          <p className="text-lg font-semibold text-slate-100">
            3Dビューポートを初期化できませんでした
          </p>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            ブラウザのWebGLが無効か一時的に中断されています。パラメータ調整・コード確認・.mcaddon書き出しは引き続き利用できます。
          </p>
        </div>
      )}

      {/* Minimal Top-Left Specimen Overlay (No pills, no pulsing dots, zero center occlusion) */}
      <div className="pointer-events-none absolute top-5 left-6 z-10 max-w-md">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span style={{ color: activeAbility.accentHex }} className="font-semibold">
            {activeAbility.styleJa}
          </span>
          <span aria-hidden="true">·</span>
          <span>{activeAbility.avatarMotifJa}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{activeStageLabel}</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-100">
          {activeAbility.nameJa}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300/90">
          ウルト予告：{activeAbility.telegraphCueJa}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs tabular-nums text-slate-400">
          <span>
            tag: <code className="font-mono text-slate-200">{activeAbility.roleTag}</code>
          </span>
          <span aria-hidden="true">·</span>
          <span>3D武器：{activeAbility.weapon.nameJa}（{activeParams.weaponDamage} dmg / 溜め{activeParams.weaponSwingDelaySec.toFixed(2)}秒・間隔{activeParams.weaponSwingCooldownSec.toFixed(2)}秒）</span>
          <span aria-hidden="true">·</span>
          <span>HP+{activeParams.bonusHpHearts * 2}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs tabular-nums text-slate-400">
          <span>
            通常：{activeAbility.skill.nameJa}（{activeParams.skill.damage} dmg / {activeParams.skill.hitboxWidth}×{activeParams.skill.hitboxHeight}×{activeParams.skill.hitboxDepth}m）
          </span>
          <span aria-hidden="true">·</span>
          <span>
            奥義：{activeAbility.ult.nameJa}（待機 {activeParams.ult.castTimeSec.toFixed(1)}秒・{activeParams.ultFollowCaster ? '追従→発射' : `前方${activeParams.ultChargeOffsetForward.toFixed(1)}mに固定`} / {activeParams.ult.damage} dmg）
          </span>
        </div>
        {hitConfirmed && (
          <div className="mt-2 inline-block text-xs font-semibold text-rose-400">
            当たり判定一致：ダミーに命中
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock (Solid dark surface — no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-10 flex flex-col items-center px-4">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1.5 rounded-t-md border border-b-0 border-white/10 bg-[#121721]/95 px-3 py-1 text-xs font-medium text-slate-300 transition-colors hover:text-white"
        >
          {dockOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          <span className="whitespace-nowrap">
            {dockOpen ? 'コントロールを隠す (H)' : 'コントロールを表示 (H)'}
          </span>
        </button>

        {dockOpen && (
          <div
            className="pointer-events-auto w-full max-w-[980px] rounded-xl border border-white/10 bg-[#121721]/95 p-3 shadow-2xl"
            style={{ ['--slider-accent' as string]: activeAbility.accentHex }}
          >
            {/* Row 1: 10 Elemental Ability Selector Tabs */}
            <div className="flex flex-col gap-2 border-b border-white/10 pb-2.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="grid flex-1 grid-cols-2 gap-1 sm:grid-cols-5">
                {ABILITIES.map((ab) => {
                  const isActive = ab.id === selectedId;
                  return (
                    <button
                      key={ab.id}
                      type="button"
                      onClick={() => onSelectAbility(ab.id)}
                      className={`truncate whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                        isActive
                          ? 'text-white'
                          : 'bg-white/[0.03] text-slate-400 hover:bg-white/10 hover:text-slate-200'
                      }`}
                      style={
                        isActive
                          ? { backgroundColor: ab.accentHex }
                          : undefined
                      }
                      title={`${ab.styleJa}・${ab.nameJa}`}
                    >
                      {ab.styleJa}・{ab.nameJa}
                    </button>
                  );
                })}
              </div>

              {/* Camera view switchers */}
              <div className="flex items-center gap-1 text-xs">
                {(
                  [
                    ['hero', '全体'],
                    ['front', '正面'],
                    ['side', '横'],
                    ['top', '真上'],
                  ] as [CameraPreset, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCameraPreset(key)}
                    className={`whitespace-nowrap rounded-md px-2 py-1 transition-colors ${
                      cameraPreset === key
                        ? 'bg-white/15 text-white'
                        : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleCameraPreset('hero')}
                  title="カメラを戻す"
                  className="ml-0.5 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/5 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Row 2: Animation Phases + Playback + Hitbox/Dummy toggles */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5">
              {/* Phase buttons */}
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['sequence', '一連再生'],
                    ['ult_charge', 'ウルト前兆'],
                    ['ult_release', 'ウルト発動'],
                    ['skill', '通常スキル'],
                    ['weapon', '専用3D武器'],
                    ['idle', '待機'],
                  ] as [AnimationPhase, string][]
                ).map(([ph, label]) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() => setPhase(ph)}
                    className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      phase === ph
                        ? 'bg-white/15 text-white'
                        : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Play/Pause + Speed + Toggles */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPlaying((p) => !p)}
                  className="flex items-center gap-1 whitespace-nowrap rounded-md bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {playing ? '一時停止' : '再生'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 1.5 : 0.5))
                  }
                  className="whitespace-nowrap rounded-md border border-white/10 px-2 py-1.5 text-xs tabular-nums text-slate-300 transition-colors hover:bg-white/5"
                >
                  {speed.toFixed(1)}x
                </button>

                <button
                  type="button"
                  onClick={() => setShowHitbox((v) => !v)}
                  className={`whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    showHitbox
                      ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                      : 'border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  当たり判定枠
                </button>

                <button
                  type="button"
                  onClick={() => setShowDummy((v) => !v)}
                  className={`whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    showDummy
                      ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                      : 'border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  相手ダミー
                </button>

                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  title={muted ? '効果音を有効にする' : 'ミュートにする'}
                  className="rounded-md border border-white/10 p-1.5 text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
                >
                  {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {/* Row 3: Timeline Scrubber */}
            <div className="mt-2.5 flex items-center gap-3">
              <span className="w-16 shrink-0 text-[11px] text-slate-400">
                タイムライン
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.002}
                value={progress}
                onMouseDown={() => setPlaying(false)}
                onTouchStart={() => setPlaying(false)}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setProgress(val);
                  stateRef.current.scrubT = val;
                }}
                onMouseUp={() => {
                  stateRef.current.scrubT = null;
                }}
                onTouchEnd={() => {
                  stateRef.current.scrubT = null;
                }}
                className="studio-slider flex-1"
                aria-label="アニメーション進行位置"
              />
              <span className="w-11 shrink-0 text-right font-mono text-[11px] tabular-nums text-slate-300">
                {Math.round(progress * 100)}%
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
