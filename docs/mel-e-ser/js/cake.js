import * as THREE from 'three';

const stage = document.querySelector('.pastry-stage');
const canvas = document.getElementById('cakeCanvas');
const caption = document.querySelector('.visual-caption');
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

if (!stage || !canvas) {
  window.__melSerCake = { ready: false, reason: 'missing-elements' };
  throw new Error('Cake: missing canvas or stage');
}

let renderer;
let scene;
let camera;
let cakeGroup;
let clock;
let raf = 0;
let running = false;
let visible = true;
let pointer = { x: 0, y: 0 };
let cakeCenter = new THREE.Vector3(0, 0.2, 0);
let cameraDistance = 9;
const cameraDirection = new THREE.Vector3(0.16, 0.62, 1).normalize();

function markFallback(reason) {
  canvas.remove();
  stage.classList.add('is-fallback');
  if (caption) caption.textContent = 'Composição de sobremesas';
  window.__melSerCake = { ready: false, reason };
}

function setReady() {
  stage.classList.add('is-3d');
  document.body.classList.add('has-3d-cake');
  if (caption) caption.textContent = 'Bolo de mel — três andares, luz e movimento';
  window.__melSerCake = {
    ready: true,
    style: 'honey-three-tier',
    decorations: [
      'procedural-textures',
      'honeycomb-cluster',
      'honey-drips',
      'gold-leaf',
      'contact-shadow'
    ],
    canvas: { width: canvas.width, height: canvas.height },
    framing: {
      center: cakeCenter.toArray(),
      distance: cameraDistance,
      fov: camera.fov,
      aspect: camera.aspect
    },
    state: () => ({ running, raf, reduced: reduce.matches })
  };
}

function makeRng(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(size) {
  const element = document.createElement('canvas');
  element.width = size;
  element.height = size;
  return element;
}

function canvasTexture(element, { repeat = [1, 1], srgb = true } = {}) {
  const texture = new THREE.CanvasTexture(element);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function makeSpongeTextures() {
  const size = 512;
  const random = makeRng(17);

  const map = createCanvas(size);
  const mapContext = map.getContext('2d');
  mapContext.fillStyle = '#C08A52';
  mapContext.fillRect(0, 0, size, size);

  for (let index = 0; index < 80; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 24 + random() * 105;
    const gradient = mapContext.createRadialGradient(x, y, 0, x, y, radius);
    const light = random() > 0.48;
    gradient.addColorStop(0, light ? 'rgba(232,193,143,.24)' : 'rgba(126,78,43,.20)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    mapContext.fillStyle = gradient;
    mapContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  for (let index = 0; index < 2200; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.45 + random() * 1.9;
    mapContext.fillStyle = random() > 0.5
      ? 'rgba(247,219,184,.20)'
      : 'rgba(91,52,28,.17)';
    mapContext.beginPath();
    mapContext.arc(x, y, radius, 0, Math.PI * 2);
    mapContext.fill();
  }

  const bump = createCanvas(size);
  const bumpContext = bump.getContext('2d');
  bumpContext.fillStyle = '#808080';
  bumpContext.fillRect(0, 0, size, size);
  for (let index = 0; index < 2600; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.6 + random() * 2.6;
    const value = 90 + Math.floor(random() * 90);
    bumpContext.fillStyle = `rgba(${value},${value},${value},.22)`;
    bumpContext.beginPath();
    bumpContext.arc(x, y, radius, 0, Math.PI * 2);
    bumpContext.fill();
  }

  return {
    map: canvasTexture(map, { repeat: [2, 1] }),
    bumpMap: canvasTexture(bump, { repeat: [2, 1], srgb: false })
  };
}

function makeCreamTextures() {
  const size = 512;
  const random = makeRng(41);

  const map = createCanvas(size);
  const mapContext = map.getContext('2d');
  mapContext.fillStyle = '#F8ECD9';
  mapContext.fillRect(0, 0, size, size);

  for (let index = 0; index < 55; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 30 + random() * 120;
    const gradient = mapContext.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, random() > 0.5 ? 'rgba(255,250,240,.34)' : 'rgba(214,185,153,.22)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    mapContext.fillStyle = gradient;
    mapContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  for (let index = 0; index < 900; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.6 + random() * 2.2;
    mapContext.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.24)' : 'rgba(184,151,119,.16)';
    mapContext.beginPath();
    mapContext.arc(x, y, radius, 0, Math.PI * 2);
    mapContext.fill();
  }

  for (let index = 0; index < 16; index += 1) {
    const x = (index / 16) * size + (random() - 0.5) * 46;
    const width = 18 + random() * 44;
    const gradient = mapContext.createLinearGradient(x - width, 0, x + width, 0);
    gradient.addColorStop(0, 'rgba(255,250,240,0)');
    gradient.addColorStop(0.5, random() > 0.5 ? 'rgba(255,252,245,.10)' : 'rgba(190,160,130,.08)');
    gradient.addColorStop(1, 'rgba(255,250,240,0)');
    mapContext.fillStyle = gradient;
    mapContext.fillRect(x - width, 0, width * 2, size);
  }

  const bump = createCanvas(size);
  const bumpContext = bump.getContext('2d');
  bumpContext.fillStyle = '#808080';
  bumpContext.fillRect(0, 0, size, size);
  for (let index = 0; index < 1800; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.7 + random() * 3.2;
    const value = 105 + Math.floor(random() * 80);
    bumpContext.fillStyle = `rgba(${value},${value},${value},.18)`;
    bumpContext.beginPath();
    bumpContext.arc(x, y, radius, 0, Math.PI * 2);
    bumpContext.fill();
  }

  for (let index = 0; index < 16; index += 1) {
    const x = (index / 16) * size + (random() - 0.5) * 46;
    const width = 18 + random() * 44;
    const value = 120 + Math.floor(random() * 70);
    bumpContext.fillStyle = `rgba(${value},${value},${value},.12)`;
    bumpContext.fillRect(x - width, 0, width * 2, size);
  }

  return {
    map: canvasTexture(map, { repeat: [2, 1] }),
    bumpMap: canvasTexture(bump, { repeat: [2, 1], srgb: false })
  };
}

function makeHoneyTextures() {
  const size = 512;
  const random = makeRng(83);

  const map = createCanvas(size);
  const mapContext = map.getContext('2d');
  mapContext.fillStyle = '#D99A3D';
  mapContext.fillRect(0, 0, size, size);

  for (let index = 0; index < 48; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 35 + random() * 130;
    const gradient = mapContext.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, random() > 0.45 ? 'rgba(255,206,119,.30)' : 'rgba(137,81,31,.24)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    mapContext.fillStyle = gradient;
    mapContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  mapContext.lineCap = 'round';
  for (let index = 0; index < 90; index += 1) {
    const y = random() * size;
    mapContext.beginPath();
    mapContext.moveTo(-20, y);
    mapContext.bezierCurveTo(
      size * 0.3,
      y + (random() - 0.5) * 80,
      size * 0.7,
      y + (random() - 0.5) * 90,
      size + 20,
      y + (random() - 0.5) * 50
    );
    mapContext.strokeStyle = random() > 0.5
      ? 'rgba(255,214,142,.18)'
      : 'rgba(126,74,28,.18)';
    mapContext.lineWidth = 4 + random() * 22;
    mapContext.stroke();
  }

  const bump = createCanvas(size);
  const bumpContext = bump.getContext('2d');
  bumpContext.fillStyle = '#808080';
  bumpContext.fillRect(0, 0, size, size);
  for (let index = 0; index < 1400; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 1 + random() * 7;
    const value = 95 + Math.floor(random() * 100);
    bumpContext.fillStyle = `rgba(${value},${value},${value},.20)`;
    bumpContext.beginPath();
    bumpContext.arc(x, y, radius, 0, Math.PI * 2);
    bumpContext.fill();
  }

  return {
    map: canvasTexture(map, { repeat: [2, 1] }),
    bumpMap: canvasTexture(bump, { repeat: [2, 1], srgb: false })
  };
}

function makePlateTextures() {
  const size = 512;
  const random = makeRng(131);

  const map = createCanvas(size);
  const mapContext = map.getContext('2d');
  mapContext.fillStyle = '#EAD9C2';
  mapContext.fillRect(0, 0, size, size);

  for (let index = 0; index < 900; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 0.5 + random() * 2.4;
    mapContext.fillStyle = random() > 0.5 ? 'rgba(255,255,255,.24)' : 'rgba(142,111,79,.14)';
    mapContext.beginPath();
    mapContext.arc(x, y, radius, 0, Math.PI * 2);
    mapContext.fill();
  }

  const bump = createCanvas(size);
  const bumpContext = bump.getContext('2d');
  bumpContext.fillStyle = '#808080';
  bumpContext.fillRect(0, 0, size, size);
  for (let index = 0; index < 900; index += 1) {
    const x = random() * size;
    const y = random() * size;
    const radius = 1 + random() * 5;
    const value = 105 + Math.floor(random() * 80);
    bumpContext.fillStyle = `rgba(${value},${value},${value},.16)`;
    bumpContext.beginPath();
    bumpContext.arc(x, y, radius, 0, Math.PI * 2);
    bumpContext.fill();
  }

  return {
    map: canvasTexture(map),
    bumpMap: canvasTexture(bump, { srgb: false })
  };
}

function makeShadowTexture() {
  const size = 256;
  const element = createCanvas(size);
  const context = element.getContext('2d');
  const gradient = context.createRadialGradient(
    size / 2, size / 2, size * 0.08,
    size / 2, size / 2, size * 0.48
  );
  gradient.addColorStop(0, 'rgba(42,27,16,.62)');
  gradient.addColorStop(0.45, 'rgba(42,27,16,.30)');
  gradient.addColorStop(1, 'rgba(42,27,16,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeFlakeGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.085);
  shape.lineTo(0.07, -0.025);
  shape.lineTo(0.045, 0.07);
  shape.lineTo(-0.05, 0.05);
  shape.lineTo(-0.08, -0.03);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function organicCylinderGeometry(radiusTop, radiusBottom, height, seed, amplitude = 0.006) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 96, 18, false);
  const position = geometry.attributes.position;
  const random = makeRng(seed);

  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const angle = Math.atan2(z, x);
    const wave =
      Math.sin(angle * 3 + y * 1.7) * 0.55 +
      Math.sin(angle * 7 - y * 2.9) * 0.25 +
      (random() - 0.5) * 0.2;
    const factor = 1 + (wave * amplitude) / Math.max(radiusTop, radiusBottom);
    position.setX(index, x * factor);
    position.setZ(index, z * factor);
  }

  geometry.computeVertexNormals();
  return geometry;
}

function buildCake() {
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 1.4, 8);
  camera.lookAt(0, 0.4, 0);

  renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearAlpha(0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  scene.add(new THREE.HemisphereLight(0xffe8cf, 0x6b4a35, 1.25));
  scene.add(new THREE.AmbientLight(0xfff1de, 0.28));

  const key = new THREE.DirectionalLight(0xffe2c4, 2.6);
  key.position.set(4, 6, 5);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xbfd4e6, 0.8);
  fill.position.set(-5, 2, 2);
  scene.add(fill);

  const rim = new THREE.PointLight(0xffb86b, 24, 22, 2);
  rim.position.set(-2, 2.4, -4);
  scene.add(rim);

  const honeyLight = new THREE.PointLight(0xffb45e, 10, 16, 2);
  honeyLight.position.set(2.2, 2.2, 2.2);
  scene.add(honeyLight);

  const bounce = new THREE.PointLight(0xffd9a8, 7, 9, 2);
  bounce.position.set(0, -1.35, 2.4);
  scene.add(bounce);

  const shadowTexture = makeShadowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 4.8),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.9
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.88;
  scene.add(shadow);

  cakeGroup = new THREE.Group();
  scene.add(cakeGroup);

  const spongeTextures = makeSpongeTextures();
  const creamTextures = makeCreamTextures();
  const honeyTextures = makeHoneyTextures();
  const plateTextures = makePlateTextures();

  const sponge = new THREE.MeshStandardMaterial({
    map: spongeTextures.map,
    bumpMap: spongeTextures.bumpMap,
    bumpScale: 0.06,
    roughness: 0.88,
    metalness: 0
  });

  const cream = new THREE.MeshPhysicalMaterial({
    map: creamTextures.map,
    bumpMap: creamTextures.bumpMap,
    bumpScale: 0.05,
    roughness: 0.52,
    metalness: 0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.48
  });

  const creamShade = new THREE.MeshStandardMaterial({
    color: 0xe4cdb2,
    roughness: 0.68,
    metalness: 0
  });

  const honey = new THREE.MeshPhysicalMaterial({
    map: honeyTextures.map,
    bumpMap: honeyTextures.bumpMap,
    bumpScale: 0.035,
    roughness: 0.3,
    metalness: 0.04,
    clearcoat: 0.42,
    clearcoatRoughness: 0.28
  });

  const honeyDeep = new THREE.MeshStandardMaterial({
    color: 0x5a3418,
    roughness: 0.5,
    metalness: 0.02
  });

  const gold = new THREE.MeshStandardMaterial({
    color: 0xc9a45c,
    roughness: 0.22,
    metalness: 1
  });

  const goldLight = new THREE.MeshStandardMaterial({
    color: 0xe2c48b,
    roughness: 0.3,
    metalness: 0.9
  });

  const flakeGold = new THREE.MeshStandardMaterial({
    color: 0xefc477,
    roughness: 0.34,
    metalness: 0.72,
    emissive: 0x3a1f08,
    emissiveIntensity: 0.35
  });

  const flakeGoldLight = new THREE.MeshStandardMaterial({
    color: 0xf8dc9f,
    roughness: 0.3,
    metalness: 0.68,
    emissive: 0x4a2a10,
    emissiveIntensity: 0.4
  });

  const plateMaterial = new THREE.MeshPhysicalMaterial({
    map: plateTextures.map,
    bumpMap: plateTextures.bumpMap,
    bumpScale: 0.02,
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22
  });

  const addMesh = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    cakeGroup.add(mesh);
    return mesh;
  };

  // Plate with a soft foot and a gold rim.
  const plate = addMesh(
    new THREE.CylinderGeometry(1.72, 1.82, 0.14, 96),
    plateMaterial,
    0, -1.72, 0
  );
  plate.receiveShadow = true;
  const foot = addMesh(
    new THREE.CylinderGeometry(0.42, 0.62, 0.1, 64),
    plateMaterial,
    0, -1.83, 0
  );
  foot.receiveShadow = true;
  const footRing = addMesh(
    new THREE.TorusGeometry(0.5, 0.018, 8, 64),
    gold,
    0, -1.875, 0
  );
  footRing.rotation.x = Math.PI / 2;
  const plateRim = addMesh(
    new THREE.TorusGeometry(1.66, 0.035, 12, 128),
    gold,
    0, -1.64, 0
  );
  plateRim.rotation.x = Math.PI / 2;
  const plateInset = addMesh(
    new THREE.CylinderGeometry(1.58, 1.58, 0.018, 96),
    creamShade,
    0, -1.655, 0
  );

  const tiers = [
    {
      radius: 1.45,
      height: 0.95,
      y: -1.18,
      color: sponge,
      collar: cream,
      stripe: honeyDeep,
      drips: 20,
      rosettes: 10
    },
    {
      radius: 1.15,
      height: 0.82,
      y: -0.18,
      color: cream,
      collar: creamShade,
      stripe: creamShade,
      drips: 16,
      rosettes: 9
    },
    {
      radius: 0.9,
      height: 0.75,
      y: 0.75,
      color: honey,
      collar: cream,
      stripe: honeyDeep,
      drips: 14,
      rosettes: 6
    }
  ];

  const dripProfile = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.035, 0.025),
    new THREE.Vector2(0.06, 0.16),
    new THREE.Vector2(0.04, 0.38),
    new THREE.Vector2(0.012, 0.52),
    new THREE.Vector2(0, 0.55)
  ];
  const dripGeometry = new THREE.LatheGeometry(dripProfile, 20);

  tiers.forEach((tier, tierIndex) => {
    const cake = addMesh(
      organicCylinderGeometry(
        tier.radius,
        tier.radius + 0.035,
        tier.height,
        900 + tierIndex,
        tier.radius > 1.3 ? 0.018 : 0.01
      ),
      tier.color,
      0, tier.y, 0
    );
    cake.castShadow = true;
    cake.receiveShadow = true;

    const stripe = addMesh(
      new THREE.TorusGeometry(tier.radius + 0.012, 0.012, 8, 128),
      tier.stripe,
      0, tier.y + tier.height * 0.48, 0
    );
    stripe.rotation.x = Math.PI / 2;

    const collar = addMesh(
      new THREE.CylinderGeometry(tier.radius + 0.075, tier.radius + 0.09, 0.14, 96),
      tier.collar,
      0, tier.y + tier.height / 2 + 0.05, 0
    );
    collar.castShadow = true;
    collar.receiveShadow = true;

    const glaze = addMesh(
      new THREE.TorusGeometry(tier.radius + 0.085, 0.012, 8, 128),
      honey,
      0, tier.y + tier.height / 2 + 0.115, 0
    );
    glaze.rotation.x = Math.PI / 2;

    const top = tier.y + tier.height / 2 + 0.18;

    for (let index = 0; index < tier.rosettes; index += 1) {
      const angle = (index / tier.rosettes) * Math.PI * 2;
      const rosette = addMesh(
        new THREE.SphereGeometry(0.105, 20, 14),
        tier.collar,
        Math.cos(angle) * (tier.radius + 0.075),
        top + 0.02,
        Math.sin(angle) * (tier.radius + 0.075)
      );
      rosette.scale.set(1, 0.55, 1);
      const center = addMesh(
        new THREE.SphereGeometry(0.032, 12, 8),
        honey,
        Math.cos(angle) * (tier.radius + 0.075),
        top - 0.005,
        Math.sin(angle) * (tier.radius + 0.075)
      );
      center.scale.set(1, 0.7, 1);
    }

    for (let index = 0; index < tier.drips; index += 1) {
      const angle = (index / tier.drips) * Math.PI * 2 + 0.07;
      const length = 0.08 + ((index * 37) % 13) / 110;
      const drip = addMesh(
        dripGeometry,
        honey,
        Math.cos(angle) * (tier.radius + 0.09),
        tier.y + tier.height / 2 + 0.12 - length / 2,
        Math.sin(angle) * (tier.radius + 0.09)
      );
      drip.scale.y = length / 0.55;
    }
  });

  // Cream base and a deeper honeycomb cluster.
  const honeycombBase = addMesh(
    new THREE.CylinderGeometry(0.68, 0.72, 0.07, 64),
    cream,
    0, 1.3, 0
  );
  honeycombBase.receiveShadow = true;
  const honeycombRing = addMesh(
    new THREE.TorusGeometry(0.66, 0.014, 8, 96),
    gold,
    0, 1.345, 0
  );
  honeycombRing.rotation.x = Math.PI / 2;

  const cells = [
    [0, 0],
    [0.36, 0], [-0.36, 0],
    [0.18, 0.416], [-0.18, 0.416],
    [0.18, -0.416], [-0.18, -0.416]
  ];

  cells.forEach(([x, z], index) => {
    const wax = addMesh(
      new THREE.CylinderGeometry(0.27, 0.27, 0.045, 6),
      creamShade,
      x, 1.365, z
    );
    wax.rotation.y = index * 0.7;
    const hole = addMesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.065, 6),
      honeyDeep,
      x, 1.39, z
    );
    hole.rotation.y = index * 0.7;
    const rim = addMesh(
      new THREE.CylinderGeometry(0.23, 0.23, 0.014, 6),
      honey,
      x, 1.428, z
    );
    rim.rotation.y = index * 0.7;
  });

  // A few wax drips over the honeycomb.
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * Math.PI * 2 + 0.4;
    const drip = addMesh(
      dripGeometry,
      honey,
      Math.cos(angle) * 0.55,
      1.4 - 0.08,
      Math.sin(angle) * 0.55
    );
    drip.scale.y = 0.55;
  }

  // Gold leaf: four small, raycast-verified flakes on the top rim, middle rim and plate.
  const flakeGeometry = makeFlakeGeometry();
  const flakeData = [
    { radius: 1.03, angle: 0.5235, y: 1.31, scale: 1.375, material: goldLight },
    { radius: 1.03, angle: 5.7585, y: 1.31, scale: 1.4, material: gold },
    { radius: 1.28, angle: 0.349, y: 0.39, scale: 1.21, material: goldLight },
    { radius: 1.76, angle: 0.2, y: -1.648, scale: 1.8, material: goldLight }
  ];

  flakeData.forEach((data) => {
    const material = data.material === goldLight ? flakeGoldLight : flakeGold;
    const flake = addMesh(
      flakeGeometry,
      material,
      Math.cos(data.angle) * data.radius,
      data.y,
      Math.sin(data.angle) * data.radius
    );
    flake.rotation.set(-Math.PI / 2, data.angle, (Math.sin(data.angle * 12.9898) - 0.5) * 0.04);
    flake.scale.setScalar(data.scale);
  });

  cakeGroup.rotation.y = 0.6;
  fitCamera();
}

function fitCamera() {
  if (!cakeGroup || !camera) return;

  cakeGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cakeGroup);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  const verticalFov = camera.fov * Math.PI / 180;
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
  const distanceV = (size.y / 2) / Math.sin(verticalFov / 2);
  const distanceH = (Math.max(size.x, size.z) / 2) / Math.tan(horizontalFov / 2);

  cakeCenter.copy(center);
  cameraDistance = Math.max(distanceV, distanceH) * 1.12;
}

function resize() {
  if (!renderer || !camera) return;
  const rect = stage.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  fitCamera();
  if (reduce.matches) frame();
}

function frame() {
  if (window.__melSerCake) {
    window.__melSerCake.frames = (window.__melSerCake.frames || 0) + 1;
  }
  const delta = Math.min(0.05, clock.getDelta());

  if (!reduce.matches) {
    cakeGroup.rotation.y += delta * 0.18;
    cakeGroup.rotation.z = Math.sin(performance.now() * 0.00035) * 0.012;
    cakeGroup.rotation.x = Math.sin(performance.now() * 0.00023) * 0.006;

    camera.position
      .copy(cakeCenter)
      .addScaledVector(cameraDirection, cameraDistance);
    camera.position.x += pointer.x * 0.1;
    camera.position.y -= pointer.y * 0.07;
  } else {
    cakeGroup.rotation.set(0, 0.6, 0);
    camera.position.copy(cakeCenter).addScaledVector(cameraDirection, cameraDistance);
  }

  camera.lookAt(cakeCenter);
  renderer.render(scene, camera);
}

function start() {
  if (running || reduce.matches) return;
  running = true;
  const tick = () => {
    if (!running) return;
    frame();
    raf = window.requestAnimationFrame(tick);
  };
  raf = window.requestAnimationFrame(tick);
}

function stop() {
  if (raf) window.cancelAnimationFrame(raf);
  raf = 0;
  running = false;
}

function init() {
  if (!window.WebGLRenderingContext) {
    markFallback('no-webgl');
    return;
  }

  try {
    buildCake();
  } catch (error) {
    markFallback('webgl-init');
    return;
  }

  clock = new THREE.Clock();
  resize();

  window.addEventListener('resize', resize, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);

  stage.addEventListener('pointermove', (event) => {
    if (reduce.matches) return;
    const rect = stage.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / rect.width - 0.5;
    pointer.y = (event.clientY - rect.top) / rect.height - 0.5;
  }, { passive: true });

  stage.addEventListener('pointerleave', () => {
    pointer.x = 0;
    pointer.y = 0;
  });

  if (reduce.matches) {
    setReady();
    frame();
    requestAnimationFrame(() => frame());
    window.setTimeout(() => {
      if (reduce.matches) frame();
    }, 250);
    window.setTimeout(() => {
      if (reduce.matches) frame();
    }, 1200);
    window.addEventListener('load', () => {
      if (reduce.matches) frame();
    });
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (reduce.matches) frame();
      });
    }
  } else {
    setReady();
    start();
  }

  window.__melSerCake.render = () => frame();
  window.__melSerCake.pause = stop;
  window.__melSerCake.resume = start;

  window.addEventListener('load', () => {
    if (reduce.matches) frame();
    else start();
  });

  window.setTimeout(() => {
    if (reduce.matches) frame();
    else start();
  }, 600);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        visible = entry.isIntersecting;
        if (visible && !reduce.matches) start();
        else stop();
      });
    }, { threshold: 0.01 }).observe(stage);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (!reduce.matches && visible) start();
  });

  if (reduce.matches) {
    reduce.addEventListener('change', () => {
      if (reduce.matches) {
        stop();
        frame();
      } else {
        start();
      }
    });
  }
}

init();
