import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import { CourseCalculation, ScaleType, StandingTone } from '../types/gpa';
import { SCALE_MAX } from '../utils/gpaCalculator';

interface GpaStage3DProps {
  courses: CourseCalculation[];
  semesterGpa: number;
  cumulativeGpa: number;
  scale: ScaleType;
  targetCgpa: number | null;
  theme: 'light' | 'dark';
  hoveredCourseId: string | null;
  selectedCourseId: string | null;
  onHoverCourse: (id: string | null) => void;
  onSelectCourse: (id: string | null) => void;
  standingTone: StandingTone;
}

type CameraPreset = 'overview' | 'elevation' | 'top';

// Pre-allocated math helpers outside render loop (zero GC)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _colorTarget = new THREE.Color();
const _dummy = new THREE.Object3D();
const _bgLight = new THREE.Color(0xeaf0f7);
const _bgDark = new THREE.Color(0x090e1a);

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createDialTexture(isDark: boolean, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(cx, cy, 30, cx, cy, size * 0.48);
  if (isDark) {
    grad.addColorStop(0, '#1c2a44');
    grad.addColorStop(0.58, '#131d32');
    grad.addColorStop(1, '#0b1220');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.65, '#f1f5f9');
    grad.addColorStop(1, '#dce4ee');
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Calibrated concentric orbital tracks
  const ringRadii = [125, 225, 325, 425, 460];
  for (let idx = 0; idx < ringRadii.length; idx++) {
    const r = ringRadii[idx];
    ctx.strokeStyle = isDark
      ? idx === 2
        ? 'rgba(96, 165, 250, 0.25)'
        : 'rgba(148, 163, 184, 0.16)'
      : idx === 2
      ? 'rgba(37, 99, 235, 0.2)'
      : 'rgba(15, 23, 42, 0.1)';
    ctx.lineWidth = idx === 2 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Precision angular degree ticks around outer perimeter
  const ticks = 96;
  for (let i = 0; i < ticks; i++) {
    const angle = (i / ticks) * Math.PI * 2;
    const isMajor = i % 8 === 0;
    const rInner = isMajor ? 426 : 438;
    const rOuter = 456;
    ctx.strokeStyle = isDark
      ? isMajor
        ? 'rgba(226, 232, 240, 0.45)'
        : 'rgba(148, 163, 184, 0.2)'
      : isMajor
      ? 'rgba(15, 23, 42, 0.34)'
      : 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = isMajor ? 2.5 : 1.25;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * rInner, cy + Math.sin(angle) * rInner);
    ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
    ctx.stroke();
  }

  // Subtle geometric drafting crosshairs
  ctx.strokeStyle = isDark ? 'rgba(96, 165, 250, 0.18)' : 'rgba(37, 99, 235, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 445, cy);
  ctx.lineTo(cx + 445, cy);
  ctx.moveTo(cx, cy - 445);
  ctx.lineTo(cx, cy + 445);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function drawPlaqueTexture(
  canvas: HTMLCanvasElement,
  code: string,
  grade: string,
  isDark: boolean,
  accentHex: number
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Clean beveled plaque card
  ctx.fillStyle = isDark ? '#111a2e' : '#ffffff';
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 16);
  ctx.fill();

  const hexStr = '#' + accentHex.toString(16).padStart(6, '0');
  ctx.strokeStyle = hexStr;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 16);
  ctx.stroke();

  // Grade badge square on right
  ctx.fillStyle = hexStr;
  ctx.beginPath();
  ctx.roundRect(w - 78, 14, 60, h - 28, 10);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(grade, w - 48, h / 2 + 1);

  // Course code on left
  ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a';
  ctx.font = '600 28px "Outfit", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const shortCode = (code.trim().split(/[\s-]+/)[0] || 'COURSE').slice(0, 8).toUpperCase();
  ctx.fillText(shortCode, 20, h / 2 + 1);
}

function getToneColorHex(tone: StandingTone): number {
  switch (tone) {
    case 'distinction':
      return 0x10b981;
    case 'good':
      return 0x2563eb;
    case 'satisfactory':
      return 0xd97706;
    case 'warning':
      return 0xdc2626;
    default:
      return 0x64748b;
  }
}

function getGradeColorHex(ratio: number, valid: boolean): number {
  if (!valid) return 0x94a3b8;
  if (ratio >= 0.875) return 0x10b981;
  if (ratio >= 0.725) return 0x2563eb;
  if (ratio >= 0.5) return 0xd97706;
  return 0xdc2626;
}

function createHexPrismGeometry(radius: number, height: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const sides = 6;
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.036,
    bevelThickness: 0.036,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.036, 0);
  geo.computeVertexNormals();
  return geo;
}

interface PillarRuntime {
  id: string;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshPhysicalMaterial;
  spineMesh: THREE.Mesh;
  spineMat: THREE.MeshStandardMaterial;
  collarMesh: THREE.Mesh;
  capMesh: THREE.Mesh;
  plaqueMesh: THREE.Mesh;
  plaqueCanvas: HTMLCanvasElement;
  plaqueTex: THREE.CanvasTexture;
  plaqueMat: THREE.MeshBasicMaterial;
  lastPlaqueKey: string;
  hitMesh: THREE.Mesh;
  targetHeight: number;
  currentHeight: number;
  targetScaleXZ: number;
  currentScaleXZ: number;
  targetLift: number;
  currentLift: number;
  targetPos: THREE.Vector3;
  targetColor: THREE.Color;
}

export default function GpaStage3D({
  courses,
  semesterGpa,
  scale,
  targetCgpa,
  theme,
  hoveredCourseId,
  selectedCourseId,
  onHoverCourse,
  onSelectCourse,
  standingTone,
}: GpaStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('overview');
  const [autoOrbit, setAutoOrbit] = useState(true);

  const stateRef = useRef({
    courses,
    semesterGpa,
    scale,
    targetCgpa,
    theme,
    hoveredCourseId,
    selectedCourseId,
    standingTone,
    autoOrbit,
  });
  stateRef.current = {
    courses,
    semesterGpa,
    scale,
    targetCgpa,
    theme,
    hoveredCourseId,
    selectedCourseId,
    standingTone,
    autoOrbit,
  };

  const callbacksRef = useRef({ onHoverCourse, onSelectCourse });
  callbacksRef.current = { onHoverCourse, onSelectCourse };

  const cameraPresetRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(0, 3.85, 6.25),
    target: new THREE.Vector3(0, 1.05, 0),
  });

  const applyCameraPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    if (preset === 'overview') {
      cameraPresetRef.current.pos.set(0, 3.85, 6.25);
      cameraPresetRef.current.target.set(0, 1.05, 0);
    } else if (preset === 'elevation') {
      cameraPresetRef.current.pos.set(0, 1.55, 6.9);
      cameraPresetRef.current.target.set(0, 1.15, 0);
    } else {
      cameraPresetRef.current.pos.set(0, 7.6, 2.0);
      cameraPresetRef.current.target.set(0, 0.3, 0);
    }
    cameraPresetRef.current.active = true;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const initialDark = stateRef.current.theme === 'dark';
    scene.background = initialDark ? _bgDark.clone() : _bgLight.clone();
    scene.fog = new THREE.FogExp2(initialDark ? 0x090e1a : 0xeaf0f7, 0.038);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 3.85, 6.25);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 3.5;
    controls.maxDistance = 12;
    controls.minPolarAngle = 0.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.target.set(0, 1.05, 0);
    controls.enablePan = false;
    controls.autoRotate = !isSoftwareGl && stateRef.current.autoOrbit;
    controls.autoRotateSpeed = 0.75;

    const handleControlStart = () => {
      cameraPresetRef.current.active = false;
    };
    controls.addEventListener('start', handleControlStart);

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.35);
    keyLight.position.set(5.5, 9, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const d = 6.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.35);
    rimLight.position.set(-5.5, 4.5, -5.0);
    scene.add(rimLight);

    // Composite Architectural Plinth Group
    const plinthGroup = new THREE.Group();
    scene.add(plinthGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const dialTexLight = createDialTexture(false, maxAniso);
    const dialTexDark = createDialTexture(true, maxAniso);

    const baseStepGeo = new THREE.CylinderGeometry(4.05, 4.25, 0.14, 72);
    const baseStepMat = new THREE.MeshStandardMaterial({
      color: initialDark ? 0x1e293b : 0xcbd5e1,
      roughness: 0.5,
      metalness: 0.4,
    });
    const baseStepMesh = new THREE.Mesh(baseStepGeo, baseStepMat);
    baseStepMesh.position.y = 0.07;
    baseStepMesh.receiveShadow = true;
    plinthGroup.add(baseStepMesh);

    const deckGeo = new THREE.CylinderGeometry(3.8, 3.86, 0.08, 72);
    const deckMat = new THREE.MeshStandardMaterial({
      color: initialDark ? 0x162033 : 0xf8fafc,
      roughness: 0.4,
      metalness: 0.12,
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.position.y = 0.18;
    deckMesh.receiveShadow = true;
    plinthGroup.add(deckMesh);

    const dialPlaneGeo = new THREE.CircleGeometry(3.74, 72);
    dialPlaneGeo.rotateX(-Math.PI / 2);
    const dialPlaneMat = new THREE.MeshStandardMaterial({
      map: initialDark ? dialTexDark : dialTexLight,
      roughness: 0.6,
      metalness: 0.06,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const dialPlane = new THREE.Mesh(dialPlaneGeo, dialPlaneMat);
    dialPlane.position.y = 0.222;
    dialPlane.receiveShadow = true;
    plinthGroup.add(dialPlane);

    const rimBezelGeo = new THREE.TorusGeometry(3.84, 0.048, 16, 96);
    rimBezelGeo.rotateX(Math.PI / 2);
    const rimBezelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.18,
      metalness: 0.92,
    });
    const rimBezel = new THREE.Mesh(rimBezelGeo, rimBezelMat);
    rimBezel.position.y = 0.21;
    plinthGroup.add(rimBezel);

    // Central Kinetic GPA Astrolabe (7 composite parts, anchored at (0, 0.22, -0.78))
    const monolithGroup = new THREE.Group();
    monolithGroup.position.set(0, 0.22, -0.78);
    scene.add(monolithGroup);

    const monoPedestalGeo = new THREE.CylinderGeometry(0.72, 0.88, 0.16, 36);
    const monoPedestalMat = new THREE.MeshStandardMaterial({
      color: initialDark ? 0x263248 : 0x334155,
      roughness: 0.34,
      metalness: 0.74,
    });
    const monoPedestal = new THREE.Mesh(monoPedestalGeo, monoPedestalMat);
    monoPedestal.position.y = 0.08;
    monoPedestal.castShadow = true;
    monoPedestal.receiveShadow = true;
    monolithGroup.add(monoPedestal);

    const monoCollarGeo = new THREE.TorusGeometry(0.6, 0.042, 16, 48);
    monoCollarGeo.rotateX(Math.PI / 2);
    const monoCollarMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.18,
      metalness: 0.94,
    });
    const monoCollar = new THREE.Mesh(monoCollarGeo, monoCollarMat);
    monoCollar.position.y = 0.17;
    monolithGroup.add(monoCollar);

    const monoCoreGeo = createHexPrismGeometry(0.46, 1.0);
    const monoCoreMat = new THREE.MeshPhysicalMaterial({
      color: getToneColorHex(stateRef.current.standingTone),
      emissive: getToneColorHex(stateRef.current.standingTone),
      emissiveIntensity: 0.18,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const monoCore = new THREE.Mesh(monoCoreGeo, monoCoreMat);
    monoCore.position.y = 0.16;
    monoCore.castShadow = true;
    monoCore.receiveShadow = true;
    monolithGroup.add(monoCore);

    // Floating Crown Jewel above Monolith
    const crownJewelGeo = new THREE.OctahedronGeometry(0.24, 0);
    const crownJewelMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.25,
      roughness: 0.12,
      metalness: 0.88,
      clearcoat: 0.9,
    });
    const crownJewel = new THREE.Mesh(crownJewelGeo, crownJewelMat);
    monolithGroup.add(crownJewel);

    const monoCrownGeo = createHexPrismGeometry(0.5, 0.07);
    const monoCrownMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.9,
    });
    const monoCrown = new THREE.Mesh(monoCrownGeo, monoCrownMat);
    monoCrown.castShadow = true;
    monolithGroup.add(monoCrown);

    // Dual Counter-Rotating Astrolabe Gimbal Rings
    const gimbalOuterGeo = new THREE.TorusGeometry(0.84, 0.024, 14, 72);
    const gimbalOuterMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 0.28,
      roughness: 0.2,
      metalness: 0.88,
    });
    const gimbalOuter = new THREE.Mesh(gimbalOuterGeo, gimbalOuterMat);
    gimbalOuter.rotation.x = Math.PI * 0.36;
    monolithGroup.add(gimbalOuter);

    const gimbalInnerGeo = new THREE.TorusGeometry(0.68, 0.018, 12, 64);
    const gimbalInnerMat = new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.22,
      metalness: 0.92,
    });
    const gimbalInner = new THREE.Mesh(gimbalInnerGeo, gimbalInnerMat);
    gimbalInner.rotation.y = Math.PI * 0.25;
    monolithGroup.add(gimbalInner);

    // Target CGPA Indicator Ring
    const targetRingGeo = new THREE.TorusGeometry(0.62, 0.02, 12, 64);
    targetRingGeo.rotateX(Math.PI / 2);
    const targetRingMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.78,
    });
    const targetRing = new THREE.Mesh(targetRingGeo, targetRingMat);
    targetRing.visible = false;
    monolithGroup.add(targetRing);

    // Highlight Spotlight Ring on Deck beneath hovered/selected pillar
    const focusRingGeo = new THREE.RingGeometry(0.36, 0.45, 32);
    focusRingGeo.rotateX(-Math.PI / 2);
    const focusRingMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const focusRing = new THREE.Mesh(focusRingGeo, focusRingMat);
    focusRing.position.y = 0.232;
    focusRing.visible = false;
    scene.add(focusRing);

    // Subtle Instanced Orbital Motes (36 faceted motes)
    const moteCount = 36;
    const moteGeo = new THREE.OctahedronGeometry(0.032, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.6,
    });
    const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    moteMesh.frustumCulled = false;
    const moteParams = Array.from({ length: moteCount }, (_, i) => ({
      radius: 2.3 + (i % 5) * 0.35,
      speed: (i % 2 === 0 ? 1 : -1) * (0.12 + (i % 7) * 0.025),
      phase: (i / moteCount) * Math.PI * 2,
      baseY: 0.75 + (i % 6) * 0.36,
      amp: 0.14 + (i % 4) * 0.04,
    }));
    scene.add(moteMesh);

    // Course Pillars container & shared geometries
    const pillarsContainer = new THREE.Group();
    pillarsContainer.position.y = 0.22;
    scene.add(pillarsContainer);

    const sharedPillarBodyGeo = createHexPrismGeometry(0.28, 1.0);
    const sharedSpineGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.92, 12);
    sharedSpineGeo.translate(0, 0.46, 0);
    const sharedShoeGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.09, 6);
    const sharedCollarGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.055, 6);
    const sharedCapGeo = new THREE.CylinderGeometry(0.24, 0.29, 0.065, 6);
    const sharedPlaqueGeo = new THREE.PlaneGeometry(0.7, 0.23);
    const sharedHitGeo = new THREE.BoxGeometry(0.72, 2.8, 0.72);

    const sharedShoeMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.68,
    });
    const sharedMetalMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.92,
    });
    const sharedHitMat = new THREE.MeshBasicMaterial({ visible: false });

    const pillarMap = new Map<string, PillarRuntime>();

    function syncPillars() {
      const { courses: list, scale: activeScale, theme: activeTheme } = stateRef.current;
      const maxScale = SCALE_MAX[activeScale];
      const isDark = activeTheme === 'dark';
      const activeIds = new Set(list.map((c) => c.id));

      for (const [id, runtime] of pillarMap.entries()) {
        if (!activeIds.has(id)) {
          pillarsContainer.remove(runtime.group);
          runtime.bodyMat.dispose();
          runtime.spineMat.dispose();
          runtime.plaqueTex.dispose();
          runtime.plaqueMat.dispose();
          pillarMap.delete(id);
        }
      }

      const count = list.length;
      const arcRadius = count <= 4 ? 2.25 : Math.min(2.95, 2.05 + count * 0.15);
      const maxSpan = Math.min(Math.PI * 0.94, Math.max(0.45, (count - 1) * 0.4));

      list.forEach((course, idx) => {
        const ratio = course.creditsValid ? course.gradePoint / maxScale : 0.12;
        const accentHex = getGradeColorHex(ratio, course.creditsValid);

        let runtime = pillarMap.get(course.id);
        if (!runtime) {
          const group = new THREE.Group();

          const shoeMesh = new THREE.Mesh(sharedShoeGeo, sharedShoeMat);
          shoeMesh.position.y = 0.045;
          shoeMesh.castShadow = true;
          shoeMesh.receiveShadow = true;
          group.add(shoeMesh);

          const bodyMat = new THREE.MeshPhysicalMaterial({
            color: accentHex,
            emissive: 0x000000,
            emissiveIntensity: 0,
            roughness: 0.22,
            metalness: 0.08,
            clearcoat: 0.85,
            clearcoatRoughness: 0.12,
            transparent: true,
            opacity: 0.9,
          });
          const bodyMesh = new THREE.Mesh(sharedPillarBodyGeo, bodyMat);
          bodyMesh.position.y = 0.09;
          bodyMesh.castShadow = true;
          bodyMesh.receiveShadow = true;
          group.add(bodyMesh);

          const spineMat = new THREE.MeshStandardMaterial({
            color: accentHex,
            emissive: accentHex,
            emissiveIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.3,
          });
          const spineMesh = new THREE.Mesh(sharedSpineGeo, spineMat);
          spineMesh.position.y = 0.12;
          group.add(spineMesh);

          const collarMesh = new THREE.Mesh(sharedCollarGeo, sharedMetalMat);
          collarMesh.castShadow = true;
          group.add(collarMesh);

          const capMesh = new THREE.Mesh(sharedCapGeo, sharedMetalMat);
          capMesh.castShadow = true;
          group.add(capMesh);

          // Museum-style angled nameplate in front of pillar base
          const plaqueCanvas = document.createElement('canvas');
          plaqueCanvas.width = 256;
          plaqueCanvas.height = 84;
          drawPlaqueTexture(plaqueCanvas, course.name, course.gradeLetter, isDark, accentHex);
          const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
          plaqueTex.colorSpace = THREE.SRGBColorSpace;
          plaqueTex.anisotropy = Math.max(1, maxAniso);
          const plaqueMat = new THREE.MeshBasicMaterial({
            map: plaqueTex,
            transparent: true,
          });
          const plaqueMesh = new THREE.Mesh(sharedPlaqueGeo, plaqueMat);
          plaqueMesh.position.set(0, 0.12, -0.52);
          plaqueMesh.rotation.set(-Math.PI * 0.28, Math.PI, 0);
          group.add(plaqueMesh);

          const hitMesh = new THREE.Mesh(sharedHitGeo, sharedHitMat);
          hitMesh.position.y = 1.4;
          hitMesh.layers.set(1);
          hitMesh.userData.courseId = course.id;
          group.add(hitMesh);

          pillarsContainer.add(group);

          runtime = {
            id: course.id,
            group,
            bodyMesh,
            bodyMat,
            spineMesh,
            spineMat,
            collarMesh,
            capMesh,
            plaqueMesh,
            plaqueCanvas,
            plaqueTex,
            plaqueMat,
            lastPlaqueKey: `${course.name}|${course.gradeLetter}|${isDark}|${accentHex}`,
            hitMesh,
            targetHeight: 0.5,
            currentHeight: 0.1,
            targetScaleXZ: 1,
            currentScaleXZ: 1,
            targetLift: 0,
            currentLift: 0,
            targetPos: new THREE.Vector3(),
            targetColor: new THREE.Color(accentHex),
          };
          pillarMap.set(course.id, runtime);
        } else {
          const plaqueKey = `${course.name}|${course.gradeLetter}|${isDark}|${accentHex}`;
          if (runtime.lastPlaqueKey !== plaqueKey) {
            runtime.lastPlaqueKey = plaqueKey;
            drawPlaqueTexture(
              runtime.plaqueCanvas,
              course.name,
              course.gradeLetter,
              isDark,
              accentHex
            );
            runtime.plaqueTex.needsUpdate = true;
          }
        }

        const t = count === 1 ? 0.5 : idx / (count - 1);
        const angle = (t - 0.5) * maxSpan;
        const px = Math.sin(angle) * arcRadius;
        const pz = Math.cos(angle) * arcRadius * 0.72 + 0.35;
        runtime.targetPos.set(px, 0, pz);

        runtime.targetHeight = 0.28 + ratio * 2.1;
        const creditRatio = course.creditsValid
          ? THREE.MathUtils.clamp(course.credits / 5.0, 0.3, 1.2)
          : 0.65;
        runtime.targetScaleXZ = 0.78 + creditRatio * 0.34;
        runtime.targetColor.setHex(accentHex);
      });
    }

    // Raycasting setup (Layer 1 only, throttled pointermove)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let lastRaycast = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getHitCourseId = (): string | null => {
      raycaster.setFromCamera(pointer, camera);
      const hitTargets: THREE.Object3D[] = [];
      pillarMap.forEach((p) => hitTargets.push(p.hitMesh));
      const intersects = raycaster.intersectObjects(hitTargets, false);
      if (intersects.length > 0) {
        return (intersects[0].object.userData.courseId as string) ?? null;
      }
      return null;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycast < 45) return;
      lastRaycast = now;
      updatePointer(e);
      const hitId = getHitCourseId();
      canvas.style.cursor = hitId ? 'pointer' : 'grab';
      if (hitId !== stateRef.current.hoveredCourseId) {
        callbacksRef.current.onHoverCourse(hitId);
      }
    };

    const onPointerLeave = () => {
      canvas.style.cursor = 'default';
      if (stateRef.current.hoveredCourseId !== null) {
        callbacksRef.current.onHoverCourse(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;
      updatePointer(e);
      const hitId = getHitCourseId();
      if (hitId) {
        callbacksRef.current.onSelectCourse(
          stateRef.current.selectedCourseId === hitId ? null : hitId
        );
      } else if (stateRef.current.selectedCourseId !== null) {
        callbacksRef.current.onSelectCourse(null);
      }
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    // Resize observer (deferred via rAF + updateStyle=false)
    let resizeRafId = 0;
    let lastWidth = width;
    let lastHeight = height;
    const handleResize = () => {
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        if (disposed || !container) return;
        const w = Math.max(container.clientWidth, 300);
        const h = Math.max(container.clientHeight, 300);
        if (w === lastWidth && h === lastHeight) return;
        lastWidth = w;
        lastHeight = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let currentMonoHeight = 0.5;
    let currentTargetRingY = 1.5;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const {
        semesterGpa: gpa,
        scale: activeScale,
        targetCgpa: tCgpa,
        theme: activeTheme,
        hoveredCourseId: hoveredId,
        selectedCourseId: selectedId,
        standingTone: tone,
        autoOrbit: wantOrbit,
      } = stateRef.current;

      controls.autoRotate = !isSoftwareGl && wantOrbit && !hoveredId;
      syncPillars();

      const isDark = activeTheme === 'dark';
      const targetBg = isDark ? _bgDark : _bgLight;
      (scene.background as THREE.Color).lerp(targetBg, 1 - Math.exp(-8 * delta));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }

      if (dialPlaneMat.map !== (isDark ? dialTexDark : dialTexLight)) {
        dialPlaneMat.map = isDark ? dialTexDark : dialTexLight;
        dialPlaneMat.needsUpdate = true;
        deckMat.color.setHex(isDark ? 0x162033 : 0xf8fafc);
        baseStepMat.color.setHex(isDark ? 0x1e293b : 0xcbd5e1);
        monoPedestalMat.color.setHex(isDark ? 0x263248 : 0x334155);
      }

      // Monolith + Astrolabe animation
      const maxScale = SCALE_MAX[activeScale];
      const gpaRatio = THREE.MathUtils.clamp(gpa / maxScale, 0.08, 1.0);
      const targetMonoH = 0.4 + gpaRatio * 2.15;
      currentMonoHeight = THREE.MathUtils.damp(currentMonoHeight, targetMonoH, 7.5, delta);
      monoCore.scale.set(1, currentMonoHeight, 1);
      monoCrown.position.y = 0.16 + currentMonoHeight + 0.035;

      crownJewel.position.y = monoCrown.position.y + 0.36 + Math.sin(elapsed * 2.1) * 0.04;
      crownJewel.rotation.y = elapsed * 0.75;

      _colorTarget.setHex(getToneColorHex(tone));
      monoCoreMat.color.lerp(_colorTarget, 1 - Math.exp(-7 * delta));
      monoCoreMat.emissive.copy(monoCoreMat.color);
      crownJewelMat.emissive.copy(monoCoreMat.color);

      gimbalOuter.position.y = 0.16 + currentMonoHeight * 0.65 + Math.sin(elapsed * 1.4) * 0.03;
      gimbalOuter.rotation.z = elapsed * 0.42;
      gimbalOuter.rotation.y = Math.sin(elapsed * 0.35) * 0.28;

      gimbalInner.position.y = gimbalOuter.position.y;
      gimbalInner.rotation.x = elapsed * 0.55;
      gimbalInner.rotation.z = -elapsed * 0.3;

      if (tCgpa !== null && tCgpa >= 0 && tCgpa <= maxScale) {
        targetRing.visible = true;
        const targetRatio = THREE.MathUtils.clamp(tCgpa / maxScale, 0.08, 1.0);
        const targetY = 0.16 + (0.4 + targetRatio * 2.15);
        currentTargetRingY = THREE.MathUtils.damp(currentTargetRingY, targetY, 8, delta);
        targetRing.position.y = currentTargetRingY;
        const s = 1 + Math.sin(elapsed * 2.4) * 0.025;
        targetRing.scale.set(s, 1, s);
      } else {
        targetRing.visible = false;
      }

      // Update instanced orbital motes
      for (let i = 0; i < moteCount; i++) {
        const m = moteParams[i];
        const ang = m.phase + elapsed * m.speed;
        _dummy.position.set(
          Math.cos(ang) * m.radius,
          m.baseY + Math.sin(elapsed * 1.2 + m.phase) * m.amp,
          Math.sin(ang) * m.radius
        );
        _dummy.rotation.set(elapsed * 0.5, ang, 0);
        _dummy.updateMatrix();
        moteMesh.setMatrixAt(i, _dummy.matrix);
      }
      moteMesh.instanceMatrix.needsUpdate = true;

      // Update Course Pillars & Active Selection Ring
      const activeId = hoveredId ?? selectedId;
      let activePillar: PillarRuntime | undefined;

      pillarMap.forEach((p) => {
        const isHighlighted = p.id === hoveredId || p.id === selectedId;
        if (p.id === activeId) activePillar = p;

        p.targetLift = isHighlighted ? 0.28 : 0;
        p.currentLift = THREE.MathUtils.damp(p.currentLift, p.targetLift, 11, delta);
        p.currentHeight = THREE.MathUtils.damp(p.currentHeight, p.targetHeight, 8, delta);
        p.currentScaleXZ = THREE.MathUtils.damp(p.currentScaleXZ, p.targetScaleXZ, 8, delta);

        p.group.position.x = THREE.MathUtils.damp(p.group.position.x, p.targetPos.x, 8, delta);
        p.group.position.z = THREE.MathUtils.damp(p.group.position.z, p.targetPos.z, 8, delta);
        p.group.position.y = p.currentLift;

        const lookAngle = Math.atan2(-p.group.position.x, -p.group.position.z);
        p.group.rotation.y = lookAngle;

        p.bodyMesh.scale.set(p.currentScaleXZ, p.currentHeight, p.currentScaleXZ);
        p.spineMesh.scale.set(1, p.currentHeight, 1);
        p.collarMesh.position.y = 0.09 + p.currentHeight * 0.5;
        p.collarMesh.scale.set(p.currentScaleXZ, 1, p.currentScaleXZ);
        p.capMesh.position.y = 0.09 + p.currentHeight + 0.055;
        p.capMesh.scale.set(p.currentScaleXZ, 1, p.currentScaleXZ);

        p.bodyMat.color.lerp(p.targetColor, 1 - Math.exp(-8 * delta));
        p.spineMat.color.copy(p.bodyMat.color);
        p.spineMat.emissive.copy(p.bodyMat.color);

        if (isHighlighted) {
          p.bodyMat.emissive.copy(p.bodyMat.color);
          p.bodyMat.emissiveIntensity = THREE.MathUtils.damp(
            p.bodyMat.emissiveIntensity,
            0.38,
            10,
            delta
          );
          p.spineMat.emissiveIntensity = 1.1;
        } else {
          p.bodyMat.emissiveIntensity = THREE.MathUtils.damp(
            p.bodyMat.emissiveIntensity,
            0.06,
            10,
            delta
          );
          p.spineMat.emissiveIntensity = 0.5;
        }
      });

      if (activePillar) {
        focusRing.visible = true;
        focusRing.position.x = activePillar.group.position.x;
        focusRing.position.z = activePillar.group.position.z;
        focusRingMat.color.copy(activePillar.targetColor);
      } else {
        focusRing.visible = false;
      }

      if (cameraPresetRef.current.active) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          cameraPresetRef.current.pos.x,
          6,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          cameraPresetRef.current.pos.y,
          6,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          cameraPresetRef.current.pos.z,
          6,
          delta
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          cameraPresetRef.current.target.x,
          6,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          cameraPresetRef.current.target.y,
          6,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          cameraPresetRef.current.target.z,
          6,
          delta
        );

        _vec3A.copy(camera.position).sub(cameraPresetRef.current.pos);
        _vec3B.copy(controls.target).sub(cameraPresetRef.current.target);
        if (_vec3A.lengthSq() < 0.0005 && _vec3B.lengthSq() < 0.0005) {
          cameraPresetRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(resizeRafId);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      pillarMap.forEach((p) => {
        p.bodyMat.dispose();
        p.spineMat.dispose();
        p.plaqueTex.dispose();
        p.plaqueMat.dispose();
      });
      pillarMap.clear();
      sharedPillarBodyGeo.dispose();
      sharedSpineGeo.dispose();
      sharedShoeGeo.dispose();
      sharedCollarGeo.dispose();
      sharedCapGeo.dispose();
      sharedPlaqueGeo.dispose();
      sharedHitGeo.dispose();
      sharedShoeMat.dispose();
      sharedMetalMat.dispose();
      sharedHitMat.dispose();

      moteGeo.dispose();
      moteMat.dispose();
      focusRingGeo.dispose();
      focusRingMat.dispose();

      baseStepGeo.dispose();
      baseStepMat.dispose();
      deckGeo.dispose();
      deckMat.dispose();
      dialPlaneGeo.dispose();
      dialPlaneMat.dispose();
      rimBezelGeo.dispose();
      rimBezelMat.dispose();
      dialTexLight.dispose();
      dialTexDark.dispose();

      monoPedestalGeo.dispose();
      monoPedestalMat.dispose();
      monoCollarGeo.dispose();
      monoCollarMat.dispose();
      monoCoreGeo.dispose();
      monoCoreMat.dispose();
      crownJewelGeo.dispose();
      crownJewelMat.dispose();
      monoCrownGeo.dispose();
      monoCrownMat.dispose();
      gimbalOuterGeo.dispose();
      gimbalOuterMat.dispose();
      gimbalInnerGeo.dispose();
      gimbalInnerMat.dispose();
      targetRingGeo.dispose();
      targetRingMat.dispose();
      envTexture.dispose();

      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  const inspectedId = hoveredCourseId ?? selectedCourseId;
  const inspectedCourse = courses.find((c) => c.id === inspectedId) ?? null;

  return (
    <div className="relative w-full h-[400px] sm:h-[450px] lg:h-[510px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#EAF0F7] dark:bg-[#090E1A] surface-3d">
      <div ref={mountRef} className="w-full h-full" aria-label="Interactive 3D GPA sculpture stage" />

      {contextLost && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-100 dark:bg-slate-900">
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            3D Viewport Paused
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Graphics context was suspended. Your GPA calculations remain live below.
          </p>
        </div>
      )}

      {/* Top-Left Readout & Inspected Course Card */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 flex items-start justify-between gap-3">
        <div className="pointer-events-auto rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-sm">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            3D Kinetic Orrery · {courses.length} {courses.length === 1 ? 'Course' : 'Courses'}
          </div>
          <div className="mt-0.5 flex items-baseline gap-2.5">
            <span className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-slate-100">
              {semesterGpa.toFixed(2)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Semester / {SCALE_MAX[scale].toFixed(1)}
            </span>
            {targetCgpa !== null && targetCgpa >= 0 && targetCgpa <= SCALE_MAX[scale] && (
              <>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono-tabular text-xs font-medium text-amber-700 dark:text-amber-400">
                  Target Ring {targetCgpa.toFixed(2)}
                </span>
              </>
            )}
          </div>
        </div>

        {inspectedCourse && (
          <div className="pointer-events-auto max-w-[245px] rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-900/95 px-3.5 py-2.5 shadow-sm">
            <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {inspectedCourse.name.trim() || 'Untitled Course'}
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono-tabular text-xs text-slate-600 dark:text-slate-300">
              <span>Grade {inspectedCourse.gradeLetter}</span>
              <span aria-hidden="true">·</span>
              <span>{inspectedCourse.creditsValid ? inspectedCourse.credits.toFixed(1) : '0.0'} cr</span>
              <span aria-hidden="true">·</span>
              <span>{inspectedCourse.qualityPoints.toFixed(2)} pts</span>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
        >
          {dockCollapsed ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{dockCollapsed ? 'Show Camera Controls' : 'Hide Controls'}</span>
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-md">
            {(
              [
                { id: 'overview', label: '3D Overview' },
                { id: 'elevation', label: 'Front Arc' },
                { id: 'top', label: 'Top Orrery' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyCameraPreset(preset.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activePreset === preset.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {preset.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setAutoOrbit((v) => !v)}
              aria-pressed={autoOrbit}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                autoOrbit
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {autoOrbit ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoOrbit ? 'Orbit On' : 'Orbit Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => applyCameraPreset('overview')}
              title="Reset camera angle"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Recenter</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
