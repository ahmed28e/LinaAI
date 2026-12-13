import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const DENSITY_MAP = {
  medium: { brainPts: 65000, dustPts: 1200, synapseNodes: 95 },
  high: { brainPts: 120000, dustPts: 2200, synapseNodes: 150 },
  ultra: { brainPts: 210000, dustPts: 3400, synapseNodes: 220 },
};

const STATE_PALETTES = {
  idle: {
    cyan: new THREE.Color('#00f2ff'),
    warm: new THREE.Color('#ff6e40'),
    ring: new THREE.Color('#38bdf8'),
  },
  listening: {
    cyan: new THREE.Color('#22f7ff'),
    warm: new THREE.Color('#ff8a50'),
    ring: new THREE.Color('#00e5ff'),
  },
  speaking: {
    cyan: new THREE.Color('#5efcff'),
    warm: new THREE.Color('#ff9e5e'),
    ring: new THREE.Color('#7dd3fc'),
  },
  thinking: {
    cyan: new THREE.Color('#38bdf8'),
    warm: new THREE.Color('#ff5722'),
    ring: new THREE.Color('#c084fc'),
  },
  executing: {
    cyan: new THREE.Color('#10b981'),
    warm: new THREE.Color('#ffb703'),
    ring: new THREE.Color('#34d399'),
  },
  connecting: {
    cyan: new THREE.Color('#60a5fa'),
    warm: new THREE.Color('#f97316'),
    ring: new THREE.Color('#818cf8'),
  },
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Deterministic smooth 3D trigonometric cortical fold field (sulci / gyri).
 */
function corticalFoldNoise(x, y, z) {
  const f1 = Math.sin(x * 7.2 + Math.cos(y * 6.5)) * Math.cos(z * 6.8 + Math.sin(x * 5.1));
  const f2 = Math.sin(y * 11.4 - z * 9.6) * Math.cos(x * 10.2 + y * 8.4);
  const f3 = Math.cos(z * 16.0 + x * 14.0 - y * 12.0);
  const raw = f1 * 0.55 + f2 * 0.32 + f3 * 0.13;
  return raw;
}

/**
 * Evaluates a point inside/on a sculpted 3D human brain (two hemispheres + cerebellum + brainstem).
 */
function sampleBrainPoint(partRoll) {
  // partRoll in [0..1]: 0..0.80 cerebrum, 0.80..0.93 cerebellum, 0.93..1.0 brainstem
  if (partRoll < 0.80) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const u = Math.random() * Math.PI * 2;
    const cosPhi = Math.random() * 2 - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));

    // Shell-biased radius so cortical folds look crisp while keeping rich inner volume
    const r = Math.random() < 0.72 ? 0.94 + Math.random() * 0.08 : 0.48 + Math.random() * 0.46;

    let nx = sinPhi * Math.cos(u);
    let ny = cosPhi;
    let nz = sinPhi * Math.sin(u);

    // Flatten medial wall cleanly to form the longitudinal fissure between hemispheres
    if (side * nx < 0) {
      nx *= 0.08;
    }

    // Anatomical cerebrum proportions: elongated front-to-back (Z), arched top, temporal bulge
    let x = nx * 0.64 * r + side * 0.055;
    let y = ny * 0.62 * r + 0.14;
    let z = nz * 0.92 * r;

    // Frontal lobe taper (+Z) & occipital lobe rounding (-Z)
    if (z > 0.2) {
      const ft = (z - 0.2) / 0.75;
      x *= 1.0 - 0.24 * ft * ft;
      y -= 0.06 * ft;
    }
    // Temporal lobe downward curve on sides
    if (ny < 0 && Math.abs(x) > 0.28 && z > -0.25 && z < 0.45) {
      y -= 0.12 * (1.0 - Math.abs(z - 0.1) / 0.45);
    }
    // Slight concave base under frontal/occipital lobes
    if (y < -0.22 && z < -0.15) {
      y += 0.14 * clamp((-z - 0.15) / 0.7, 0, 1);
    }

    const fold = corticalFoldNoise(x * 1.4, y * 1.4, z * 1.4);
    const ridgeMask = Math.exp(-Math.pow(fold * 3.1, 2)); // Bright cortical circuit traces along sulci edges!
    x += nx * fold * 0.045;
    y += ny * fold * 0.045;
    z += nz * fold * 0.045;

    // Warm frontal/anterior blend vs cool posterior cyan (matches reference image)
    const warmBlend = clamp((z + 0.15) / 0.85, 0, 1);
    return { x, y, z, ridge: ridgeMask, warmBlend, part: 0 };
  }

  if (partRoll < 0.93) {
    // Cerebellum tucked neatly under occipital lobe (back-bottom)
    const u = Math.random() * Math.PI * 2;
    const cosPhi = Math.random() * 2 - 1;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const r = Math.random() < 0.78 ? 0.94 + Math.random() * 0.06 : 0.5 + Math.random() * 0.44;

    const lx = sinPhi * Math.cos(u) * 0.46 * r;
    const ly = cosPhi * 0.26 * r - 0.36;
    const lz = sinPhi * Math.sin(u) * 0.34 * r - 0.42;

    // Horizontal folia striations characteristic of the cerebellum
    const folia = Math.pow(0.5 + 0.5 * Math.sin(ly * 62.0), 3.0);
    return { x: lx, y: ly, z: lz, ridge: 0.45 + folia * 0.55, warmBlend: 0.06, part: 1 };
  }

  // Brainstem descending cleanly below center-back
  const t = Math.random(); // 0 top -> 1 bottom
  const ang = Math.random() * Math.PI * 2;
  const rad = (0.14 - t * 0.055) * (0.7 + 0.3 * Math.random());
  const x = Math.cos(ang) * rad;
  const y = -0.32 - t * 0.68;
  const z = Math.sin(ang) * rad - 0.12 - t * 0.16;
  const rung = Math.pow(0.5 + 0.5 * Math.sin(t * 36.0), 4.0);
  return { x, y, z, ridge: 0.35 + rung * 0.65, warmBlend: 0.04, part: 2 };
}

function createParameterRingTexture(seedOffset = 0, accentHex = '#00f2ff') {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.lineTo(canvas.width, 18);
  ctx.moveTo(0, 78);
  ctx.lineTo(canvas.width, 78);
  ctx.stroke();

  const tokens = [
    'LINA::NEURAL_CORE_360',
    'SYNAPSE_FLUX::ACTIVE',
    'ANTIGRAVITY::ACP_V1',
    'MYAGENTAI::WIN_LINK',
    'GEMINI_3.8::THINKING',
    'TENSOR[4096x4096]',
    '0xFA82::CORTEX_SYNC',
    'WORKSTATION::ONLINE',
  ];

  ctx.font = '700 18px "Consolas", "Courier New", monospace';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < 64; i++) {
    const x = i * 32;
    const isMajor = i % 4 === 0;
    ctx.globalAlpha = isMajor ? 0.92 : 0.36;
    ctx.fillStyle = isMajor ? '#e0ffff' : accentHex;
    ctx.fillRect(x, isMajor ? 22 : 28, 2, isMajor ? 16 : 8);

    if (i % 8 === 0) {
      const label = tokens[(Math.floor(i / 8) + seedOffset) % tokens.length];
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = '#d8f8ff';
      ctx.fillText(label, x + 8, 52);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Full 360° 3D AI Brain Workstation Hologram Scene.
 * Features sculpted dual hemispheres + cerebellum + brainstem, glowing cortical circuit lines,
 * synaptic firing flare nodes, 360° orbiting gyroscopic rings, background PCB circuit traces
 * with travelling data packets, and audio-reactive GPU shaders.
 */
export class CyberFaceScene {
  constructor(container, density = 'high') {
    this.container = container;
    this.density = density;
    this.state = 'idle';

    this.targetCyan = STATE_PALETTES.idle.cyan.clone();
    this.targetWarm = STATE_PALETTES.idle.warm.clone();
    this.targetRing = STATE_PALETTES.idle.ring.clone();

    this.mouseTarget = new THREE.Vector2(0, 0);
    this.mouseCurrent = new THREE.Vector2(0, 0);
    this.dragOrbitOffset = new THREE.Vector2(0, 0);
    this.isDragging = false;
    this.lastPointer = new THREE.Vector2(0, 0);

    this.bootProgress = 0;
    this.bootTarget = 1;
    this.pulseImpulse = 0;

    this.audioLevels = {
      micLevel: 0,
      voiceLevel: 0,
      voiceLow: 0,
      voiceMid: 0,
      voiceHigh: 0,
    };

    this._disposed = false;
    this._paused = false;
    this._rafId = 0;
    this._timer = new THREE.Timer();
    this._initScene();
    this._buildBrainCore();
    this._buildSynapseNodesAndArcs();
    this._buildOrbitingWorkstationRings();
    this._buildCircuitBoardBackdrop();
    this._buildHoloRadarFloor();
    this._buildAmbientConstellations();
    this._bindEvents();
    this._animate();
  }

  _initScene() {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(320, this.container.clientHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#030917');
    this.scene.fog = new THREE.FogExp2('#030917', 0.065);

    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 45);
    this.camera.position.set(0, 0.25, 5.45);
    this.camera.lookAt(0, 0.02, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.container.appendChild(this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.46, 0.38);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Brain centerpiece spins full 360° smoothly inside workstation
    this.workstationGroup = new THREE.Group();
    this.workstationGroup.position.set(0, 0.18, 0);
    this.scene.add(this.workstationGroup);

    this.brainGroup = new THREE.Group();
    // Initial iconic side-3/4 angle showing cyan back + warm orange front, then orbits 360°
    this.brainGroup.rotation.y = 0.85;
    this.workstationGroup.add(this.brainGroup);
  }

  _buildBrainCore() {
    if (this.brainPoints) {
      this.brainGroup.remove(this.brainPoints);
      this.brainPoints.geometry.dispose();
      this.brainPoints.material.dispose();
    }

    const spec = DENSITY_MAP[this.density] || DENSITY_MAP.high;
    const count = spec.brainPts;

    const positions = new Float32Array(count * 3);
    const meta = new Float32Array(count * 3); // [ridge, warmBlend, seed]
    const chaosSeeds = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const pt = sampleBrainPoint(Math.random());
      positions[i * 3] = pt.x;
      positions[i * 3 + 1] = pt.y;
      positions[i * 3 + 2] = pt.z;

      meta[i * 3] = pt.ridge;
      meta[i * 3 + 1] = pt.warmBlend;
      meta[i * 3 + 2] = Math.random();

      chaosSeeds[i * 3] = Math.random();
      chaosSeeds[i * 3 + 1] = Math.random();
      chaosSeeds[i * 3 + 2] = Math.random();
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aMeta', new THREE.BufferAttribute(meta, 3));
    geom.setAttribute('aSeed', new THREE.BufferAttribute(chaosSeeds, 3));

    this.brainUniforms = {
      uTime: { value: 0 },
      uBoot: { value: 0 },
      uSpeak: { value: 0 },
      uMic: { value: 0 },
      uThink: { value: 0 },
      uPulse: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      uCyan: { value: this.targetCyan.clone() },
      uWarm: { value: this.targetWarm.clone() },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.brainUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aMeta;
        attribute vec3 aSeed;

        uniform float uTime;
        uniform float uBoot;
        uniform float uSpeak;
        uniform float uMic;
        uniform float uThink;
        uniform float uPulse;
        uniform float uPixelRatio;

        varying float vRidge;
        varying float vWarm;
        varying float vGlow;
        varying float vAlpha;

        void main() {
          vec3 pos = position;

          // Dramatic 360° vortex materialization on boot/wake
          float scatter = pow(1.0 - clamp(uBoot, 0.0, 1.0), 1.7);
          float swirlAng = aSeed.x * 6.28318 + uTime * 2.2;
          vec3 chaos = vec3(
            cos(swirlAng) * (1.2 + aSeed.y * 1.4),
            (aSeed.z - 0.5) * 2.8,
            sin(swirlAng) * (1.2 + aSeed.x * 1.4)
          );
          pos = mix(pos, pos + chaos, scatter);

          // Travelling neural signal waves across both hemispheres
          float signalWave = sin(pos.z * 7.0 - uTime * (2.8 + uThink * 4.2) + pos.y * 4.5);
          float digitalPulse = smoothstep(0.65, 1.0, signalWave);

          // Audio-reactive breathing & voice energy expansion
          float expand = 1.0 + uSpeak * 0.065 + uMic * 0.032 + uPulse * 0.045 + digitalPulse * 0.015;
          pos *= expand;

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mv;

          float ridgeBoost = aMeta.x;
          float flare = smoothstep(0.965, 1.0, sin(uTime * 4.2 + aSeed.y * 120.0));
          float ptSize = mix(1.3, 2.75, ridgeBoost) + flare * 2.2 + uSpeak * 0.9;
          gl_PointSize = ptSize * uPixelRatio * (4.6 / max(1.6, -mv.z));

          vRidge = ridgeBoost;
          vWarm = aMeta.y;
          vGlow = clamp(digitalPulse * 0.55 + flare * 0.65 + uSpeak * 0.45, 0.0, 1.0);
          vAlpha = mix(0.24, 0.88, ridgeBoost) * smoothstep(0.0, 0.35, uBoot);
        }
      `,
      fragmentShader: `
        uniform vec3 uCyan;
        uniform vec3 uWarm;

        varying float vRidge;
        varying float vWarm;
        varying float vGlow;
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          float soft = smoothstep(0.5, 0.06, d);
          vec3 baseCol = mix(uCyan, uWarm, smoothstep(0.18, 0.88, vWarm));
          vec3 finalCol = mix(baseCol, vec3(1.0, 0.96, 0.92), vGlow * 0.52 * vRidge);

          gl_FragColor = vec4(finalCol, soft * vAlpha * 0.26);
        }
      `,
    });

    this.brainPoints = new THREE.Points(geom, mat);
    this.brainGroup.add(this.brainPoints);

    // Inner translucent dark core occluder so back ridges feel deeply 3D without clutter
    if (!this.innerOccluder) {
      const coreGeom = new THREE.SphereGeometry(0.55, 32, 24);
      coreGeom.scale(1.08, 0.92, 1.38);
      const coreMat = new THREE.MeshBasicMaterial({
        color: '#030b1c',
        transparent: true,
        opacity: 0.72,
        depthWrite: true,
      });
      this.innerOccluder = new THREE.Mesh(coreGeom, coreMat);
      this.innerOccluder.position.set(0, 0.1, 0);
      this.brainGroup.add(this.innerOccluder);
    }
  }

  /**
   * Builds glowing internal synaptic flare spheres & 3D connecting neural arcs inside the brain.
   */
  _buildSynapseNodesAndArcs() {
    if (this.synapseGroup) {
      this.brainGroup.remove(this.synapseGroup);
    }
    this.synapseGroup = new THREE.Group();
    this.brainGroup.add(this.synapseGroup);

    const spec = DENSITY_MAP[this.density] || DENSITY_MAP.high;
    const nodeCount = spec.synapseNodes;
    const nodes = [];
    const nodeColors = [];
    const nodePos = new Float32Array(nodeCount * 3);

    for (let i = 0; i < nodeCount; i++) {
      const pt = sampleBrainPoint(Math.random() * 0.78);
      nodes.push(new THREE.Vector3(pt.x, pt.y, pt.z));
      nodePos[i * 3] = pt.x;
      nodePos[i * 3 + 1] = pt.y;
      nodePos[i * 3 + 2] = pt.z;

      const c = new THREE.Color().lerpColors(this.targetCyan, this.targetWarm, pt.warmBlend);
      nodeColors.push(c.r, c.g, c.b);
    }

    const nodeGeom = new THREE.BufferGeometry();
    nodeGeom.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
    nodeGeom.setAttribute('color', new THREE.Float32BufferAttribute(nodeColors, 3));

    // Create crisp radial flare texture for synaptic stars
    const flareCanvas = document.createElement('canvas');
    flareCanvas.width = 64;
    flareCanvas.height = 64;
    const fctx = flareCanvas.getContext('2d');
    const grad = fctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,230,200,0.85)');
    grad.addColorStop(0.65, 'rgba(0,235,255,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    fctx.fillStyle = grad;
    fctx.fillRect(0, 0, 64, 64);
    const flareTex = new THREE.CanvasTexture(flareCanvas);

    this.synapseNodeMat = new THREE.PointsMaterial({
      size: 0.14,
      map: flareTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.synapseNodes = new THREE.Points(nodeGeom, this.synapseNodeMat);
    this.synapseGroup.add(this.synapseNodes);

    // Connect nearby synaptic hubs with crisp luminous filaments
    const linePos = [];
    const lineCols = [];
    for (let i = 0; i < nodes.length; i++) {
      let links = 0;
      for (let j = i + 1; j < nodes.length && links < 3; j++) {
        const dist = nodes[i].distanceTo(nodes[j]);
        if (dist > 0.12 && dist < 0.36) {
          links++;
          linePos.push(nodes[i].x, nodes[i].y, nodes[i].z, nodes[j].x, nodes[j].y, nodes[j].z);
          const ci = new THREE.Color().lerpColors(this.targetCyan, this.targetWarm, clamp((nodes[i].z + 0.15) / 0.85, 0, 1));
          const cj = new THREE.Color().lerpColors(this.targetCyan, this.targetWarm, clamp((nodes[j].z + 0.15) / 0.85, 0, 1));
          lineCols.push(ci.r, ci.g, ci.b, cj.r, cj.g, cj.b);
        }
      }
    }

    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    lineGeom.setAttribute('color', new THREE.Float32BufferAttribute(lineCols, 3));
    this.synapseLineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.synapseGroup.add(new THREE.LineSegments(lineGeom, this.synapseLineMat));
  }

  /**
   * Multi-axis 360° orbiting gyroscope parameter rings, segmented arcs & orbiting satellites around the brain.
   */
  _buildOrbitingWorkstationRings() {
    this.orbitGroup = new THREE.Group();
    this.workstationGroup.add(this.orbitGroup);
    this.orbitRings = [];

    const specs = [
      { radius: 1.46, height: 0.085, tiltX: 0.34, tiltZ: 0.18, speedY: 0.24, speedX: 0.03, hex: '#00f2ff', seed: 0, opacity: 0.58 },
      { radius: 1.70, height: 0.075, tiltX: -0.45, tiltZ: -0.28, speedY: -0.18, speedX: 0.04, hex: '#ff7849', seed: 2, opacity: 0.52 },
      { radius: 1.94, height: 0.08, tiltX: 0.62, tiltZ: -0.42, speedY: 0.14, speedX: -0.02, hex: '#38bdf8', seed: 4, opacity: 0.42 },
      { radius: 2.18, height: 0.07, tiltX: -0.22, tiltZ: 0.55, speedY: -0.11, speedX: 0.02, hex: '#a855f7', seed: 6, opacity: 0.34 },
    ];

    for (const s of specs) {
      const tex = createParameterRingTexture(s.seed, s.hex);
      const geom = new THREE.CylinderGeometry(s.radius, s.radius, s.height, 96, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: s.opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.rotation.set(s.tiltX, 0, s.tiltZ);
      this.orbitGroup.add(mesh);
      this.orbitRings.push({ mesh, speedY: s.speedY, speedX: s.speedX, baseOpacity: s.opacity });
    }

    // Crisp geometric segmented holographic arcs rotating cleanly around the brain
    this.arcRings = [];
    for (let i = 0; i < 4; i++) {
      const r = 1.26 + i * 0.20;
      const start = i * 1.1;
      const len = Math.PI * (0.55 + (i % 2) * 0.45);
      const geom = new THREE.RingGeometry(r, r + 0.014, 64, 1, start, len);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#00f2ff' : '#ff7849',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.rotation.set((i - 1.5) * 0.48, i * 0.6, (i % 2 === 0 ? 1 : -1) * 0.35);
      this.orbitGroup.add(mesh);
      this.arcRings.push({ mesh, speed: (i % 2 === 0 ? 1 : -1) * (0.28 - i * 0.04) });
    }

    // Orbiting glowing telemetry drones / satellites circling 360°
    this.satellites = [];
    const satGeom = new THREE.OctahedronGeometry(0.036, 0);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#5efcff' : '#ff8a50',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
      });
      const sat = new THREE.Mesh(satGeom, mat);
      this.orbitGroup.add(sat);
      this.satellites.push({
        mesh: sat,
        radius: 1.4 + (i % 4) * 0.26,
        speed: (i % 2 === 0 ? 0.55 : -0.45) + i * 0.04,
        phase: (i / 8) * Math.PI * 2,
        tilt: (i - 3.5) * 0.24,
      });
    }
  }

  /**
   * Builds 3D PCB circuit board trace wings on the left, right, and rear depth planes
   * with travelling data light packets zipping cleanly into the brain core!
   */
  _buildCircuitBoardBackdrop() {
    this.circuitGroup = new THREE.Group();
    this.scene.add(this.circuitGroup);

    const tracePoints = [];
    const traceNodes = [];
    this.pulsePackets = [];

    // Generate symmetrical 3D angled motherboard circuit traces from outer edges toward center
    const segments = [];
    for (const side of [-1, 1]) {
      for (let row = 0; row < 16; row++) {
        const yBase = -1.6 + row * 0.21;
        const zDepth = -2.2 + (row % 3) * 0.45;
        const xOuter = side * (4.2 + (row % 2) * 0.4);
        const xElbow = side * (2.25 + ((row * 3) % 5) * 0.22);
        const yElbow = yBase + (row % 2 === 0 ? 0.16 : -0.16);
        const xInner = side * (1.28 + (row % 4) * 0.18);

        const p0 = new THREE.Vector3(xOuter, yBase, zDepth);
        const p1 = new THREE.Vector3(xElbow, yBase, zDepth);
        const p2 = new THREE.Vector3(xElbow - side * 0.28, yElbow, zDepth + 0.25);
        const p3 = new THREE.Vector3(xInner, yElbow, zDepth + 0.35);

        tracePoints.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
        tracePoints.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
        tracePoints.push(p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);

        traceNodes.push(p3.x, p3.y, p3.z);
        segments.push({ pts: [p0, p1, p2, p3], side });
      }
    }

    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(tracePoints, 3));
    this.circuitLineMat = new THREE.LineBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.circuitGroup.add(new THREE.LineSegments(lineGeom, this.circuitLineMat));

    const endGeom = new THREE.BufferGeometry();
    endGeom.setAttribute('position', new THREE.Float32BufferAttribute(traceNodes, 3));
    this.circuitNodeMat = new THREE.PointsMaterial({
      color: '#7dd3fc',
      size: 0.055,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.circuitGroup.add(new THREE.Points(endGeom, this.circuitNodeMat));

    // Travelling glowing data packets zipping along circuit traces
    const pktCount = segments.length;
    const pktPos = new Float32Array(pktCount * 3);
    const pktCols = new Float32Array(pktCount * 3);
    for (let i = 0; i < pktCount; i++) {
      const c = i % 3 === 0 ? new THREE.Color('#ff7849') : new THREE.Color('#00f2ff');
      pktCols[i * 3] = c.r;
      pktCols[i * 3 + 1] = c.g;
      pktCols[i * 3 + 2] = c.b;
      this.pulsePackets.push({
        path: segments[i].pts,
        t: Math.random(),
        speed: 0.22 + Math.random() * 0.35,
      });
    }
    this.packetGeom = new THREE.BufferGeometry();
    this.packetGeom.setAttribute('position', new THREE.BufferAttribute(pktPos, 3));
    this.packetGeom.setAttribute('color', new THREE.BufferAttribute(pktCols, 3));
    const pktMat = new THREE.PointsMaterial({
      size: 0.09,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.packetPoints = new THREE.Points(this.packetGeom, pktMat);
    this.circuitGroup.add(this.packetPoints);
  }

  /**
   * Subtle circular holographic workstation radar disc spinning below the brainstem.
   */
  _buildHoloRadarFloor() {
    const discGroup = new THREE.Group();
    discGroup.position.set(0, -1.08, 0);
    this.workstationGroup.add(discGroup);

    const ringPts = [];
    for (const r of [0.65, 1.05, 1.48, 1.92]) {
      const segs = 72;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        ringPts.push(Math.cos(a0) * r, 0, Math.sin(a0) * r, Math.cos(a1) * r, 0, Math.sin(a1) * r);
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ringPts.push(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45, Math.cos(a) * 1.92, 0, Math.sin(a) * 1.92);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3));
    this.radarMat = new THREE.LineBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.radarMesh = new THREE.LineSegments(geom, this.radarMat);
    discGroup.add(this.radarMesh);
  }

  _buildAmbientConstellations() {
    if (this.ambientDust) {
      this.scene.remove(this.ambientDust);
      this.ambientDust.geometry.dispose();
    }
    const spec = DENSITY_MAP[this.density] || DENSITY_MAP.high;
    const count = spec.dustPts;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const r = 2.4 + Math.random() * 6.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) * 0.65;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 1.5;

      const c = i % 4 === 0 ? this.targetWarm : this.targetCyan;
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.026,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ambientDust = new THREE.Points(geom, mat);
    this.scene.add(this.ambientDust);
  }

  _bindEvents() {
    this._onPointerDown = (e) => {
      this.isDragging = true;
      this.lastPointer.set(e.clientX, e.clientY);
      this.triggerReaction('pulse');
      if (typeof this.onAvatarClick === 'function') {
        this.onAvatarClick();
      }
    };

    this._onPointerMove = (e) => {
      const rect = this.container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      this.mouseTarget.set(clamp(nx, -1, 1), clamp(ny, -1, 1));

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.dragOrbitOffset.x += dx * 0.008;
        this.dragOrbitOffset.y = clamp(this.dragOrbitOffset.y + dy * 0.005, -0.5, 0.5);
        this.lastPointer.set(e.clientX, e.clientY);
      }
    };

    this._onPointerUp = () => {
      this.isDragging = false;
    };

    this.container.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(this.container);
  }

  resize() {
    if (this._disposed || !this.container) return;
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(320, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  setState(nextState) {
    const key = STATE_PALETTES[nextState] ? nextState : 'idle';
    if (this.state !== key) {
      this.pulseImpulse = Math.max(this.pulseImpulse, 0.7);
    }
    this.state = key;
    const pal = STATE_PALETTES[key];
    this.targetCyan.copy(pal.cyan);
    this.targetWarm.copy(pal.warm);
    this.targetRing.copy(pal.ring);
  }

  setDensity(density) {
    if (density === this.density || !DENSITY_MAP[density]) return;
    this.density = density;
    this._buildBrainCore();
    this._buildSynapseNodesAndArcs();
    this._buildAmbientConstellations();
  }

  setBackdropMode() {
    // Workstation mode keeps cohesive cyber backdrop
  }

  triggerBootAnimation() {
    this.bootProgress = 0;
    this.bootTarget = 1;
    this.pulseImpulse = 1.0;
  }

  triggerReaction() {
    this.pulseImpulse = 1.0;
  }

  setAudioLevels(levels) {
    this.audioLevels = levels || this.audioLevels;
  }

  setPaused(paused) {
    const next = Boolean(paused);
    if (this._paused === next) return;
    this._paused = next;
    if (next) {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = 0;
      }
    } else if (!this._disposed) {
      this._timer.update();
      this._animate();
    }
  }

  _animate() {
    if (this._disposed || this._paused) return;
    this._rafId = requestAnimationFrame(() => this._animate());

    this._timer.update();
    const dt = Math.min(0.05, this._timer.getDelta());
    const t = this._timer.getElapsed();

    this.bootProgress = lerp(this.bootProgress, this.bootTarget, 1 - Math.exp(-2.6 * dt));
    this.pulseImpulse = Math.max(0, this.pulseImpulse - dt * 1.8);
    const mouseAlpha = 1 - Math.exp(-5.0 * dt);
    this.mouseCurrent.lerp(this.mouseTarget, mouseAlpha);

    const speakVal = clamp((this.audioLevels.voiceLevel || 0) * 1.2, 0, 1);
    const micVal = clamp(this.audioLevels.micLevel || 0, 0, 1);
    const isThinking = this.state === 'thinking';
    const isExecuting = this.state === 'executing';
    const thinkBoost = isThinking || isExecuting ? 1.0 : 0.0;

    // Smooth color transitions
    this.brainUniforms.uCyan.value.lerp(this.targetCyan, dt * 3.5);
    this.brainUniforms.uWarm.value.lerp(this.targetWarm, dt * 3.5);
    this.circuitLineMat.color.lerp(this.targetRing, dt * 3.5);
    this.radarMat.color.lerp(this.targetRing, dt * 3.5);

    this.brainUniforms.uTime.value = t;
    this.brainUniforms.uBoot.value = this.bootProgress;
    this.brainUniforms.uSpeak.value = lerp(this.brainUniforms.uSpeak.value, speakVal, Math.min(1, dt * 18));
    this.brainUniforms.uMic.value = lerp(this.brainUniforms.uMic.value, micVal, Math.min(1, dt * 12));
    this.brainUniforms.uThink.value = lerp(this.brainUniforms.uThink.value, thinkBoost, dt * 4.5);
    this.brainUniforms.uPulse.value = this.pulseImpulse;

    // Continuous smooth 360° brain rotation inside workstation + interactive mouse orbit
    const spinSpeed = 0.28 + thinkBoost * 0.36 + speakVal * 0.16;
    this.brainGroup.rotation.y += dt * spinSpeed;
    this.workstationGroup.rotation.y = this.dragOrbitOffset.x + this.mouseCurrent.x * 0.14;
    this.workstationGroup.rotation.x = this.dragOrbitOffset.y - this.mouseCurrent.y * 0.08;
    this.brainGroup.position.y = Math.sin(t * 1.35) * 0.038;

    // 360° Orbiting gyroscope rings & satellites
    const ringMult = 1.0 + thinkBoost * 1.8 + speakVal * 0.85;
    for (const r of this.orbitRings) {
      r.mesh.rotation.y += dt * r.speedY * ringMult;
      r.mesh.rotation.x += dt * r.speedX * ringMult;
      r.mesh.material.opacity = r.baseOpacity * (0.75 + 0.25 * Math.sin(t * 2.2) + speakVal * 0.3);
    }

    for (const arc of this.arcRings) {
      arc.mesh.rotation.z += dt * arc.speed * ringMult;
      arc.mesh.rotation.y += dt * arc.speed * 0.45 * ringMult;
    }

    for (const sat of this.satellites) {
      const a = t * sat.speed * (1.0 + thinkBoost * 0.9) + sat.phase;
      sat.mesh.position.set(
        Math.cos(a) * sat.radius,
        Math.sin(a * 0.7) * sat.radius * Math.sin(sat.tilt),
        Math.sin(a) * sat.radius * Math.cos(sat.tilt)
      );
      sat.mesh.rotation.y += dt * 2.5;
    }

    // Travelling light packets along 3D circuit board traces
    const pktAttr = this.packetGeom.attributes.position;
    const pktSpeedMult = 1.0 + thinkBoost * 2.2 + speakVal * 1.1;
    for (let i = 0; i < this.pulsePackets.length; i++) {
      const pkt = this.pulsePackets[i];
      pkt.t = (pkt.t + dt * pkt.speed * pktSpeedMult) % 1.0;
      const pts = pkt.path;
      const segPos = pkt.t * (pts.length - 1);
      const idx = Math.min(pts.length - 2, Math.floor(segPos));
      const frac = segPos - idx;
      const pA = pts[idx];
      const pB = pts[idx + 1];
      pktAttr.setXYZ(
        i,
        lerp(pA.x, pB.x, frac),
        lerp(pA.y, pB.y, frac),
        lerp(pA.z, pB.z, frac)
      );
    }
    pktAttr.needsUpdate = true;

    this.radarMesh.rotation.y = -t * 0.22;
    this.circuitGroup.position.x = -this.mouseCurrent.x * 0.14;
    this.circuitGroup.position.y = -this.mouseCurrent.y * 0.08;
    this.ambientDust.rotation.y = t * 0.03;

    if (this.synapseNodeMat) {
      this.synapseNodeMat.size = 0.12 + speakVal * 0.08 + thinkBoost * 0.05 + this.pulseImpulse * 0.06;
    }

    this.bloomPass.strength = 0.34 + speakVal * 0.18 + thinkBoost * 0.14 + this.pulseImpulse * 0.14;
    this.composer.render();
  }

  dispose() {
    this._disposed = true;
    this.container.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this.renderer) this.renderer.dispose();
  }
}
