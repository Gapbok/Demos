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

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer = window.matchMedia('(pointer: coarse)');
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

let renderer;
let scene;
let camera;
let car;
let parts = new Map();
let shells = new Map();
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
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      if (!material) return;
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
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      if (!material || !material.emissive) return;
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
  renderer.shadowMap.enabled = true;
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
  key.castShadow = true;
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
    if (object.material) {
      object.material.envMapIntensity = 1.15;
    }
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
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        if (material) material.envMapIntensity = 1.05;
      });
    });
    const shell = makeShell(model, 0xc9fff1);
    shells.set(key, shell);
    model.add(shell);
    scene.add(model);
    parts.set(key, model);
  });

  ready = true;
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
  const carGhost = 1;
  const carX = lerp(0, -1.6, progress);
  const carScale = lerp(2.1, 0.8, carGhost);
  const carOpacity = lerp(1, document.documentElement.dataset.theme === 'light' ? 0.38 : 0.22, carGhost);

  car.position.set(carX, 0.25, 0);
  car.scale.setScalar(carScale);
  car.rotation.y = -0.28 + Math.sin(progress * Math.PI * 1.4) * 0.055;
  setOpacity(car, carOpacity);

  ORDER.forEach((key, index) => {
    const model = parts.get(key);
    const config = PARTS[key];
    if (!model) return;

    const isActivePart = index === activeIndex;
    const target = isActivePart ? config.focus : config.position;
    tempPosition.set(...target);
    tempFocus.set(...config.position);

    model.position.lerp(tempPosition, reduceMotion.matches ? 1 : 0.12);
    model.scale.setScalar(lerp(model.scale.x, isActivePart ? 1.12 : config.scale, reduceMotion.matches ? 1 : 0.12));

    if (isActivePart) {
      model.rotation.y = lerp(model.rotation.y, config.rotation + 0.08, reduceMotion.matches ? 1 : 0.06);
    } else {
      model.rotation.y = lerp(model.rotation.y, config.rotation, reduceMotion.matches ? 1 : 0.06);
    }

    const opacity = isActivePart ? 1 : 0.08;
    setOpacity(model, opacity);
    setHighlight(model, isActivePart, document.documentElement.dataset.theme === 'light' ? 0x0b6f5c : 0xc9fff1);
    const shell = shells.get(key);
    if (shell) shell.visible = isActivePart;
  });

  const activeConfig = PARTS[ORDER[activeIndex]];
  tempFocus.set(...(showActive ? activeConfig.focus : [0, 0.38, 0]));
  cameraTarget.lerp(tempFocus, reduceMotion.matches ? 1 : 0.075);

  const baseDistance = coarsePointer.matches ? 18 : 13;
  const activeDistance = coarsePointer.matches ? 24 : 20.5;
  if (showActive) {
    cameraPosition.set(
      activeConfig.focus[0],
      activeConfig.focus[1] + 2.05,
      activeConfig.focus[2] + activeDistance * 0.78
    );
  } else {
    cameraPosition.set(0, 3.2, baseDistance);
  }
  camera.position.lerp(cameraPosition, reduceMotion.matches ? 1 : 0.08);
  camera.lookAt(cameraTarget);

  if (haloEl) {
    haloPoint.copy(tempFocus).project(camera);
    const x = (haloPoint.x * 0.5 + 0.5) * (stage.clientWidth || 1);
    const y = (-haloPoint.y * 0.5 + 0.5) * (stage.clientHeight || 1);
    haloEl.style.setProperty('--halo-x', `${x}px`);
    haloEl.style.setProperty('--halo-y', `${y}px`);
  }
  stage.classList.toggle('is-focused', showActive);

  if (focusLight) {
    focusLight.position.copy(tempFocus);
    focusLight.color.set(document.documentElement.dataset.theme === 'light' ? 0x0b6f5c : 0xc9fff1);
    focusLight.intensity = lerp(focusLight.intensity, showActive ? 5 : 0, reduceMotion.matches ? 1 : 0.12);
  }

  if (particles && particleMaterial) {
    particles.position.copy(tempFocus);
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