import * as THREE from './three.module.js';
import { GymArenaManager, ARENA_SPAWN_POINTS } from './GymArenaLoader.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const DECORATION_COSTS = { chair: 250, table: 500, plant: 200, trophy: 750 };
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

function floorReflectionTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createLinearGradient(0, 0, 128, 0);
  glow.addColorStop(0, 'rgba(255,214,164,0)');
  glow.addColorStop(0.28, 'rgba(255,214,164,.12)');
  glow.addColorStop(0.47, 'rgba(255,246,224,.55)');
  glow.addColorStop(0.54, 'rgba(255,255,255,.62)');
  glow.addColorStop(0.72, 'rgba(255,214,164,.16)');
  glow.addColorStop(1, 'rgba(255,214,164,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 128, 512);
  const fade = ctx.createLinearGradient(0, 0, 0, 512);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(0.18, 'rgba(0,0,0,.8)');
  fade.addColorStop(0.82, 'rgba(0,0,0,.8)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = fade; ctx.fillRect(0, 0, 128, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function gymReflectionEnvironment() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#111827'); sky.addColorStop(.38, '#53617a');
  sky.addColorStop(.58, '#d6d5dc'); sky.addColorStop(1, '#283247');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 1024, 512);
  // Soft studio panels create the broad porcelain and metal reflections seen in
  // the Blender preview, without relying on an external HDR file.
  for (const x of [70, 220, 370, 512, 654, 804, 954]) {
    const glow = ctx.createRadialGradient(x, 245, 4, x, 245, 110);
    glow.addColorStop(0, 'rgba(255,249,239,.92)');
    glow.addColorStop(.18, 'rgba(223,235,255,.62)');
    glow.addColorStop(1, 'rgba(190,211,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(x - 110, 135, 220, 220);
    ctx.fillStyle = 'rgba(255,250,242,.96)';
    ctx.fillRect(x - 36, 185, 72, 12);
  }
  for (const y of [86, 426]) {
    ctx.fillStyle = 'rgba(201,35,57,.48)';
    ctx.fillRect(0, y, 1024, 8);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

async function loadGymModel(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Gym model request failed (${response.status})`);
  const file = await response.arrayBuffer();
  const view = new DataView(file);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw new Error('Unsupported gym GLB file');
  let offset = 12, document, binary;
  while (offset + 8 <= file.byteLength) {
    const length = view.getUint32(offset, true), type = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (type === 0x4e4f534a) document = JSON.parse(new TextDecoder().decode(new Uint8Array(file, start, length)));
    if (type === 0x004e4942) binary = new DataView(file, start, length);
    offset = start + length;
  }
  if (!document || !binary) throw new Error('Gym GLB is missing scene data');

  const accessorValues = index => {
    const accessor = document.accessors[index], bufferView = document.bufferViews[accessor.bufferView];
    const componentInfo = {
      5120: [1, 'getInt8', Int8Array], 5121: [1, 'getUint8', Uint8Array],
      5122: [2, 'getInt16', Int16Array], 5123: [2, 'getUint16', Uint16Array],
      5125: [4, 'getUint32', Uint32Array], 5126: [4, 'getFloat32', Float32Array]
    }[accessor.componentType];
    const components = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[accessor.type];
    if (!componentInfo || !components) throw new Error('Gym model uses an unsupported vertex format');
    const [bytes, getter, ArrayType] = componentInfo;
    const elementBytes = bytes * components, stride = bufferView.byteStride || elementBytes;
    const start = (bufferView.byteOffset || 0) + (accessor.byteOffset || 0), values = new ArrayType(accessor.count * components);
    for (let row = 0; row < accessor.count; row++) for (let col = 0; col < components; col++) {
      let value = binary[getter](start + row * stride + col * bytes, true);
      if (accessor.normalized) {
        if (accessor.componentType === 5120) value = Math.max(value / 127, -1);
        else if (accessor.componentType === 5121) value /= 255;
        else if (accessor.componentType === 5122) value = Math.max(value / 32767, -1);
        else if (accessor.componentType === 5123) value /= 65535;
      }
      values[row * components + col] = value;
    }
    return { values, components, ArrayType };
  };

  const materials = (document.materials || []).map(def => {
    const pbr = def.pbrMetallicRoughness || {}, factor = pbr.baseColorFactor || [1, 1, 1, 1];
    const color = new THREE.Color().setRGB(factor[0], factor[1], factor[2], THREE.SRGBColorSpace);
    const emission = def.emissiveFactor || [0, 0, 0];
    const mat = new THREE.MeshStandardMaterial({ color, roughness: pbr.roughnessFactor ?? 1, metalness: pbr.metallicFactor ?? 1,
      side: def.doubleSided ? THREE.DoubleSide : THREE.FrontSide, transparent: def.alphaMode === 'BLEND', opacity: factor[3] });
    mat.name = def.name || 'Gym model material';
    if (emission.some(n => n > 0)) mat.emissive.setRGB(emission[0], emission[1], emission[2], THREE.SRGBColorSpace);
    const strength = def.extensions?.KHR_materials_emissive_strength?.emissiveStrength;
    if (strength) mat.emissiveIntensity = strength;
    return mat;
  });

  const makeMesh = meshDef => {
    const group = new THREE.Group(); group.name = meshDef.name || 'Gym assembly';
    for (const primitive of meshDef.primitives || []) {
      const geometry = new THREE.BufferGeometry();
      for (const [semantic, accessorIndex] of Object.entries(primitive.attributes || {})) {
        const attribute = accessorValues(accessorIndex);
        const name = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color' }[semantic];
        if (name) geometry.setAttribute(name, new THREE.BufferAttribute(attribute.values, attribute.components));
      }
      if (primitive.indices !== undefined) geometry.setIndex(new THREE.BufferAttribute(accessorValues(primitive.indices).values, 1));
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      const material = materials[primitive.material] || new THREE.MeshStandardMaterial({ color: '#b7b2ba', roughness: .38 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = meshDef.name || 'Gym surface'; mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  };

  const nodes = (document.nodes || []).map((node, index) => {
    const object = new THREE.Group();
    object.name = node.name || `Gym node ${index}`;
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    if (node.matrix) { object.matrix.fromArray(node.matrix); object.matrix.decompose(object.position, object.quaternion, object.scale); }
    if (node.mesh !== undefined) object.add(makeMesh(document.meshes[node.mesh]));
    return object;
  });
  (document.nodes || []).forEach((node, index) => (node.children || []).forEach(child => nodes[index].add(nodes[child])));
  const root = new THREE.Group(); root.name = 'Blender Gym Room';
  const sceneDef = (document.scenes || [])[document.scene || 0];
  for (const index of sceneDef?.nodes || nodes.map((_, i) => i).filter(i => !(document.nodes || []).some(n => (n.children || []).includes(i)))) root.add(nodes[index]);
  const nodeByIndex = nodes;
  (document.nodes || []).forEach((nodeDef, index) => {
    const node = nodeByIndex[index];
    for (const [key, value] of Object.entries(nodeDef.extras || {})) node.userData[key] = value;
  });
  (document.meshes || []).forEach((meshDef, index) => {
    for (const nodeDef of document.nodes || []) if (nodeDef.mesh === index && nodeDef.extras) {
      for (const [key, value] of Object.entries(nodeDef.extras)) {
        const node = nodeByIndex[document.nodes.indexOf(nodeDef)];
        node.traverse(object => { object.userData[key] = value; });
      }
    }
  });
  // Blender exports each chair/plant/banner component as its own node. Wrap
  // parts sharing an editGroup in one movable Three.js group without changing
  // their original room-space transforms.
  const editableGroups = new Map();
  for (const node of nodes) {
    const id = node.userData.editGroup;
    if (!id) continue;
    let group = editableGroups.get(id);
    if (!group) {
      group = new THREE.Group();
      group.name = `Editable ${id}`;
      group.userData.editGroup = id;
      group.userData.feature = node.userData.feature;
      group.userData.variant = node.userData.variant;
      group.userData.editableRoot = true;
      editableGroups.set(id, group);
      root.add(group);
    }
    const parent = node.parent;
    parent?.remove(node);
    group.add(node);
  }
  // Give each multi-part furnishing a pivot at its own center. This keeps
  // rotations local to a bench/banner/plant instead of orbiting the gym origin.
  for (const group of editableGroups.values()) {
    group.updateMatrixWorld(true);
    const center = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
    group.position.copy(center);
    for (const part of group.children) part.position.sub(center);
    group.updateMatrixWorld(true);
  }
  return root;
}

function makeAddedDecoration(kind, id) {
  const group = new THREE.Group();
  group.name = `Placed ${kind}`;
  group.userData.editGroup = id;
  group.userData.feature = kind === 'plant' ? 'plant' : 'furniture';
  group.userData.variant = kind === 'chair' ? 'seat' : kind;
  const mat = (color, roughness = .62, metalness = .05) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const addBox = (name, x, y, z, w, h, d, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.name = name; mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  if (kind === 'chair') {
    const frame = mat('#626c7a', .32, .55), cushion = mat('#29364b');
    addBox('Chair seat', 0, .48, 0, .85, .14, .78, cushion);
    addBox('Chair back', 0, .92, -.31, .85, .78, .12, cushion);
    for (const x of [-.32, .32]) for (const z of [-.27, .27]) addBox('Chair leg', x, .22, z, .08, .45, .08, frame);
  } else if (kind === 'table') {
    const top = mat('#8b493a'), frame = mat('#515b6c', .34, .48);
    addBox('Table top', 0, .72, 0, 1.65, .16, 1.0, top);
    for (const x of [-.68, .68]) for (const z of [-.38, .38]) addBox('Table leg', x, .35, z, .10, .7, .10, frame);
  } else if (kind === 'plant') {
    const pot = mat('#e0dadd', .35), soil = mat('#443629'), leaf = mat('#338c56', .8);
    const planter = new THREE.Mesh(new THREE.CylinderGeometry(.42, .34, .62, 16), pot); planter.position.y = .31; group.add(planter);
    const earth = new THREE.Mesh(new THREE.CylinderGeometry(.31, .31, .04, 16), soil); earth.position.y = .63; group.add(earth);
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9, blade = new THREE.Mesh(new THREE.SphereGeometry(.19, 8, 6), leaf);
      blade.scale.set(.55, 1.9, .38); blade.position.set(Math.cos(a) * .24, .98 + (i % 3) * .12, Math.sin(a) * .24); blade.rotation.z = Math.cos(a) * -.5; blade.rotation.x = Math.sin(a) * .4; group.add(blade);
    }
  } else if (kind === 'trophy') {
    const gold = mat('#e5b64a', .2, .72), dark = mat('#43516a', .3, .5);
    addBox('Trophy base', 0, .12, 0, .7, .18, .48, dark);
    addBox('Trophy stem', 0, .36, 0, .16, .32, .16, gold);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.22, .42, .46, 12, 1, true), gold); cup.position.y = .76; cup.castShadow = true; group.add(cup);
  }
  group.userData.placedDecoration = true;
  group.userData.decorationType = kind;
  group.userData.editableRoot = true;
  return group;
}

function discardAddedDecoration(group) {
  group.parent?.remove(group);
  group.traverse(object => {
    if (!object.isMesh) return;
    object.geometry?.dispose();
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) material?.dispose();
  });
}

function initializeEditableRoom(model, config = {}) {
  const w = world;
  for (const [id, group] of w.editGroups) {
    if (group.userData.placedDecoration) discardAddedDecoration(group);
    else {
      if (group.userData.templatePosition) group.position.copy(group.userData.templatePosition);
      if (group.userData.templateRotation) group.rotation.copy(group.userData.templateRotation);
      group.userData.manualVisible = true;
      group.visible = true;
    }
  }
  w.pendingGroup = null;
  if (w.selectedGroup || w.selectionHelper) chooseEditableGroup(null);
  w.editGroups.clear();
  model.traverse(object => { if (object.userData.editableRoot && object.userData.editGroup) w.editGroups.set(object.userData.editGroup, object); });
  for (const group of w.editGroups.values()) {
    group.userData.templatePosition ||= group.position.clone();
    group.userData.templateRotation ||= group.rotation.clone();
  }
  for (const [id, saved] of Object.entries(config.decorations || {})) {
    const group = w.editGroups.get(id);
    if (!group || !saved) continue;
    if (Array.isArray(saved.position)) group.position.fromArray(saved.position);
    if (Array.isArray(saved.rotation)) group.rotation.set(saved.rotation[0] || 0, saved.rotation[1] || 0, saved.rotation[2] || 0);
    group.userData.manualVisible = saved.visible !== false;
    group.visible = group.userData.manualVisible;
  }
  for (const saved of config.placedDecorations || []) {
    if (!saved?.id || !['chair', 'table', 'plant', 'trophy'].includes(saved.type) || w.editGroups.has(saved.id)) continue;
    const group = makeAddedDecoration(saved.type, saved.id);
    if (Array.isArray(saved.position)) group.position.fromArray(saved.position);
    if (Array.isArray(saved.rotation)) group.rotation.set(saved.rotation[0] || 0, saved.rotation[1] || 0, saved.rotation[2] || 0);
    group.userData.manualVisible = saved.visible !== false;
    group.visible = group.userData.manualVisible;
    model.add(group); w.editGroups.set(saved.id, group);
  }
}

function editorLabel(text) {
  const scene = world?.host?.closest('.gs-scene');
  const panel = scene?.closest('.ground-space') || scene;
  const label = panel?.querySelector('[data-gs-selection]');
  if (label) label.textContent = text;
}

function chooseEditableGroup(group) {
  const w = world;
  if (w.selectionHelper) { w.scene.remove(w.selectionHelper); w.selectionHelper.geometry.dispose(); w.selectionHelper.material.dispose(); }
  w.selectedGroup = group || null;
  w.selectionHelper = group ? new THREE.BoxHelper(group, '#ffd166') : null;
  if (w.selectionHelper) w.scene.add(w.selectionHelper);
  editorLabel(group ? `${group.userData.editGroup} selected · drag to move · press R to rotate` : 'Select a furnishing or decoration in the room');
}

function saveEditableRoom() {
  const w = world, config = w.config || (w.config = {});
  config.decorations = {};
  config.placedDecorations = [];
  for (const [id, group] of w.editGroups) {
    const record = { position: group.position.toArray(), rotation: [group.rotation.x, group.rotation.y, group.rotation.z], visible: group.userData.manualVisible !== false };
    if (group.userData.placedDecoration) config.placedDecorations.push({ id, type: group.userData.decorationType, ...record });
    else config.decorations[id] = record;
  }
  w.onSave?.();
}

function resetEditableFurnishings() {
  const w = world;
  for (const [id, group] of [...w.editGroups]) {
    if (group.userData.placedDecoration) { discardAddedDecoration(group); w.editGroups.delete(id); }
    else {
      group.position.copy(group.userData.templatePosition || new THREE.Vector3());
      group.rotation.copy(group.userData.templateRotation || new THREE.Euler());
      group.userData.manualVisible = true;
      group.visible = true;
    }
  }
  w.pendingGroup = null;
  chooseEditableGroup(null);
}

function pointerGroundPoint(event) {
  const w = world, rect = w.renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  w.raycaster.setFromCamera(pointer, w.camera);
  const point = new THREE.Vector3();
  return w.raycaster.ray.intersectPlane(w.groundPlane, point) ? point : null;
}

function placeWithinRoom(group, x, z) {
  const w = world;
  const wasVisible = group.visible;
  group.visible = true;
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group), size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  group.visible = wasVisible;
  const offsetX = center.x - group.position.x, offsetZ = center.z - group.position.z;
  const halfX = Math.max(.25, size.x / 2), halfZ = Math.max(.25, size.z / 2);
  const gx = Math.round(x * 2) / 2, gz = Math.round(z * 2) / 2;
  const cx = gx + offsetX, cz = gz + offsetZ;
  if (cx - halfX < -7.2 || cx + halfX > 7.2 || cz - halfZ < -6.0 || cz + halfZ > 6.0) return null;
  // Keep the entire permanent battlefield clear of placeable furnishings.
  const overlapX = cx + halfX > -3.8 && cx - halfX < 3.8;
  const overlapZ = cz + halfZ > -2.8 && cz - halfZ < 2.0;
  if (overlapX && overlapZ) return null;
  return { x: gx, z: gz };
}

function bindPointerEditor() {
  const w = world, canvas = w.renderer.domElement;
  if (w.pointerCanvas === canvas) return;
  w.pointerCleanup?.();
  w.pointerCanvas = canvas;
  canvas.tabIndex = 0;
  const onDown = event => {
    if (w.mode !== 'editor' || !w.model) return;
    const point = pointerGroundPoint(event);
    if (w.pendingGroup && point) {
      const position = placeWithinRoom(w.pendingGroup, point.x, point.z);
      if (!position) { editorLabel('That spot is outside the room or blocks the battlefield'); return; }
      const kind = w.pendingGroup.userData.decorationType;
      if ((w.config.inventory?.[kind] || 0) < 1) { discardAddedDecoration(w.pendingGroup); w.editGroups.delete(w.pendingGroup.userData.editGroup); w.pendingGroup = null; editorLabel(`No ${kind} in decoration inventory · buy one first`); return; }
      w.config.inventory[kind]--;
      w.pendingGroup.visible = true; w.pendingGroup.position.set(position.x, 0, position.z);
      w.pendingGroup.userData.purchased = true;
      w.pendingGroup = null; canvas.style.cursor = 'grab';
      chooseEditableGroup(null); saveEditableRoom();
      editorLabel('Decoration placed · drag it to adjust position');
      event.preventDefault(); return;
    }
    const rect = canvas.getBoundingClientRect(), pointer = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    w.raycaster.setFromCamera(pointer, w.camera);
    const hit = w.raycaster.intersectObject(w.model, true).find(result => {
      let node = result.object;
      while (node && !node.userData.editableRoot) node = node.parent;
      result.editableGroup = node; return !!node;
    });
    if (!hit?.editableGroup || !point) { chooseEditableGroup(null); return; }
    chooseEditableGroup(hit.editableGroup);
    w.dragging = { group: hit.editableGroup, offsetX: hit.editableGroup.position.x - point.x, offsetZ: hit.editableGroup.position.z - point.z };
    canvas.setPointerCapture?.(event.pointerId); canvas.style.cursor = 'grabbing'; event.preventDefault();
  };
  const onMove = event => {
    if (w.mode !== 'editor') return;
    const point = pointerGroundPoint(event);
    if (w.pendingGroup && point) {
      const position = placeWithinRoom(w.pendingGroup, point.x, point.z);
      w.pendingGroup.visible = !!position;
      if (position) w.pendingGroup.position.set(position.x, 0, position.z);
      editorLabel(position ? `Place ${w.pendingGroup.userData.decorationType} · click to confirm` : 'Move away from the boundary and battlefield');
    } else if (w.dragging && point) {
      const position = placeWithinRoom(w.dragging.group, point.x + w.dragging.offsetX, point.z + w.dragging.offsetZ);
      if (position) w.dragging.group.position.set(position.x, w.dragging.group.position.y, position.z);
    } else if (!w.pendingGroup) {
      const rect = canvas.getBoundingClientRect(), p = new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      w.raycaster.setFromCamera(p, w.camera);
      const hit = w.raycaster.intersectObject(w.model, true).find(r => { let n = r.object; while (n && !n.userData.editableRoot) n = n.parent; return !!n; });
      canvas.style.cursor = hit ? 'grab' : 'default';
    }
  };
  const onUp = () => { if (w.dragging) { w.dragging = null; canvas.style.cursor = 'grab'; saveEditableRoom(); } };
  const onKey = event => {
    if (w.mode !== 'editor' || !w.selectedGroup) return;
    if (event.key.toLowerCase() === 'r') { w.selectedGroup.rotation.y += Math.PI / 12; saveEditableRoom(); }
  };
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp); canvas.addEventListener('keydown', onKey);
  w.pointerCleanup = () => { canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp); canvas.removeEventListener('keydown', onKey); };
}

function bindEditorButtons(scene) {
  const w = world;
  if (w.editorScene === scene) return;
  w.editorScene?.removeEventListener('click', w.editorClick);
  w.editorScene = scene;
  w.editorClick = event => {
    const button = event.target.closest('[data-gs-edit]');
    if (!button) return;
    event.preventDefault();
    const action = button.dataset.gsEdit;
    if (action === 'buy') {
      const kind = scene.querySelector('[data-gs-place-type]')?.value;
      const cost = DECORATION_COSTS[kind];
      Promise.resolve(w.onPurchase ? w.onPurchase(kind, cost) : true).then(ok => {
        if (ok) {
          w.config.inventory ||= {}; w.config.inventory[kind] = (w.config.inventory[kind] || 0) + 1;
          w.onSave?.();
          editorLabel(`Purchased ${kind} · ${w.config.inventory[kind]} ready to place`);
        } else editorLabel(`Not enough gym funds to buy ${kind} · costs ${cost}`);
      });
    } else if (action === 'place') {
      const kind = scene.querySelector('[data-gs-place-type]')?.value;
      if (!['chair', 'table', 'plant', 'trophy'].includes(kind)) return;
      if (!w.model) { editorLabel('The Blender gym is still loading · try again in a moment'); return; }
      if ((w.config.inventory?.[kind] || 0) < 1) { editorLabel(`Buy a ${kind} before placing it · ${DECORATION_COSTS[kind]} funds`); return; }
      if (w.pendingGroup) { discardAddedDecoration(w.pendingGroup); w.editGroups.delete(w.pendingGroup.userData.editGroup); }
      const id = `decoration-${kind}-${Date.now()}`;
      const group = makeAddedDecoration(kind, id); group.visible = false; w.model.add(group); w.editGroups.set(id, group); w.pendingGroup = group;
      editorLabel(`Move over a free floor tile and click to place the ${kind}`);
    } else if (action === 'rotate' && w.selectedGroup) {
      w.selectedGroup.rotation.y += Math.PI / 12; saveEditableRoom();
    } else if (action === 'remove' && w.selectedGroup) {
      const group = w.selectedGroup;
      if (group.userData.placedDecoration) { discardAddedDecoration(group); w.editGroups.delete(group.userData.editGroup); }
      else { group.userData.manualVisible = false; group.visible = false; }
      w.selectedGroup = null; chooseEditableGroup(null); saveEditableRoom();
    } else if (action === 'reset') {
      resetEditableFurnishings();
      applySettings(w.host?.closest('.gs-scene') || scene);
      saveEditableRoom(); editorLabel('Movable furnishings reset to the original room layout');
    } else if (action === 'reset-room') {
      Object.assign(w.config, { floor: 'stone', wall: 'slate', court: 'original', curtains: 'original', light: 'cool',
        furniture: 'bench', banner: true, plants: true, floorColor: '#b5b9c6', wallColor: '#aebbd2', courtColor: '#a91635',
        borderColor: '#3d4656', lineColor: '#f7f5f2', accentColor: '#e03545', ceilingColor: '#293142', curtainColor: '#c82a3b',
        floorFinish: 'polished', wallFinish: 'painted', courtFinish: 'sport' });
      for (const control of scene.querySelectorAll('[data-gs-setting]')) {
        const key = control.dataset.gsSetting;
        const value = w.config[key];
        control.value = typeof value === 'boolean' ? (value ? 'yes' : 'no') : value;
      }
      resetEditableFurnishings();
      applySettings(w.host?.closest('.gs-scene') || scene);
      saveEditableRoom(); editorLabel('Original room design restored · purchased inventory kept');
    }
  };
  scene.addEventListener('click', w.editorClick);
}

function buildWorld() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#161d2a');
  scene.fog = new THREE.Fog('#161d2a', 25, 55);
  scene.environment = gymReflectionEnvironment();
  scene.environmentIntensity = 0.62;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'gym-three-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');

  scene.add(new THREE.HemisphereLight('#f5f4ff', '#66576a', 2.35));
  const key = new THREE.DirectionalLight('#e7f2ff', 3.8);
  key.position.set(-5, 11, 8); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -14; key.shadow.camera.right = 14;
  key.shadow.camera.top = 15; key.shadow.camera.bottom = -15;
  scene.add(key);
  const fill = new THREE.PointLight('#93c7ff', 50, 32, 2);
  fill.position.set(0, 5.2, -4); scene.add(fill);

  const room = new THREE.Group(); scene.add(room);
  const floorParts = new THREE.Group(); room.add(floorParts);
  const decor = new THREE.Group(); room.add(decor);
  const roof = new THREE.Group(); room.add(roof);
  const editorPads = new THREE.Group(); room.add(editorPads);
  const floorMaterial = new THREE.MeshStandardMaterial({ color: '#66738f', roughness: 0.16, metalness: 0.2 });
  const wallMaterial = new THREE.MeshStandardMaterial({ color: '#3f4a66', roughness: 0.66, metalness: 0.16 });
  const wallWarm = new THREE.MeshStandardMaterial({ color: '#9ca9c7', roughness: 0.52, metalness: 0.08 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: '#202a40', roughness: 0.4, metalness: 0.32 });
  const redMaterial = new THREE.MeshStandardMaterial({ color: '#b41c38', roughness: 0.22, metalness: 0.22 });
  const goldMaterial = new THREE.MeshStandardMaterial({ color: '#9aaccd', roughness: 0.22, metalness: 0.52 });
  const courtMaterial = new THREE.MeshStandardMaterial({ color: '#a91635', roughness: 0.16, metalness: 0.2 });
  const whiteLine = new THREE.MeshStandardMaterial({ color: '#fff4f0', roughness: 0.2, metalness: 0.12, emissive: '#3b171b', emissiveIntensity: 0.12 });
  const glassMaterial = new THREE.MeshStandardMaterial({ color: '#eaf5ff', emissive: '#91caff', emissiveIntensity: 4.6, roughness: 0.14 });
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
  const tileMaterials = ['#b2aeba', '#a8a6b1', '#b9b2ba', '#a3a2ad'].map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0.16 }));
  for (let ix = 0, x = -9; x <= 9; x += 2, ix++) {
    for (let iz = 0, z = -10; z <= 10; z += 2, iz++) {
      // Leave the raised court clear; the surrounding individually bevelled tiles catch the light.
      if (Math.abs(x) < 6.1 && z > -5.2 && z < 3.2) continue;
      const tile = box(floorParts, x, 0.012, z, 1.94, 0.045, 1.94, tileMaterials[(ix * 3 + iz * 5) % tileMaterials.length], { castShadow: false });
      tile.receiveShadow = true;
    }
  }
  const reflectionMap = floorReflectionTexture();
  const reflectionMat = new THREE.MeshBasicMaterial({ map: reflectionMap, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (const x of [-7, -3.5, 0, 3.5, 7]) {
    const reflection = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 8.5), reflectionMat);
    reflection.rotation.x = -Math.PI / 2;
    reflection.position.set(x, 0.039, 3.2);
    floorParts.add(reflection);
  }
  box(floorParts, 0, 0.045, -1.05, 12.2, 0.13, 8.3, darkMaterial);
  box(floorParts, 0, 0.115, -1.05, 12.02, 0.025, 8.12, goldMaterial, { castShadow: false });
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
  plane(room, 0, 3.55, -10.409, 19.15, 3.95, wallWarm);
  for (const x of [-8.1, -5.4, -2.7, 0, 2.7, 5.4, 8.1]) {
    box(room, x, 3.45, -10.385, 0.055, 3.55, 0.025, goldMaterial, { castShadow: false });
    box(room, x + 1.25, 3.45, -10.385, 0.025, 3.55, 0.02, darkMaterial, { castShadow: false });
  }
  box(room, 0, 1.05, -10.35, 19.7, 0.72, 0.12, redMaterial);
  box(room, 0, 1.43, -10.265, 19.55, 0.055, 0.035, goldMaterial, { castShadow: false });
  box(room, 0, 6.05, -10.35, 19.7, 0.5, 0.14, redMaterial);
  box(room, 0, 5.78, -10.265, 19.55, 0.055, 0.035, goldMaterial, { castShadow: false });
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
      if (z !== -4 && z !== 4) {
        const glow = new THREE.PointLight('#ffd18c', 16, 7.5, 2);
        glow.position.set(side * 8.95, 4, z + 1.3); room.add(glow);
      }
      if (lamp) lamp.userData.fixture = true;
    }
  }

  // League sign, banners and wall sconces.
  const screenFrame = new THREE.MeshStandardMaterial({ color: '#202a3a', roughness: 0.34, metalness: 0.45 });
  box(room, 0, 5.15, -10.0, 5.8, 2.55, 0.32, screenFrame);
  box(room, 0, 6.48, -9.79, 5.45, 0.06, 0.12, goldMaterial, { castShadow: false });
  for (const x of [-2.75, 2.75]) {
    box(room, x, 5.15, -9.79, 0.06, 2.5, 0.12, goldMaterial, { castShadow: false });
    const bezelGlow = new THREE.PointLight('#ff4757', 7, 5, 2);
    bezelGlow.position.set(x * 0.82, 5.15, -8.7); room.add(bezelGlow);
  }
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
  for (const z of [-8, -4, 0, 4, 8]) box(roof, 0, 7.48, z, 20, 0.22, 0.35, darkMaterial);
  for (const x of [-8, -4, 0, 4, 8]) box(roof, x, 7.48, 0, 0.35, 0.22, 22, darkMaterial);
  for (const z of [-8, 8]) box(roof, 0, 7.35, z, 19.8, 0.045, 0.045, redMaterial, { castShadow: false });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#eaf5ff', emissive: '#91caff', emissiveIntensity: 4.6, roughness: 0.12 });
  for (const x of [-7, -3.5, 0, 3.5, 7]) for (const z of [-6, 0, 6]) {
    box(roof, x, 7.27, z, 1.0, 0.08, 0.72, lampMat, { castShadow: false });
    if ((Math.abs(x) === 7 && Math.abs(z) === 6) || (x === 0 && z === 0)) {
      const light = new THREE.PointLight('#91caff', 9, 10, 2.1);
      light.position.set(x, 6.85, z); roof.add(light);
    }
  }

  // The customization court stays clear; Pokémon positions are scene logic,
  // not decorative rings painted onto the room.
  editorPads.visible = false;

  return { scene, camera, renderer, room, roof, floorParts, decor, editorPads, floorMaterial, floorTileMaterials: tileMaterials, wallMaterial, wallWarm, courtMaterial, bannerMaterial: banner, glowMaterial: glassMaterial, key, fill,
    model: null, modelPromise: null, arena: null, config: {}, onSave: null, editGroups: new Map(), selectedGroup: null,
    selectionHelper: null, pendingGroup: null, dragging: null, raycaster: new THREE.Raycaster(),
    groundPlane: new THREE.Plane(new THREE.Vector3(0, 1, 0), .02), pointerCanvas: null, pointerCleanup: null, editorScene: null, editorClick: null,
    currentTarget: new THREE.Vector3(0, 1.8, 0), mode: null, transition: null, host: null, resizeObserver: null,
    // Rest from G2’s open entrance, then rise over the room for editing.
    restPosition: ARENA_SPAWN_POINTS.doorwayCamera.pos.clone(), restTarget: ARENA_SPAWN_POINTS.doorwayCamera.lookAt.clone(),
    editPosition: new THREE.Vector3(0, 22.0, 0.03), editTarget: new THREE.Vector3(0, 0.1, 0) };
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
    w.camera.quaternion.slerpQuaternions(w.transition.fromQuaternion, w.transition.toQuaternion, eased);
    if (t >= 1) {
      w.camera.position.copy(w.transition.toPosition);
      w.camera.quaternion.copy(w.transition.toQuaternion);
      w.camera.up.copy(w.transition.toUp);
    }
    if (t >= 1) {
      const finished = w.transition;
      w.transition = null;
      finished.resolve?.();
    }
  }
  if (!w.transition) w.camera.lookAt(w.currentTarget);
  w.selectionHelper?.update();
  if (w.arena?.arenaRoot) w.arena.render();
  else w.renderer.render(w.scene, w.camera);
  requestAnimationFrame(animate);
}

function settingsFor(stage) {
  const style = getComputedStyle(stage);
  const editorRoot = stage.closest('.ground-space') || stage;
  const select = name => editorRoot.querySelector(`[data-gs-setting="${name}"]`)?.value;
  return {
    saved: w.config || {},
    floor: style.getPropertyValue('--gs-floor').trim() || '#98735c',
    wall: style.getPropertyValue('--gs-wall').trim() || '#743c3c',
    court: select('court') || 'original',
    floorColor: select('floorColor') || null,
    wallColor: select('wallColor') || null,
    courtColor: select('courtColor') || null,
    borderColor: select('borderColor') || '#3d4656',
    lineColor: select('lineColor') || '#f7f5f2',
    accentColor: select('accentColor') || '#e03545',
    ceilingColor: select('ceilingColor') || '#293142',
    floorFinish: select('floorFinish') || 'polished',
    wallFinish: select('wallFinish') || 'painted',
    courtFinish: select('courtFinish') || 'sport',
    curtains: select('curtains') || 'original',
    curtainColor: select('curtainColor') || null,
    lightTone: select('light') || 'cool',
    light: Number(style.getPropertyValue('--gs-light').trim()) || 1,
    furniture: select('furniture') || 'bench',
    banner: select('banner') !== 'no',
    plants: select('plants') !== 'no',
    mode: stage.classList.contains('gs-editor') ? 'editor' : 'standard'
  };
}

function applySettings(stage) {
  const w = world, setting = settingsFor(stage);
  const courtColors = { scarlet: '#b7223a', cyan: '#28a9c2', emerald: '#278657', violet: '#7150a2' };
  const curtainColors = { scarlet: '#bc2440', cyan: '#278da6', emerald: '#31794d', gold: '#b88d32' };
  const lightingColors = { warm: '#ffd7a3', bright: '#fff9ee', cool: '#b8d9ff' };
  const toneColor = lightingColors[setting.lightTone] || lightingColors.cool;
  const floorHex = setting.floorColor || setting.floor;
  const wallHex = setting.wallColor || setting.wall;
  const courtHex = setting.courtColor || courtColors[setting.court] || '#a91635';
  const curtainHex = setting.curtainColor || curtainColors[setting.curtains] || '#c82a3b';
  w.floorMaterial.color.set(floorHex);
  w.wallMaterial.color.set(wallHex);
  w.wallWarm.color.set(wallHex).lerp(new THREE.Color('#dce7fa'), 0.58);
  w.courtMaterial.color.set(courtHex);
  w.bannerMaterial.color.set(curtainHex);
  w.glowMaterial.color.set(toneColor);
  w.glowMaterial.emissive.set(toneColor);
  const floorColor = new THREE.Color(floorHex);
  [1, 0.95, 1.04, 0.9].forEach((shade, index) => w.floorTileMaterials[index].color.copy(floorColor).multiplyScalar(shade));
  w.key.intensity = (w.model ? 1.35 : 3.2) * setting.light;
  w.fill.intensity = (w.model ? 4 : 45) * setting.light;
  w.key.color.set(toneColor);
  w.fill.color.set(toneColor);
  if (w.arena?.lights?.length) {
    w.arena.lights[0].intensity = 14 * setting.light;
    w.arena.lights[1].intensity = 10 * setting.light;
    if (setting.lightTone !== 'cool') {
      const ledTone = setting.lightTone === 'warm' ? '#ffd7a3' : '#fff9ee';
      for (const light of w.arena.lights) light.color.set(ledTone);
    }
  }
  // Match the supplied enclosed resting view; open the roof for editing.
  w.roof.visible = !w.model && setting.mode !== 'editor';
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
  if (w.model) {
    const floorColor = new THREE.Color(floorHex);
    const wallColor = new THREE.Color(wallHex);
    const courtColor = new THREE.Color(courtHex);
    const curtainColor = new THREE.Color(curtainHex);
    const borderColor = new THREE.Color(setting.borderColor);
    const lineColor = new THREE.Color(setting.lineColor);
    const accentColor = new THREE.Color(setting.accentColor);
    const ceilingColor = new THREE.Color(setting.ceilingColor);
    const finish = {
      polished: { roughness: .2, metalness: .22 }, matte: { roughness: .82, metalness: .02 },
      stone: { roughness: .65, metalness: .05 }, rubber: { roughness: .72, metalness: .01 },
      painted: { roughness: .58, metalness: .04 }, metal: { roughness: .3, metalness: .62 },
      sport: { roughness: .38, metalness: .08 }
    };
    const lightColor = new THREE.Color(toneColor);
    const savedColorDiffers = (key, original) => {
      const value = setting.saved?.[key];
      return typeof value === 'string' && value.toLowerCase() !== original.toLowerCase();
    };
    w.model.traverse(object => {
      // Hide only the ceiling assembly. Hiding its ancestors also hid the entire
      // imported room, which made the overhead editor look blank.
      if (object.userData.feature === 'ceiling') object.visible = setting.mode !== 'editor';
      if (object.userData.feature === 'editor-pads') object.visible = setting.mode === 'editor';
      if (object.userData.feature === 'furniture' && !object.userData.placedDecoration && object.userData.editGroup) {
        object.visible = object.userData.manualVisible !== false && (setting.furniture === 'all' || setting.furniture === 'bench' || setting.furniture === 'seat');
      }
      if (object.userData.feature === 'banner' && object.userData.editGroup) object.visible = setting.banner && object.userData.manualVisible !== false;
      if (object.userData.feature === 'plant' && object.userData.editGroup) object.visible = setting.plants && object.userData.manualVisible !== false;
      if (object.isMesh) {
        const mats = Array.isArray(object.material) ? object.material : [object.material];
        for (const mat of mats) {
          if (!mat?.color) continue;
          if (mat.name === 'GymFloor') { mat.color.copy(floorColor); Object.assign(mat, finish[setting.floorFinish] || finish.polished); }
          if (mat.name === 'Floor_Grout') mat.color.copy(floorColor).multiplyScalar(.62);
          if (mat.name === 'WallFinish') mat.color.copy(wallColor);
          if (mat.name === 'WallFinish') Object.assign(mat, finish[setting.wallFinish] || finish.painted);
          if (mat.name === 'CourtSurface') { mat.color.copy(courtColor); Object.assign(mat, finish[setting.courtFinish] || finish.sport); }
          if (mat.name === 'Banner Red Cloth') mat.color.copy(curtainColor);
          // Keep the new pack's baked colors and PBR finish untouched until the
          // player actually changes a room-color control. Applying the older
          // G2 defaults here would tint its authored textures and flatten the art.
          if (mat.name === 'Mat_Floor_Glossy') {
            if (savedColorDiffers('floorColor', '#b5b9c6')) mat.color.copy(floorColor);
            if (setting.floorFinish !== 'polished') Object.assign(mat, finish[setting.floorFinish] || {});
          }
          if (mat.name === 'Mat_Wall_Satin') {
            if (savedColorDiffers('wallColor', '#aebbd2')) mat.color.copy(wallColor);
            if (setting.wallFinish !== 'painted') Object.assign(mat, finish[setting.wallFinish] || {});
          }
          if (mat.name === 'Mat_Battle_Court') {
            if (savedColorDiffers('courtColor', '#a91635')) mat.color.copy(courtColor);
            if (setting.courtFinish !== 'sport') Object.assign(mat, finish[setting.courtFinish] || {});
          }
          if (mat.name === 'Mat_Wall_Banner' && savedColorDiffers('curtainColor', '#c82a3b')) mat.color.copy(curtainColor);
          if ((mat.name === 'Mat_Trim_Red' || mat.name === 'Mat_Main_Screen') && savedColorDiffers('accentColor', '#e03545')) mat.color.copy(accentColor);
          if (mat.name === 'Mat_Trim_Gold' && savedColorDiffers('borderColor', '#3d4656')) mat.color.copy(borderColor);
          if (mat.name === 'Mat_Column_Slate' && savedColorDiffers('ceilingColor', '#293142')) mat.color.copy(ceilingColor);
          if (mat.name === 'Mat_Warm_LED' && setting.lightTone !== 'cool') {
            const ledColor = new THREE.Color(setting.lightTone === 'warm' ? '#ffd7a3' : '#fff9ee');
            mat.color.copy(ledColor); mat.emissive.copy(ledColor);
          }
          if (mat.name === 'Battlefield Border') mat.color.copy(borderColor);
          if (mat.name === 'Battlefield Markings' || mat.name === 'Battlefield Medallion White') mat.color.copy(lineColor);
          if (mat.name === 'Battlefield Medallion Dark') mat.color.copy(borderColor);
          if (mat.name === 'Battlefield Medallion Red' || mat.name === 'Gym_Red' || mat.name === 'Banner_Red_Stripe' || mat.name === 'Screen_Red_Glow') mat.color.copy(accentColor);
          if (mat.name === 'Wall_Dark_Trim' || mat.name === 'Cutaway_Concrete') mat.color.copy(ceilingColor);
          if (mat.name === 'Cool White Luminous Glass') {
            mat.userData.gymOriginalColor ||= mat.color.clone();
            mat.userData.gymOriginalEmissive ||= mat.emissive.clone();
            mat.color.copy(setting.lightTone === 'cool' ? mat.userData.gymOriginalColor : lightColor);
            mat.emissive.copy(setting.lightTone === 'cool' ? mat.userData.gymOriginalEmissive : lightColor);
          }
        }
      }
    });
  }
  if (w.mode !== setting.mode) {
    const edit = setting.mode === 'editor';
    const fromPosition = w.camera.position.clone(), fromTarget = w.currentTarget.clone();
    const toPosition = (setting.mode === 'editor' ? w.editPosition : w.restPosition).clone();
    const toTarget = (setting.mode === 'editor' ? w.editTarget : w.restTarget).clone();
    const toUp = edit ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    const endpoint = new THREE.PerspectiveCamera();
    endpoint.up.copy(toUp); endpoint.position.copy(toPosition); endpoint.lookAt(toTarget);
    if (w.transition?.resolve) w.transition.resolve();
    const transition = { start: performance.now(), fromPosition, fromTarget,
      fromQuaternion: w.camera.quaternion.clone(), toQuaternion: endpoint.quaternion.clone(), toUp,
      toPosition, toTarget };
    transition.finished = new Promise(resolve => { transition.resolve = resolve; });
    w.transition = transition;
    w.mode = setting.mode;
  }
}

export function mountGymScene(stage, config = {}, onSave = null, onPurchase = null) {
  if (!stage) return;
  try {
    world = world || null;
    if (!world) {
      world = buildWorld();
      world.camera.position.copy(world.restPosition);
      world.camera.lookAt(world.restTarget);
      world.currentTarget.copy(world.restTarget);
      world.mode = 'standard';
      // Load the authored, textured web-game room and keep its GLB cache key in
      // sync with the deployed G2 room revision.
      world.arena = new GymArenaManager(world.renderer, world.scene, world.camera,
        './models/Pokemon_Gym_Arena_WebGame.glb?v=g2-textured-arena-20261211-v1');
      world.modelPromise = world.arena.load().then(model => {
        if (!world) return;
        world.model = model;
        world.restPosition.copy(ARENA_SPAWN_POINTS.doorwayCamera.pos);
        world.restTarget.copy(ARENA_SPAWN_POINTS.doorwayCamera.lookAt);
        world.currentTarget.copy(world.restTarget);
        world.editPosition.set(0, 22.0, 0.03);
        world.editTarget.set(0, 0.1, 0);
        if (world.mode === 'standard' && !world.transition) {
          world.camera.position.copy(world.restPosition);
          world.camera.up.set(0, 1, 0);
          world.camera.lookAt(world.restTarget);
        }
        initializeEditableRoom(model, world.config);
        world.room.visible = false;
        world.roof.visible = false;
        world.floorParts.visible = false;
        world.decor.visible = false;
        world.editorPads.visible = false;
        world.scene.add(model);
        if (world.host?.isConnected) {
          const scene = world.host.closest('.gs-scene');
          scene?.classList.add('gs-scene-blender-ready');
          if (scene) delete scene.dataset.gymModelError;
          applySettings(scene || world.host);
        }
      }).catch(error => {
        console.warn('Blender gym model unavailable; using the built-in Three.js fallback.', error);
        const scene = world?.host?.closest('.gs-scene');
        if (scene) {
          scene.classList.add('gs-scene-model-fallback');
          scene.dataset.gymModelError = error?.message || 'Model failed to load';
          const notice = document.createElement('div');
          notice.className = 'gs-model-load-notice';
          notice.textContent = 'Textured Gym Arena model failed to load · showing fallback';
          notice.style.cssText = 'position:absolute;right:12px;bottom:12px;z-index:5;padding:7px 10px;border:1px solid #ffc96a88;border-radius:10px;background:#111a2ad9;color:#fff4d8;font:600 12px system-ui;pointer-events:none';
          scene.appendChild(notice);
        }
      });
      requestAnimationFrame(animate);
    }
    world.config = config && typeof config === 'object' ? config : world.config || {};
    world.config.decorations ||= {};
    world.config.placedDecorations ||= [];
    world.config.inventory ||= {};
    world.onSave = typeof onSave === 'function' ? onSave : world.onSave;
    world.onPurchase = typeof onPurchase === 'function' ? onPurchase : world.onPurchase;
    if (world.model) initializeEditableRoom(world.model, world.config);
    if (world.host !== stage) {
      world.resizeObserver?.disconnect();
      stage.appendChild(world.renderer.domElement);
      world.host = stage;
      world.resizeObserver = new ResizeObserver(() => {
        if (!world?.host) return;
        const { width, height } = world.host.getBoundingClientRect();
        if (width < 2 || height < 2) return;
        if (world.arena) world.arena.onResize(width, height);
        else {
          world.renderer.setSize(width, height, false);
          world.camera.aspect = width / height;
          world.camera.updateProjectionMatrix();
        }
      });
      world.resizeObserver.observe(stage);
    }
    stage.closest('.gs-scene')?.classList.add('gs-scene-three-ready');
    const scene = stage.closest('.gs-scene') || stage;
    const editorRoot = scene.closest('.ground-space') || scene;
    bindPointerEditor(); bindEditorButtons(editorRoot);
    applySettings(scene);
    return world.transition?.finished || Promise.resolve();
  } catch (error) {
    console.error('GymSimu 3D gym could not start:', error);
    stage.closest('.gs-scene')?.classList.remove('gs-scene-three-ready');
  }
}
