import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const stage = document.querySelector('[data-3d-stage]');
const canvasHost = document.querySelector('[data-3d-canvas]');
const haloEl = document.querySelector('[data-stage-halo]');
const loaderEl = document.querySelector('[data-3d-loader]');
const progressEl = document.querySelector('[data-3d-progress]');
const statusEl = document.querySelector('[data-3d-status]');

const ORDER = ['motor', 'arrefecimento', 'hvac', 'suspensao', 'eletrica', 'freios'];
const FILES = {
  motor: 'models/four-stroke-engine-cutaway.glb',
  arrefecimento: 'models/car-radiator.glb',
  hvac: 'models/car-turbocharger.glb',
  suspensao: 'models/car-suspension-assembly.glb',
  eletrica: 'models/car-battery.glb',
  freios: 'models/brake-disc-and-caliper.glb'
};
const CAR_FILE = 'models/widebody-supercar.glb';

const PARTS = {
  motor: {
    position: [-1.9, 1.0, 0.2],
    focus: [-1.08, 1.02, 0.18],
    rotation: -0.34,
    scale: 0.96
  },
  arrefecimento: {
    position: [-2.82, 0.12, -1.92],
    focus: [-1.25, 0.08, -1.68],
    rotation: 0.18,
    scale: 0.96
  },
  hvac: {
    position: [2.9, 1.18, -0.92],
    focus: [1.48, 1.12, -0.9],
    rotation: 0.4,
    scale: 0.96
  },
  suspensao: {
    position: [2.78, 0.06, 1.9],
    focus: [1.62, 0.02, 1.38],
    rotation: -0.28,
    scale: 0.96
  },
  eletrica: {
    position: [-2.84, 0.06, -2.2],
    focus: [-1.62, 0.04, -1.62],
    rotation: 0.24,
    scale: 0.96
  },
  freios: {
    position: [1.92, -0.9, 2.58],
    focus: [1.38, -0.84, 1.82],
    rotation: 0.08,
    scale: 0.96
  }
};

const MATERIAL_PROFILES = {
  motor: { metalness: 0.42, roughness: 0.42, color: 0xd8d2c4 },
  arrefecimento: { metalness: 0.32, roughness: 0.5, color: 0xb9c6c8 },
  hvac: { metalness: 0.48, roughness: 0.38, color: 0xc9b48f },
  suspensao: { metalness: 0.38, roughness: 0.5, color: 0x9aa0a3 },
  eletrica: { metalness: 0.34, roughness: 0.45, color: 0xc79a63 },
  freios: { metalness: 0.48, roughness: 0.35, color: 0xb7bcc0 },
  carro: { metalness: 0.2, roughness: 0.4, color: 0xe9e4d8 }
};

const SAFE_PADDING = { top: 84, right: 36, bottom: 140, left: 36 };
const ACTIVE_FILL = 0.78;
const CAR_DOCK = new THREE.Vector3(0, -2.35, -2);
const CAR_DOCK_SCALE = 0.22;

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer = window.matchMedia('(pointer: coarse)');
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

const averageTexture = (material) => {
  const image = material?.map?.image;
  if (!image?.width || !image?.height) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let index = 0; index < data.length; index += 4 * 53) {
      r += data[index];
      g += data[index + 1];
      b += data[index + 2];
      n += 1;
    }
    return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : null;
  } catch {
    return null;
  }
};

let renderer;
let scene;
let camera;
let car;
let parts = new Map();
let shells = new Map();
let outlines = new Map();
let focusLight;
let particles;
let particleMaterial;
let activeTarget = 0;
let progressTarget = 0;
let progressCurrent = 0;
let activeCurrent = 0;
let ready = false;
let loading = false;
const clock = new THREE.Clock();
const tempPosition = new THREE.Vector3();
const tempFocus = new THREE.Vector3();
const haloPoint = new THREE.Vector3();
const cameraTarget = new THREE.Vector3();
const cameraPosition = new THREE.Vector3();

const setOpacity = (root, opacity) => {
  root.traverse((object) => {
    if (object.name === 'mf-shell') return;
        if (object.name === 'mf-outline') return;
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (!material) return;
                const shaderOpacity = material.isShaderMaterial ? material.uniforms?.uOpacity : null;
            if (shaderOpacity) {
              const transparent = opacity < 0.99;
              const depthWrite = opacity > 0.45;
              if (Math.abs(shaderOpacity.value - opacity) < 0.001 && material.transparent === transparent && material.depthWrite === depthWrite) return;
              shaderOpacity.value = opacity;
              material.transparent = transparent;
              material.depthWrite = depthWrite;
              material.needsUpdate = true;
              return;
            }
            const transparent = opacity < 0.99;
            const depthWrite = opacity > 0.45;
            if (Math.abs(material.opacity - opacity) < 0.001 && material.transparent === transparent && material.depthWrite === depthWrite) return;
            material.transparent = transparent;
            material.opacity = opacity;
            material.depthWrite = depthWrite;
            material.needsUpdate = true;
    });
  });
};

const setHighlight = (root, active, color) => {
  root.traverse((object) => {
    if (object.name === 'mf-shell') return;
        if (object.name === 'mf-outline') return;
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (!material) return;
                if (material.userData?.mfUniforms?.uEmissive) {
              if (active) {
                material.userData.mfUniforms.uEmissive.value.copy(color);
                material.userData.mfUniforms.uEmissiveIntensity.value = 0.62;
              } else {
                material.userData.mfUniforms.uEmissive.value.setHex(0x000000);
                material.userData.mfUniforms.uEmissiveIntensity.value = 0;
              }
              return;
            }
            if (material.isShaderMaterial && material.uniforms?.uEmissive) {
        if (active) {
          material.uniforms.uEmissive.value.copy(color);
          material.uniforms.uEmissiveIntensity.value = 0.62;
        } else {
          material.uniforms.uEmissive.value.setHex(0x000000);
          material.uniforms.uEmissiveIntensity.value = 0;
        }
        return;
      }
      if (!material.emissive) return;
      if (active) {
        material.emissive.copy(color);
        material.emissiveIntensity = 0.62;
      } else {
        material.emissive.copy(material.userData.baseEmissive || new THREE.Color(0x000000));
        material.emissiveIntensity = material.userData.baseEmissiveIntensity ?? 0;
      }
    });
  });
};

const createShadedBasicMaterial = (source, color, accent) => {
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    map: source?.map || null,
    side: source?.side ?? THREE.FrontSide
  });
  const uniforms = {
    uLightDir: { value: new THREE.Vector3(-0.45, 0.8, 0.6).normalize() },
    uEmissive: { value: new THREE.Color(0x000000) },
    uEmissiveIntensity: { value: 0 },
    uAccent: { value: new THREE.Color(accent) },
    uNormalMap: { value: source?.normalMap || null },
    uHasNormalMap: { value: source?.normalMap ? 1 : 0 }
  };
  material.userData.mfUniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `uniform vec3 uLightDir;
      uniform vec3 uEmissive;
      uniform float uEmissiveIntensity;
      uniform vec3 uAccent;
      uniform sampler2D uNormalMap;
      uniform float uHasNormalMap;
      varying vec3 vMfNormal;
      varying vec3 vMfWorldPosition;
      ${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n      vMfNormal = normalize(mat3(modelMatrix) * normal);\n      vMfWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;'
    );
    shader.fragmentShader = `uniform vec3 uLightDir;
      uniform vec3 uEmissive;
      uniform float uEmissiveIntensity;
      uniform vec3 uAccent;
      uniform sampler2D uNormalMap;
      uniform float uHasNormalMap;
      varying vec3 vMfNormal;
      varying vec3 vMfWorldPosition;
      ${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace(
      'gl_FragColor = vec4( diffuseColor.rgb, opacity );',
      `vec3 n = normalize(vMfNormal);
       if (uHasNormalMap > 0.5) {
         vec3 nMap = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
         n = normalize(n + nMap * 0.35);
       }
       vec3 key = normalize(uLightDir);
              float diff = max(dot(n, key), 0.0);
              vec3 viewDir = normalize(cameraPosition - vMfWorldPosition);
              float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.0);
              float edge = 1.0 - smoothstep(0.0, 0.22, dot(n, viewDir));
              vec3 col = diffuseColor.rgb * (0.42 + 0.95 * diff) + uAccent * rim * 0.62 + uAccent * edge * 0.28 + uEmissive * uEmissiveIntensity;
              gl_FragColor = vec4(col, opacity);`
    );
  };
  material.customProgramCacheKey = () => 'mf-basic-shaded-v1';
  return material;
};

const createPartMaterial = (source, color, accent) => new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: source?.map || null },
        uNormalMap: { value: source?.normalMap || null },
        uColor: { value: new THREE.Color(color) },
        uAccent: { value: new THREE.Color(accent) },
        uEmissive: { value: new THREE.Color(0x000000) },
        uEmissiveIntensity: { value: 0 },
        uOpacity: { value: 1 },
        uLightDir: { value: new THREE.Vector3(-0.45, 0.8, 0.6).normalize() },
        uHasNormalMap: { value: source?.normalMap ? 1 : 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vWorldPosition;
        void main() {
          vUv = uv;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform sampler2D uNormalMap;
        uniform vec3 uColor;
        uniform vec3 uAccent;
        uniform vec3 uEmissive;
        uniform float uEmissiveIntensity;
        uniform float uOpacity;
        uniform vec3 uLightDir;
        uniform float uHasNormalMap;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vWorldPosition;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          vec3 base = tex.rgb * uColor;
          vec3 n = normalize(vNormal);
          if (uHasNormalMap > 0.5) {
            vec3 nMap = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
            n = normalize(n + nMap * 0.35);
          }
          vec3 key = normalize(uLightDir);
          float diff = max(dot(n, key), 0.0);
          vec3 viewDir = normalize(cameraPosition - vWorldPosition);
          float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.0);
          vec3 col = base * (0.42 + 0.95 * diff) + uAccent * rim * 0.38 + uEmissive * uEmissiveIntensity;
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
      side: source?.side ?? THREE.FrontSide,
      transparent: false,
      depthWrite: true
    });

    const makeWhiteTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 1, 1);
  return new THREE.CanvasTexture(canvas);
};

const makeGlowTexture = () => {
      const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.22, 'rgba(255,255,255,.62)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
};

const makeShell = (model, color) => {
  const shell = new THREE.Group();
  shell.name = 'mf-shell';
  shell.visible = false;

  model.traverse((object) => {
    if (!object.isMesh) return;
    const clone = object.clone();
    clone.castShadow = false;
    clone.receiveShadow = false;
    const source = clone.material;
    if (Array.isArray(source)) {
      clone.material = source.map((material) => material ? new THREE.MeshBasicMaterial({
        color,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }) : null);
    } else if (source) {
      clone.material = new THREE.MeshBasicMaterial({
        color,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
    }
    const factor = 1.035;
    clone.scale.set(clone.scale.x * factor, clone.scale.y * factor, clone.scale.z * factor);
    shell.add(clone);
  });

  return shell;
  };

  const makeOutline = (model, color) => {
    const outline = new THREE.Group();
    outline.name = 'mf-outline';
    outline.visible = false;

    model.traverse((object) => {
      if (!object.isMesh) return;
      const clone = object.clone();
      clone.castShadow = false;
      clone.receiveShadow = false;
      clone.material = new THREE.MeshBasicMaterial({
        color,
        side: THREE.BackSide,
        transparent: false,
        depthWrite: false
      });
      const factor = 1.018;
      clone.scale.set(clone.scale.x * factor, clone.scale.y * factor, clone.scale.z * factor);
      outline.add(clone);
    });

    return outline;
  };

  const getObjectBox = (object) => {
  const box = new THREE.Box3();
  object.traverse((child) => {
    if (!child.isMesh || child.name === 'mf-shell') return;
        if (!child.isMesh || child.name === 'mf-outline') return;
        if (!child.visible) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    const hiddenByOpacity = materials.some((material) => material && material.opacity === 0);
    if (hiddenByOpacity) return;
    box.expandByObject(child);
  });
  return box;
};

const getSafeRect = () => ({
  width: Math.max(1, stage.clientWidth - SAFE_PADDING.left - SAFE_PADDING.right),
  height: Math.max(1, stage.clientHeight - SAFE_PADDING.top - SAFE_PADDING.bottom),
  left: SAFE_PADDING.left,
  top: SAFE_PADDING.top
});

const getPartOpacity = (model) => {
  const box = getObjectBox(model);
  if (box.isEmpty()) return 0;
  const screen = getScreenBox(box, camera, stage.clientWidth, stage.clientHeight);
  const safe = getSafeRect();
  const margin = 32;
  const outside = Math.min(
    safe.left - margin - screen.x,
    safe.left + safe.width + margin - (screen.x + screen.w),
    safe.top - margin - screen.y,
    safe.top + safe.height + margin - (screen.y + screen.h)
  );
  return clamp((outside + margin) / (margin * 2), 0, 1);
};

const getScreenBox = (box, camera, width, height) => {
  const corners = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
    }
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  corners.forEach((corner) => {
    const point = corner.project(camera);
    const x = (point.x * 0.5 + 0.5) * width;
    const y = (-point.y * 0.5 + 0.5) * height;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });

  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
};

const rectanglesOverlap = (a, b) => (
  a.x < b.x + b.w &&
  a.x + a.w > b.x &&
  a.y < b.y + b.h &&
  a.y + a.h > b.y
);

const fitActiveCamera = (box, camera) => {
  const center = new THREE.Vector3();
  box.getCenter(center);
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const safe = getSafeRect();
  const stageW = stage.clientWidth || 1;
  const stageH = stage.clientHeight || 1;
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const direction = new THREE.Vector3(0, 0.28, 1).normalize();
  const distanceHeight = (maxDim * stageH) / (2 * Math.tan(fov / 2) * ACTIVE_FILL * safe.height);
  const distanceWidth = (maxDim * stageH) / (2 * Math.tan(fov / 2) * ACTIVE_FILL * safe.width);
  let distance = Math.max(distanceHeight, distanceWidth) * 1.04;

  for (let index = 0; index < 5; index += 1) {
    camera.position.copy(center).addScaledVector(direction, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

    const screen = getScreenBox(box, camera, stageW, stageH);
    const ratio = Math.max(screen.w / safe.width, screen.h / safe.height);
    if (Math.abs(ratio - ACTIVE_FILL) < 0.015) break;
    distance *= ratio / ACTIVE_FILL;
  }

  return {
    center,
    position: camera.position.clone(),
    distance
  };
};

const getLayout = () => {
  const activeKey = ORDER[Math.round(activeCurrent)];
  const activeModel = parts.get(activeKey);
  const activeBox = activeModel ? getObjectBox(activeModel) : new THREE.Box3();
  const safe = getSafeRect();
  const width = stage.clientWidth || 1;
  const height = stage.clientHeight || 1;

  camera.updateMatrixWorld();
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

  const activeScreen = getScreenBox(activeBox, camera, width, height);
  const boxes = {};

  if (car.visible) {
    const carBox = getObjectBox(car);
    boxes.car = {
      box: carBox,
      screen: getScreenBox(carBox, camera, width, height)
    };
  }

  return {
    activeKey,
    safe,
    activeScreen,
    activeBox,
    camera: {
      position: camera.position.toArray(),
      target: cameraTarget.toArray()
    },
    boxes,
    overlap: Boolean(boxes.car && rectanglesOverlap(activeScreen, boxes.car.screen))
  };
};

const applyTheme = (theme) => {
  if (!scene || !renderer) return;
  const isLight = theme === 'light';
  scene.background.set(isLight ? 0xe9e2d4 : 0x070a0c);
  if (scene.fog) scene.fog.color.copy(scene.background);
  const key = scene.getObjectByName('mf-key');
  const rim = scene.getObjectByName('mf-rim');
  const fill = scene.getObjectByName('mf-fill');
  if (key) key.intensity = isLight ? 3.2 : 4.4;
  if (rim) rim.intensity = isLight ? 1.8 : 2.8;
  if (fill) fill.intensity = isLight ? 2.0 : 1.3;
  const accent = isLight ? 0x0b6f5c : 0xc9fff1;
  shells.forEach((shell) => {
    shell.traverse((object) => {
      if (!object.isMesh || !object.material) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if (!material) return;
        material.color.set(accent);
        material.blending = isLight ? THREE.NormalBlending : THREE.AdditiveBlending;
        material.needsUpdate = true;
      });
    });
  });
  renderer.toneMappingExposure = isLight ? 1.05 : 1.15;
};

const updateLoader = (loaded, total) => {
  const percent = total ? clamp(loaded / total, 0, 1) : 0;
  if (progressEl) progressEl.style.width = `${Math.round(percent * 100)}%`;
  if (statusEl) statusEl.textContent = `${loaded} / ${total} peças`;
};

const fallback = () => {
  if (!stage) return;
  stage.classList.add('is-fallback');
  if (loaderEl) loaderEl.classList.add('is-ready');
  if (statusEl) statusEl.textContent = 'Visão 3D indisponível';
};

const init = async () => {
  if (!stage || !canvasHost) return;
  if (!window.WebGLRenderingContext) {
    fallback();
    return;
  }

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
  } catch (error) {
    fallback();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarsePointer.matches ? 1.5 : 2));
  renderer.setSize(stage.clientWidth || 1, stage.clientHeight || 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasHost.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a0c);
  scene.fog = new THREE.FogExp2(0x070a0c, 0.022);

  camera = new THREE.PerspectiveCamera(
    34,
    (stage.clientWidth || 1) / (stage.clientHeight || 1),
    0.1,
    100
  );
  camera.position.set(0, 3.2, 13);
  camera.lookAt(0, 0.8, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const key = new THREE.DirectionalLight(0xfff1df, 4.4);
  key.name = 'mf-key';
  key.position.set(-5, 8, 7);
  key.castShadow = false;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 30;
  key.shadow.bias = -0.0005;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x9fc7ff, 2.8);
  rim.name = 'mf-rim';
  rim.position.set(6, 4, -6);
  scene.add(rim);

  const fill = new THREE.HemisphereLight(0xffffff, 0x111820, 1.3);
  fill.name = 'mf-fill';
  scene.add(fill);

  focusLight = new THREE.PointLight(0xc9fff1, 0, 9, 2);
  focusLight.name = 'mf-focus';
  scene.add(focusLight);

  const glowTexture = makeGlowTexture();
  const particleCount = 64;
  const particlePositions = new Float32Array(particleCount * 3);
  for (let index = 0; index < particleCount; index += 1) {
    const radius = 1.4 + Math.random() * 2.2;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    particlePositions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
    particlePositions[index * 3 + 1] = radius * Math.cos(phi);
    particlePositions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const particleGeometry = new THREE.BufferGeometry();
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  particleMaterial = new THREE.PointsMaterial({
    color: 0xc9fff1,
    size: 0.055,
    map: glowTexture,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true
  });
  particles = new THREE.Points(particleGeometry, particleMaterial);
  particles.visible = false;
  scene.add(particles);

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_url, loaded, total) => updateLoader(loaded, total);
  const gltfLoader = new GLTFLoader(manager);

  const urls = [CAR_FILE, ...ORDER.map((key) => FILES[key])];
  let scenes;
  try {
    scenes = await Promise.all(urls.map((url) => gltfLoader.loadAsync(url)));
  } catch (error) {
    console.warn('Não foi possível carregar os modelos 3D.', error);
    fallback();
    return;
  }

  car = scenes[0].scene;
  car.scale.setScalar(1.18);
  car.position.set(2.4, 0, 0);
  car.rotation.y = -0.28;
  car.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
    const nextMaterials = sourceMaterials.map((material) => createShadedBasicMaterial(material, MATERIAL_PROFILES.carro.color ?? 0xffffff, 0xc9fff1));
    object.material = Array.isArray(object.material) ? nextMaterials : nextMaterials[0];
  });
  scene.add(car);

  ORDER.forEach((key, index) => {
    const config = PARTS[key];
    const model = scenes[index + 1].scene;
    model.scale.setScalar(config.scale);
    model.position.set(...config.position);
    model.rotation.y = config.rotation;
    model.traverse((object) => {
      if (!object.isMesh) return;
      const cloneMaterial = (material) => {
        if (!material) return material;
        const cloned = material.clone();
        cloned.userData.baseEmissive = cloned.emissive ? cloned.emissive.clone() : new THREE.Color(0x000000);
        cloned.userData.baseEmissiveIntensity = cloned.emissiveIntensity ?? 0;
        return cloned;
      };
      object.material = Array.isArray(object.material) ? object.material.map(cloneMaterial) : cloneMaterial(object.material);
      object.castShadow = true;
      object.receiveShadow = true;
      const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
      const profile = MATERIAL_PROFILES[key] || { metalness: 0.8, roughness: 0.45 };
      const nextMaterials = sourceMaterials.map((material) => createShadedBasicMaterial(material, profile.color ?? 0xffffff, 0xc9fff1));
      object.material = Array.isArray(object.material) ? nextMaterials : nextMaterials[0];
    });
    const shell = makeShell(model, 0xc9fff1);
        const outline = makeOutline(model, 0x8fe3d0);
        shells.set(key, shell);
        outlines.set(key, outline);
        model.add(shell);
        model.add(outline);
    scene.add(model);
    parts.set(key, model);
  });

  ready = true;
  window.__mf = {
    getLayout,
    canvasInfo() {
      return [...document.querySelectorAll('canvas')].map((canvas, index) => ({
        index,
        width: canvas.width,
        height: canvas.height,
        rect: canvas.getBoundingClientRect().toJSON(),
        visibility: getComputedStyle(canvas).visibility,
        opacity: getComputedStyle(canvas).opacity,
        zIndex: getComputedStyle(canvas).zIndex,
        parent: canvas.parentElement?.className || null,
        webgl: canvas === renderer?.domElement
      }));
    },
    sceneMeshes() {
      const out = [];
      scene.traverse((object) => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (!material) return;
          out.push({
            name: object.name,
            visible: object.visible,
            type: material.type,
            color: material.color ? '#' + material.color.getHexString() : null,
            opacity: material.opacity,
            side: material.side,
            map: Boolean(material.map),
            mapAverage: averageTexture(material),
            metalness: material.metalness,
            roughness: material.roughness
          });
        });
      });
      return out;
    },
    paintActiveStandard(hex, metalness, roughness) {
      const model = parts.get(ORDER[Math.round(activeCurrent)]);
      if (!model) return false;
      model.traverse((object) => {
        if (!object.isMesh || object.name === 'mf-shell') return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const next = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), metalness, roughness });
        object.material = Array.isArray(object.material) ? materials.map(() => next.clone()) : next;
      });
      return true;
    },
    paintActiveStandardEmissive(hex, intensity = 0.9) {
      const model = parts.get(ORDER[Math.round(activeCurrent)]);
      if (!model) return false;
      model.traverse((object) => {
        if (!object.isMesh || object.name === 'mf-shell') return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const nextMaterial = () => {
          const source = materials[0] || null;
          const next = new THREE.MeshStandardMaterial({
            color: new THREE.Color(hex),
            map: source?.map || null,
            emissive: new THREE.Color(hex),
            emissiveMap: source?.map || null,
            emissiveIntensity: intensity,
            metalness: 0.4,
            roughness: 0.4
          });
          next.vertexColors = false;
          return next;
        };
        object.material = Array.isArray(object.material)
          ? materials.map(() => nextMaterial())
          : nextMaterial();
      });
      return true;
    },
    paintActiveStandardNoVertex(hex) {
      const model = parts.get(ORDER[Math.round(activeCurrent)]);
      if (!model) return false;
      model.traverse((object) => {
        if (!object.isMesh || object.name === 'mf-shell') return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const nextMaterial = () => {
          const next = new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), metalness: 0.4, roughness: 0.4 });
          next.vertexColors = false;
          return next;
        };
        object.material = Array.isArray(object.material)
          ? materials.map(() => nextMaterial())
          : nextMaterial();
      });
      return true;
    },
    paintCustom(hex, useNormal = false, solid = false) {
      const model = parts.get(ORDER[Math.round(activeCurrent)]);
      if (!model) return false;
      model.traverse((object) => {
        if (!object.isMesh || object.name === 'mf-shell') return;
        const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
        const next = sourceMaterials.map((material) => {
          const map = solid ? makeWhiteTexture() : (material?.isShaderMaterial ? material.uniforms?.uMap?.value : material?.map);
          const normalMap = useNormal && material?.isShaderMaterial ? material.uniforms?.uNormalMap?.value : null;
          return createPartMaterial({
            map: map || null,
            normalMap: normalMap || null,
            side: material?.side ?? THREE.FrontSide
          }, hex, 0xc9fff1);
        });
        object.material = Array.isArray(object.material) ? next : next[0];
      });
      return true;
    },
    paintActiveBasicMap(hex) {
      const model = parts.get(ORDER[Math.round(activeCurrent)]);
      if (!model) return false;
      model.traverse((object) => {
        if (!object.isMesh || object.name === 'mf-shell') return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        object.material = Array.isArray(object.material)
          ? materials.map((material) => new THREE.MeshBasicMaterial({
            color: new THREE.Color(hex),
            map: material?.map || null
          }))
          : new THREE.MeshBasicMaterial({
            color: new THREE.Color(hex),
            map: materials[0]?.map || null
          });
      });
      return true;
    },
    paintActive(hex) {
      const model = parts.get(ORDER[Math.round(activeCurrent)]);
      if (!model) return false;
      model.traverse((object) => {
        if (!object.isMesh || object.name === 'mf-shell') return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const next = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex) });
        object.material = Array.isArray(object.material) ? materials.map(() => next.clone()) : next;
      });
      return true;
    },
    activeMaterials() {
      const model = parts.get(ORDER[Math.round(activeCurrent)]);
      if (!model) return [];
      const out = [];
      model.traverse((object) => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach((material) => {
          if (!material) return;
          out.push({
            name: object.name,
            color: material.color ? '#' + material.color.getHexString() : null,
            metalness: material.metalness,
            roughness: material.roughness,
            map: Boolean(material.map),
            mapAverage: averageTexture(material),
            normalMap: Boolean(material.normalMap),
            roughnessMap: Boolean(material.roughnessMap),
            metalnessMap: Boolean(material.metalnessMap),
            opacity: material.opacity,
            visible: object.visible
          });
        });
      });
      return out;
    },
    show(service) {
      const index = ORDER.indexOf(service);
      if (index >= 0) activeTarget = index;
    },
    getState: () => {
          const statePrev = Math.floor(activeCurrent);
          const stateNext = Math.ceil(activeCurrent);
          return {
          activeKey: ORDER[Math.round(activeCurrent)],
          activeIndex: Math.round(activeCurrent),
          activeCurrent: Number(activeCurrent.toFixed(4)),
          transitionT: stateNext !== statePrev ? Number((activeCurrent - statePrev).toFixed(4)) : 0,
          cameraPosition: camera.position.toArray().map((value) => Number(value.toFixed(4))),
          cameraTarget: cameraTarget.toArray().map((value) => Number(value.toFixed(4))),
          scrollY: window.scrollY,
          scrollHeight: document.documentElement.scrollHeight,
          chapters: [...document.querySelectorAll('.chapter')].map((chapter) => ({
            service: chapter.dataset.service,
            top: chapter.getBoundingClientRect().top + window.scrollY,
            height: chapter.offsetHeight
          }))
        };
      },
  };
  if (loaderEl) loaderEl.classList.add('is-ready');
  progressEl.style.width = '100%';
  if (statusEl) statusEl.textContent = '7 / 7 peças';

  const initialActive = document.querySelector('.chapter.is-active');
  activeTarget = initialActive ? Math.max(0, ORDER.indexOf(initialActive.dataset.service)) : 0;
  activeCurrent = activeTarget;

  document.addEventListener('mf:active', (event) => {
    activeTarget = clamp(Number(event.detail?.index) || 0, 0, ORDER.length - 1);
  });

  document.addEventListener('mf:theme', (event) => applyTheme(event.detail?.theme || 'dark'));

  const updateProgress = () => {
    const section = document.getElementById('servicos');
    if (!section) return;
    const rect = section.getBoundingClientRect();
    const scrollable = Math.max(1, section.offsetHeight - window.innerHeight * 0.72);
    progressTarget = clamp(-rect.top / scrollable, 0, 1);
  };

  window.addEventListener('scroll', () => {
    updateProgress();
    if (reduceMotion.matches) {
      progressCurrent = progressTarget;
      activeCurrent = activeTarget;
    }
  }, { passive: true });

  window.addEventListener('resize', () => {
    if (!renderer || !camera) return;
    const width = stage.clientWidth || 1;
    const height = stage.clientHeight || 1;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  });

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => {
      if (!renderer || !camera) return;
      const width = stage.clientWidth || 1;
      const height = stage.clientHeight || 1;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    });
    observer.observe(stage);
  }

  document.addEventListener('visibilitychange', () => {
    if (!renderer) return;
    if (document.hidden) renderer.setAnimationLoop(null);
    else if (ready) renderer.setAnimationLoop(animate);
  });

  updateProgress();
  applyTheme(document.documentElement.dataset.theme || 'dark');
  renderer.setAnimationLoop(animate);

  if (reduceMotion.matches) {
    progressCurrent = progressTarget;
    activeCurrent = activeTarget;
    animate();
  }
};

const animate = () => {
  if (!renderer || !scene || !camera || !car) return;

  const delta = Math.min(clock.getDelta(), 0.05);
  if (delta > 0) {
    const ease = reduceMotion.matches ? 1 : 0.075;
    progressCurrent = lerp(progressCurrent, progressTarget, ease);
    activeCurrent = lerp(activeCurrent, activeTarget, ease);
  }

  const progress = clamp(progressCurrent, 0, 1);
  const activeIndex = Math.round(activeCurrent);
  const showActive = activeIndex >= 0;
  const accent = document.documentElement.dataset.theme === 'light' ? 0x0b6f5c : 0xc9fff1;
  const activeModel = parts.get(ORDER[activeIndex]);

  const prevIndex = Math.floor(activeCurrent);
    const nextIndex = Math.ceil(activeCurrent);
    const transitionT = activeCurrent - prevIndex;
    const transitioning = nextIndex !== prevIndex;

    ORDER.forEach((key, index) => {
      const model = parts.get(key);
      const config = PARTS[key];
      if (!model) return;

      const isPrev = transitioning && index === prevIndex;
      const isNext = transitioning && index === nextIndex;
      const isActive = index === (transitioning ? nextIndex : prevIndex);
      model.visible = true;

      if (isActive) {
        model.position.set(...config.focus);
        model.scale.setScalar(1);
        model.rotation.y = config.rotation + 0.08;
        model.updateWorldMatrix(true, true);
        setOpacity(model, 1);
        setHighlight(model, true, accent);
        const shell = shells.get(key);
        if (shell) shell.visible = true;
      } else if (isPrev) {
        const e = transitionT * transitionT * (3 - 2 * transitionT);
        model.position.set(...config.focus);
        model.position.z += 0.55 * e;
        model.scale.setScalar(1 - 0.12 * e);
        model.rotation.y = config.rotation + 0.08 - 0.10 * e;
        model.updateWorldMatrix(true, true);
        setOpacity(model, 1 - e);
        setHighlight(model, false, accent);
        const shell = shells.get(key);
        if (shell) shell.visible = e > 0.04;
      } else if (isNext) {
        const e = (1 - transitionT) * (1 - transitionT) * (3 - 2 * (1 - transitionT));
        model.position.set(...config.focus);
        model.position.z -= 0.35 * e;
        model.scale.setScalar(0.9 + 0.1 * (1 - e));
        model.rotation.y = config.rotation + 0.08 * (1 - e);
        model.updateWorldMatrix(true, true);
        setOpacity(model, e);
        setHighlight(model, true, accent);
        const shell = shells.get(key);
        if (shell) shell.visible = e > 0.04;
      } else {
                    model.position.set(...config.position);
                    model.scale.setScalar(config.scale);
                    model.rotation.y = config.rotation;
                    model.updateWorldMatrix(true, true);
                    const opacity = getPartOpacity(model);
                    model.visible = opacity > 0.01;
                    setOpacity(model, opacity);
                    setHighlight(model, false, accent);
                    const shell = shells.get(key);
                    if (shell) shell.visible = opacity > 0.02;
                    const outline = outlines.get(key);
                    if (outline) outline.visible = opacity > 0.02;
                  }
    });

  car.visible = true;
  car.position.copy(CAR_DOCK);
  car.scale.setScalar(CAR_DOCK_SCALE);
  car.rotation.y = -0.28;
  car.updateWorldMatrix(true, true);
  setOpacity(car, document.documentElement.dataset.theme === 'light' ? 0.38 : 0.22);

  const activeBox = activeModel ? getObjectBox(activeModel) : new THREE.Box3();
    const activeFit = fitActiveCamera(activeBox, camera);
    let fit = activeFit;
    if (transitioning) {
      const prevModel = parts.get(ORDER[prevIndex]);
      const nextModel = parts.get(ORDER[nextIndex]);
      if (prevModel && nextModel) {
        const prevFit = fitActiveCamera(getObjectBox(prevModel), camera);
        const nextFit = fitActiveCamera(getObjectBox(nextModel), camera);
        const blend = transitionT * transitionT * (3 - 2 * transitionT);
        fit = {
          center: prevFit.center.clone().lerp(nextFit.center, blend),
          position: prevFit.position.clone().lerp(nextFit.position, blend)
        };
      }
    }
    cameraTarget.copy(fit.center);
    camera.position.lerp(fit.position, reduceMotion.matches ? 1 : 0.12);
    camera.lookAt(cameraTarget);

  const layout = getLayout();
  if (layout.overlap) car.visible = false;

  if (haloEl) {
    haloPoint.copy(fit.center).project(camera);
    const x = (haloPoint.x * 0.5 + 0.5) * (stage.clientWidth || 1);
    const y = (-haloPoint.y * 0.5 + 0.5) * (stage.clientHeight || 1);
    haloEl.style.setProperty('--halo-x', `${x}px`);
    haloEl.style.setProperty('--halo-y', `${y}px`);
  }
  stage.classList.toggle('is-focused', showActive);

  if (focusLight) {
    focusLight.position.copy(fit.center);
    focusLight.color.set(accent);
    focusLight.intensity = lerp(focusLight.intensity, showActive ? 5 : 0, reduceMotion.matches ? 1 : 0.12);
  }

  if (particles && particleMaterial) {
    particles.position.copy(fit.center);
    particles.visible = showActive;
    particleMaterial.opacity = lerp(particleMaterial.opacity, showActive ? 0.5 : 0, reduceMotion.matches ? 1 : 0.12);
    if (showActive && !reduceMotion.matches) particles.rotation.y += delta * 0.12;
  }

  renderer.render(scene, camera);
};

init().catch((error) => {
  console.warn('Falha na cena 3D.', error);
  fallback();
});