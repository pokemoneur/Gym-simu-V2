import * as THREE from './three.module.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
let world;

function emblemTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const cx = 256, cy = 256, r = 226;
  ctx.clearRect(0, 0, 512, 512);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#ef3340'; ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#f6f1ed'; ctx.fillRect(0, 256, 512, 256);
  ctx.restore();
  ctx.lineWidth = 28; ctx.strokeStyle = '#252b39';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 25; ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
  ctx.fillStyle = '#252b39'; ctx.beginPath(); ctx.arc(cx, cy, 69, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6f1ed'; ctx.beginPath(); ctx.arc(cx, cy, 47, 0, Math.PI * 2); ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function screenTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 384);
  gradient.addColorStop(0, '#f13a48'); gradient.addColorStop(1, '#a91f32');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1024, 384);
  ctx.strokeStyle = '#f6c361'; ctx.lineWidth = 18; ctx.strokeRect(16, 16, 992, 352);
  const ballTexture = emblemTexture();
  ctx.drawImage(ballTexture.image, 376, 28, 272, 328);
  ballTexture.dispose();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#161d2a');
  scene.fog = new THREE.Fog('#161d2a', 25, 55);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 90);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'gym-three-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');

  scene.add(new THREE.HemisphereLight('#edf3ff', '#555064', 2.1));
  const key = new THREE.DirectionalLight('#fff0d4', 3.2);
  key.position.set(-5, 11, 8); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -14; key.shadow.camera.right = 14;
  key.shadow.camera.top = 15; key.shadow.camera.bottom = -15;
  scene.add(key);
  const fill = new THREE.PointLight('#ff9a64', 45, 28, 2);
  fill.position.set(0, 5.2, -4); scene.add(fill);

  const room = new THREE.Group(); scene.add(room);
  const floorParts = new THREE.Group(); room.add(floorParts);
  const decor = new THREE.Group(); room.add(decor);
  const roof = new THREE.Group(); room.add(roof);
  const editorPads = new THREE.Group(); room.add(editorPads);
  const floorMaterial = new THREE.MeshStandardMaterial({ color: '#83818a', roughness: 0.3, metalness: 0.23 });
  const wallMaterial = new THREE.MeshStandardMaterial({ color: '#414653', roughness: 0.74, metalness: 0.12 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: '#242b38', roughness: 0.66, metalness: 0.2 });
  const redMaterial = new THREE.MeshStandardMaterial({ color: '#c8293a', roughness: 0.36, metalness: 0.18 });
  const goldMaterial = new THREE.MeshStandardMaterial({ color: '#e8b554', roughness: 0.32, metalness: 0.4 });
  const courtMaterial = new THREE.MeshStandardMaterial({ color: '#c42636', roughness: 0.25, metalness: 0.16 });
  const whiteLine = new THREE.MeshStandardMaterial({ color: '#f4e9e9', roughness: 0.26, metalness: 0.12 });
  const glassMaterial = new THREE.MeshStandardMaterial({ color: '#f7dca4', emissive: '#ffb861', emissiveIntensity: 3.8, roughness: 0.2 });
  const leavesMaterial = new THREE.MeshStandardMaterial({ color: '#287f48', roughness: 0.82 });
  const potMaterial = new THREE.MeshStandardMaterial({ color: '#e1dce0', roughness: 0.34 });

  const box = (parent, x, y, z, w, h, d, material, options = {}) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = options.castShadow !== false;
    mesh.receiveShadow = options.receiveShadow !== false;
    parent.add(mesh);
    return mesh;
  };
  const plane = (parent, x, y, z, w, h, material) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };
  const torus = (parent, x, y, z, radius, tube, material) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 10, 64), material);
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y, z); parent.add(mesh); return mesh;
  };

  // Reflective tiled room shell and a fixed, raised battle floor.
  box(floorParts, 0, -0.22, 0, 20, 0.42, 22, floorMaterial);
  const tileLine = new THREE.MeshStandardMaterial({ color: '#aeb0b6', roughness: 0.4, metalness: 0.12 });
  for (let x = -9; x <= 9; x += 2) box(floorParts, x, 0.002, 0, 0.025, 0.012, 21.7, tileLine, { castShadow: false });
  for (let z = -10; z <= 10; z += 2) box(floorParts, 0, 0.003, z, 19.7, 0.012, 0.025, tileLine, { castShadow: false });
  box(floorParts, 0, 0.045, -1.05, 12.2, 0.13, 8.3, darkMaterial);
  box(floorParts, 0, 0.12, -1.05, 11.8, 0.06, 7.9, courtMaterial);
  // Court boundary, center line, arcs and central emblem.
  const courtY = 0.16;
  box(floorParts, 0, courtY, -4.82, 11.35, 0.045, 0.085, whiteLine, { castShadow: false });
  box(floorParts, 0, courtY, 2.72, 11.35, 0.045, 0.085, whiteLine, { castShadow: false });
  box(floorParts, -5.63, courtY, -1.05, 0.085, 0.045, 7.55, whiteLine, { castShadow: false });
  box(floorParts, 5.63, courtY, -1.05, 0.085, 0.045, 7.55, whiteLine, { castShadow: false });
  box(floorParts, 0, courtY + 0.004, -1.05, 0.065, 0.045, 7.65, whiteLine, { castShadow: false });
  const emblem = new THREE.Mesh(new THREE.CircleGeometry(1.35, 64), new THREE.MeshBasicMaterial({ map: emblemTexture(), transparent: true, depthWrite: false }));
  emblem.rotation.x = -Math.PI / 2; emblem.position.set(0, courtY + 0.035, -1.05); floorParts.add(emblem);
  for (const z of [-4.6, 2.5]) torus(floorParts, 0, courtY + 0.025, z, 1.22, 0.045, whiteLine);
  for (const side of [-1, 1]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.045, 8, 42, Math.PI), whiteLine);
    arc.rotation.set(-Math.PI / 2, 0, side < 0 ? Math.PI : 0); arc.position.set(side * 4.25, courtY + 0.02, -1.05); floorParts.add(arc);
  }

  // Back and side walls with reinforced columns and red league trim.
  box(room, 0, 3.85, -10.7, 20, 7.7, 0.55, wallMaterial);
  box(room, -10, 3.85, 0, 0.55, 7.7, 22, wallMaterial);
  box(room, 10, 3.85, 0, 0.55, 7.7, 22, wallMaterial);
  box(room, 0, 1.05, -10.35, 19.7, 0.72, 0.12, redMaterial);
  box(room, 0, 6.05, -10.35, 19.7, 0.5, 0.14, redMaterial);
  for (const x of [-9.2, -6.5, -3.8, 3.8, 6.5, 9.2]) {
    box(room, x, 3.55, -10.26, 0.58, 6.35, 0.42, darkMaterial);
    box(room, x, 3.55, -10.02, 0.08, 6.05, 0.025, goldMaterial, { castShadow: false });
  }
  // Side wall lower trim, vertical piers and wall lamps.
  for (const side of [-1, 1]) {
    box(room, side * 9.7, 1.1, 0, 0.13, 0.68, 21.5, redMaterial);
    for (const z of [-8, -4, 0, 4, 8]) {
      box(room, side * 9.6, 3.6, z, 0.62, 6.0, 0.52, darkMaterial);
      const lamp = box(room, side * 9.25, 3.6, z + 1.3, 0.12, 1.15, 0.58, glassMaterial, { castShadow: false });
      const glow = new THREE.PointLight('#ffd18c', 13, 6, 2);
      glow.position.set(side * 8.95, 4, z + 1.3); room.add(glow);
      if (lamp) lamp.userData.fixture = true;
    }
  }

  // League sign, banners and wall sconces.
  const screenFrame = new THREE.MeshStandardMaterial({ color: '#202a3a', roughness: 0.34, metalness: 0.45 });
  box(room, 0, 5.15, -10.0, 5.8, 2.55, 0.32, screenFrame);
  plane(room, 0, 5.15, -9.82, 5.35, 2.08, new THREE.MeshBasicMaterial({ map: screenTexture() }));
  const banner = new THREE.MeshStandardMaterial({ color: '#c82a3b', roughness: 0.62, side: THREE.DoubleSide });
  const bannerAccent = new THREE.MeshStandardMaterial({ color: '#f2c56f', roughness: 0.42, side: THREE.DoubleSide });
  const bannerMark = new THREE.MeshBasicMaterial({ map: emblemTexture(), transparent: true, side: THREE.DoubleSide });
  for (const x of [-7.8, -4.8, 4.8, 7.8]) {
    const hanging = new THREE.Group(); hanging.userData.isBanner = true; room.add(hanging);
    box(hanging, x, 4.0, -9.86, 1.2, 3.7, 0.12, banner);
    box(hanging, x, 2.2, -9.78, 1.04, 0.045, 0.035, bannerAccent, { castShadow: false });
    const mark = plane(hanging, x, 4.7, -9.77, 0.72, 0.72, bannerMark);
    mark.material = bannerMark;
    box(hanging, x, 5.82, -9.77, 1.1, 0.045, 0.035, bannerAccent, { castShadow: false });
  }

  // Benches, low-poly potted plants and the entry podium.
  function makeBench(x, z, side) {
    const group = new THREE.Group(); group.userData.kind = 'furniture'; group.userData.furnitureType = 'bench'; group.position.set(x, 0, z); decor.add(group);
    const wood = new THREE.MeshStandardMaterial({ color: '#473d3a', roughness: 0.55 });
    const metal = new THREE.MeshStandardMaterial({ color: '#242b37', roughness: 0.4, metalness: 0.5 });
    box(group, 0, 0.62, 0, 2.5, 0.18, 0.72, wood);
    for (const dx of [-0.95, 0.95]) box(group, dx, 0.31, 0, 0.12, 0.62, 0.12, metal);
    if (side) box(group, 0, 1.15, -0.28, 2.5, 0.92, 0.14, wood);
  }
  function makeAltFurniture(x, z, type) {
    const group = new THREE.Group(); group.userData.kind = 'furniture'; group.userData.furnitureType = type; group.position.set(x, 0, z); group.visible = false; decor.add(group);
    const wood = new THREE.MeshStandardMaterial({ color: type === 'table' ? '#684d3e' : '#596577', roughness: 0.5 });
    const metal = new THREE.MeshStandardMaterial({ color: '#242b37', roughness: 0.4, metalness: 0.5 });
    if (type === 'table') {
      box(group, 0, 0.82, 0, 2.1, 0.16, 0.86, wood);
      for (const dx of [-0.82, 0.82]) for (const dz of [-0.28, 0.28]) box(group, dx, 0.4, dz, 0.12, 0.8, 0.12, metal);
      box(group, 0, 0.92, 0, 1.8, 0.035, 0.64, goldMaterial, { castShadow: false });
    } else {
      for (const dx of [-0.72, 0, 0.72]) {
        box(group, dx, 0.5, 0, 0.62, 0.2, 0.62, wood);
        for (const ox of [-0.2, 0.2]) for (const oz of [-0.2, 0.2]) box(group, dx + ox, 0.24, oz, 0.07, 0.48, 0.07, metal);
      }
    }
  }
  for (const side of [-1, 1]) for (const z of [-6.6, 1.0, 7.0]) {
    makeBench(side * 8.35, z, false);
    makeAltFurniture(side * 8.35, z, 'seat');
    makeAltFurniture(side * 8.35, z, 'table');
  }
  function makePlant(x, z, scale = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); decor.add(g);
    box(g, 0, 0.37, 0, 0.82, 0.72, 0.82, potMaterial);
    const soil = new THREE.MeshStandardMaterial({ color: '#493b30', roughness: 1 });
    box(g, 0, 0.75, 0, 0.69, 0.05, 0.69, soil, { castShadow: false });
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.45, 5), leavesMaterial);
      const a = i * Math.PI * 2 / 7;
      leaf.position.set(Math.cos(a) * 0.35, 1.43 + (i % 3) * 0.1, Math.sin(a) * 0.35);
      leaf.rotation.z = Math.cos(a) * -0.5; leaf.rotation.x = Math.sin(a) * 0.5;
      leaf.castShadow = true; g.add(leaf);
    }
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.43, 1), leavesMaterial);
    crown.position.y = 2.05; crown.castShadow = true; g.add(crown);
  }
  for (const side of [-1, 1]) { makePlant(side * 8.1, -7.5, 1.08); makePlant(side * 8.1, 7.2, 0.88); }
  box(decor, 0, 0.18, 9.0, 3.9, 0.36, 1.5, darkMaterial);
  box(decor, 0, 0.39, 9.0, 3.6, 0.07, 1.25, redMaterial);
  box(decor, 0, 0.44, 9.0, 3.25, 0.025, 0.045, goldMaterial, { castShadow: false });

  // Ceiling and red support beams are hidden during the overhead editor view.
  box(roof, 0, 7.75, 0, 20.5, 0.3, 22.5, darkMaterial);
  for (const z of [-8, -4, 0, 4, 8]) box(roof, 0, 7.48, z, 20, 0.22, 0.35, redMaterial);
  for (const x of [-8, -4, 0, 4, 8]) box(roof, x, 7.48, 0, 0.35, 0.22, 22, redMaterial);
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff2d5', emissive: '#ffb768', emissiveIntensity: 3.2, roughness: 0.2 });
  for (const x of [-7, -3.5, 0, 3.5, 7]) for (const z of [-6, 0, 6]) {
    box(roof, x, 7.27, z, 1.0, 0.08, 0.72, lampMat, { castShadow: false });
    if (Math.abs(x) === 7 && Math.abs(z) === 6) {
      const light = new THREE.PointLight('#ffd59b', 8, 8, 2.1); light.position.set(x, 6.85, z); roof.add(light);
    }
  }

  // Four cyan platforms appear only in the customization view.
  const padMaterial = new THREE.MeshStandardMaterial({ color: '#24344b', roughness: 0.34, metalness: 0.38, emissive: '#00cfff', emissiveIntensity: 0.18 });
  const cyan = new THREE.MeshStandardMaterial({ color: '#6beaff', emissive: '#00d7ff', emissiveIntensity: 4.2, roughness: 0.2 });
  for (const x of [-4.0, 4.0]) for (const z of [-3.1, 1.1]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.13, 1.2, 0.12, 48), padMaterial);
    pad.position.set(x, 0.24, z); pad.receiveShadow = true; editorPads.add(pad);
    torus(editorPads, x, 0.34, z, 0.9, 0.06, cyan);
    torus(editorPads, x, 0.35, z, 0.68, 0.018, whiteLine);
  }
  editorPads.visible = false;

  return { scene, camera, renderer, room, roof, floorParts, decor, editorPads, floorMaterial, wallMaterial, key, fill,
    currentTarget: new THREE.Vector3(0, 2.2, -0.9), mode: null, transition: null, host: null, resizeObserver: null,
    restPosition: new THREE.Vector3(0, 8.6, 18.5), restTarget: new THREE.Vector3(0, 2.35, -1.0),
    editPosition: new THREE.Vector3(0, 23.8, 0.03), editTarget: new THREE.Vector3(0, 0.1, 0) };
}

function animate(now) {
  if (!world) return;
  const w = world;
  if (!w.host?.isConnected) { requestAnimationFrame(animate); return; }
  if (w.transition) {
    const t = clamp((now - w.transition.start) / 760, 0, 1);
    const eased = t * t * (3 - 2 * t);
    w.camera.position.lerpVectors(w.transition.fromPosition, w.transition.toPosition, eased);
    w.currentTarget.lerpVectors(w.transition.fromTarget, w.transition.toTarget, eased);
    if (t >= 1) w.transition = null;
  }
  w.camera.lookAt(w.currentTarget);
  w.renderer.render(w.scene, w.camera);
  requestAnimationFrame(animate);
}

function settingsFor(stage) {
  const style = getComputedStyle(stage);
  const select = name => stage.querySelector(`[data-gs-setting="${name}"]`)?.value;
  return {
    floor: style.getPropertyValue('--gs-floor').trim() || '#98735c',
    wall: style.getPropertyValue('--gs-wall').trim() || '#743c3c',
    light: Number(style.getPropertyValue('--gs-light').trim()) || 1,
    furniture: select('furniture') || 'bench',
    banner: select('banner') !== 'no',
    mode: stage.classList.contains('gs-editor') ? 'editor' : 'standard'
  };
}

function applySettings(stage) {
  const w = world, setting = settingsFor(stage);
  w.floorMaterial.color.set(setting.floor);
  w.wallMaterial.color.set(setting.wall);
  w.key.intensity = 3.2 * setting.light;
  w.fill.intensity = 45 * setting.light;
  w.roof.visible = setting.mode !== 'editor';
  w.editorPads.visible = setting.mode === 'editor';
  w.decor.children.forEach(item => {
    if (item.userData.kind === 'furniture') item.visible = item.userData.furnitureType === setting.furniture;
  });
  if (!setting.banner) {
    // Keep the architecture and screen intact; hide the four hanging league banners.
    w.room.children.forEach(item => { if (item.userData.isBanner) item.visible = false; });
  } else {
    w.room.children.forEach(item => { if (item.userData.isBanner) item.visible = true; });
  }
  if (w.mode !== setting.mode) {
    const edit = setting.mode === 'editor';
    const fromPosition = w.camera.position.clone(), fromTarget = w.currentTarget.clone();
    w.transition = { start: performance.now(), fromPosition, fromTarget,
      toPosition: (edit ? w.editPosition : w.restPosition).clone(),
      toTarget: (edit ? w.editTarget : w.restTarget).clone() };
    w.mode = setting.mode;
  }
}

export function mountGymScene(stage) {
  if (!stage) return;
  try {
    if (!world) {
      world = buildWorld();
      world.camera.position.copy(world.restPosition);
      world.camera.lookAt(world.restTarget);
      world.currentTarget.copy(world.restTarget);
      world.mode = 'standard';
      requestAnimationFrame(animate);
    }
    if (world.host !== stage) {
      world.resizeObserver?.disconnect();
      stage.appendChild(world.renderer.domElement);
      world.host = stage;
      world.resizeObserver = new ResizeObserver(() => {
        if (!world?.host) return;
        const { width, height } = world.host.getBoundingClientRect();
        if (width < 2 || height < 2) return;
        world.renderer.setSize(width, height, false);
        world.camera.aspect = width / height;
        world.camera.updateProjectionMatrix();
      });
      world.resizeObserver.observe(stage);
    }
    stage.closest('.gs-scene')?.classList.add('gs-scene-three-ready');
    applySettings(stage.closest('.gs-scene') || stage);
  } catch (error) {
    console.error('GymSimu 3D gym could not start:', error);
    stage.closest('.gs-scene')?.classList.remove('gs-scene-three-ready');
  }
}
