import * as THREE from './three.module.js';
import { ARENA_FLOORS, DEFAULT_ARENA_FLOOR } from './arenaFloors.js?v=g4-arena-floors-20261213-v2';

export const ARENA_THEMES = {
  crimson: { trim: 0xdc1c1e, gold: 0xf5c440, led: 0xffd07a },
  cobalt: { trim: 0x1e5ce0, gold: 0xd8e2ef, led: 0xa6e1ff },
  emerald: { trim: 0x1cae52, gold: 0xf2cc4c, led: 0xd0ffba },
  royal: { trim: 0x7529d1, gold: 0xf5c440, led: 0xebbaff },
};

export const ARENA_SPAWN_POINTS = {
  // Place the resting camera just inside the open front, facing into the room,
  // so the entrance is behind the viewer while the full gym stays in frame.
  doorwayCamera: { pos: new THREE.Vector3(0, 3.4, 6.2), lookAt: new THREE.Vector3(0, 1.65, -0.5), fov: 84 },
  editorCamera: { pos: new THREE.Vector3(0, 22.0, 0.03), lookAt: new THREE.Vector3(0, 0.1, 0) },
  playerSide: new THREE.Vector3(-2.6, 0.016, -0.4),
  opponentSide: new THREE.Vector3(2.6, 0.016, -0.4),
};

const componentInfo = {
  5120: [1, 'getInt8', Int8Array], 5121: [1, 'getUint8', Uint8Array],
  5122: [2, 'getInt16', Int16Array], 5123: [2, 'getUint16', Uint16Array],
  5125: [4, 'getUint32', Uint32Array], 5126: [4, 'getFloat32', Float32Array],
};
const componentCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const filterMode = { 9728: THREE.NearestFilter, 9729: THREE.LinearFilter,
  9984: THREE.NearestMipmapNearestFilter, 9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter, 9987: THREE.LinearMipmapLinearFilter };
const wrapMode = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

export async function loadTexturedArenaGLB(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Gym model request failed (${response.status})`);
  const file = await response.arrayBuffer();
  const view = new DataView(file);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw new Error('Unsupported gym GLB file');

  let offset = 12, document, binaryBytes;
  while (offset + 8 <= file.byteLength) {
    const length = view.getUint32(offset, true), type = view.getUint32(offset + 4, true), start = offset + 8;
    if (type === 0x4e4f534a) document = JSON.parse(new TextDecoder().decode(new Uint8Array(file, start, length)));
    if (type === 0x004e4942) binaryBytes = new Uint8Array(file, start, length);
    offset = start + length;
  }
  if (!document || !binaryBytes) throw new Error('Gym GLB is missing scene data');

  const accessorValues = index => {
    const accessor = document.accessors[index], bufferView = document.bufferViews[accessor.bufferView];
    const [bytes, getter, ArrayType] = componentInfo[accessor.componentType] || [];
    const components = componentCount[accessor.type];
    if (!bytes || !components || bufferView.buffer !== 0) throw new Error('Gym model uses an unsupported vertex format');
    const elementBytes = bytes * components, stride = bufferView.byteStride || elementBytes;
    const start = (bufferView.byteOffset || 0) + (accessor.byteOffset || 0), data = new DataView(binaryBytes.buffer, binaryBytes.byteOffset, binaryBytes.byteLength);
    const values = new ArrayType(accessor.count * components);
    for (let row = 0; row < accessor.count; row++) for (let col = 0; col < components; col++) {
      let value = data[getter](start + row * stride + col * bytes, true);
      if (accessor.normalized) {
        if (accessor.componentType === 5120) value = Math.max(value / 127, -1);
        else if (accessor.componentType === 5121) value /= 255;
        else if (accessor.componentType === 5122) value = Math.max(value / 32767, -1);
        else if (accessor.componentType === 5123) value /= 65535;
      }
      values[row * components + col] = value;
    }
    return { values, components };
  };

  const loadedImages = await Promise.all((document.images || []).map(async image => {
    let blob;
    if (image.bufferView !== undefined) {
      const bufferView = document.bufferViews[image.bufferView];
      if (bufferView.buffer !== 0) throw new Error('Gym texture uses an unsupported buffer');
      const begin = bufferView.byteOffset || 0;
      blob = new Blob([binaryBytes.slice(begin, begin + bufferView.byteLength)], { type: image.mimeType || 'image/png' });
    } else if (image.uri?.startsWith('data:')) {
      const result = await fetch(image.uri); blob = await result.blob();
    } else if (image.uri) {
      const result = await fetch(new URL(image.uri, response.url));
      if (!result.ok) throw new Error(`Gym texture request failed (${result.status})`);
      blob = await result.blob();
    } else throw new Error('Gym model contains an unsupported image reference');
    return createImageBitmap(blob);
  }));

  const textures = (document.textures || []).map(def => {
    const bitmap = loadedImages[def.source];
    if (!bitmap) return null;
    const texture = new THREE.Texture(bitmap);
    texture.name = def.name || document.images[def.source]?.name || '';
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    const sampler = document.samplers?.[def.sampler] || {};
    texture.magFilter = filterMode[sampler.magFilter] || THREE.LinearFilter;
    texture.minFilter = filterMode[sampler.minFilter] || THREE.LinearMipmapLinearFilter;
    texture.wrapS = wrapMode[sampler.wrapS] || THREE.RepeatWrapping;
    texture.wrapT = wrapMode[sampler.wrapT] || THREE.RepeatWrapping;
    texture.generateMipmaps = sampler.minFilter !== 9728 && sampler.minFilter !== 9729;
    texture.needsUpdate = true;
    return texture;
  });
  const textureAt = index => index === undefined ? null : textures[index] || null;

  const materials = (document.materials || []).map(def => {
    const pbr = def.pbrMetallicRoughness || {}, factor = pbr.baseColorFactor || [1, 1, 1, 1];
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(factor[0], factor[1], factor[2], THREE.LinearSRGBColorSpace),
      roughness: pbr.roughnessFactor ?? 1,
      metalness: pbr.metallicFactor ?? 1,
      map: textureAt(pbr.baseColorTexture?.index),
      metalnessMap: textureAt(pbr.metallicRoughnessTexture?.index),
      roughnessMap: textureAt(pbr.metallicRoughnessTexture?.index),
      emissiveMap: textureAt(def.emissiveTexture?.index),
      side: def.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      transparent: def.alphaMode === 'BLEND',
      opacity: factor[3],
      alphaTest: def.alphaMode === 'MASK' ? (def.alphaCutoff ?? 0.5) : 0,
    });
    material.name = def.name || 'Gym model material';
    const emission = def.emissiveFactor || [0, 0, 0];
    if (emission.some(value => value > 0) || material.emissiveMap) {
      material.emissive.setRGB(emission[0] || 1, emission[1] || 1, emission[2] || 1, THREE.LinearSRGBColorSpace);
    }
    const strength = def.extensions?.KHR_materials_emissive_strength?.emissiveStrength;
    if (strength !== undefined) material.emissiveIntensity = strength;
    return material;
  });

  const makeMesh = meshDef => {
    const group = new THREE.Group(); group.name = meshDef.name || 'Gym assembly';
    for (const primitive of meshDef.primitives || []) {
      const geometry = new THREE.BufferGeometry();
      for (const [semantic, accessorIndex] of Object.entries(primitive.attributes || {})) {
        const attribute = accessorValues(accessorIndex);
        const name = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color', TANGENT: 'tangent' }[semantic];
        if (name) geometry.setAttribute(name, new THREE.BufferAttribute(attribute.values, attribute.components));
      }
      if (primitive.indices !== undefined) geometry.setIndex(new THREE.BufferAttribute(accessorValues(primitive.indices).values, 1));
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      // Cut away the front edge of the shell for an unobstructed view into the
      // complete room. Removing the full front strip also avoids leftover
      // facade panels and wall caps framing the gym like a doorway tunnel.
      if (meshDef.name === 'Arena_Shell_Walls' && geometry.getIndex()) {
        const position = geometry.getAttribute('position');
        const source = geometry.getIndex().array;
        const visibleFaces = [];
        for (let i = 0; i + 2 < source.length; i += 3) {
          const a = source[i], b = source[i + 1], c = source[i + 2];
          const centerZ = (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3;
          if (centerZ > 5.9) continue;
          visibleFaces.push(a, b, c);
        }
        geometry.setIndex(visibleFaces);
      }
      if (primitive.mode !== undefined && primitive.mode !== 4) throw new Error(`Gym model uses unsupported primitive mode ${primitive.mode}`);
      const material = materials[primitive.material] || new THREE.MeshStandardMaterial({ color: '#b7b2ba', roughness: .38 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = meshDef.name || 'Gym surface'; mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  };

  const nodes = (document.nodes || []).map((node, index) => {
    const object = new THREE.Group(); object.name = node.name || `Gym node ${index}`;
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    if (node.matrix) { object.matrix.fromArray(node.matrix); object.matrix.decompose(object.position, object.quaternion, object.scale); }
    if (node.mesh !== undefined) object.add(makeMesh(document.meshes[node.mesh]));
    Object.assign(object.userData, node.extras || {});
    const name = object.name;
    if (name.startsWith('Potted_Plant_')) Object.assign(object.userData, { feature: 'plant', variant: 'plant', editGroup: name, editableRoot: true });
    if (name === 'Benches_Props') Object.assign(object.userData, { feature: 'furniture', variant: 'bench', editGroup: 'benches', editableRoot: true });
    if (name === 'Wall_Banners') Object.assign(object.userData, { feature: 'banner', variant: 'banner', editGroup: 'banner-set', editableRoot: true });
    if (name === 'Arena_Shell_Walls') object.userData.feature = 'ceiling';
    return object;
  });
  (document.nodes || []).forEach((node, index) => (node.children || []).forEach(child => nodes[index].add(nodes[child])));
  const root = new THREE.Group(); root.name = 'Pokemon_Gym_Arena_WebGame';
  const sceneDef = (document.scenes || [])[document.scene || 0];
  for (const index of sceneDef?.nodes || nodes.map((_, i) => i).filter(i => !(document.nodes || []).some(n => (n.children || []).includes(i)))) root.add(nodes[index]);
  const namedNodes = {};
  root.traverse(object => { if (object.name) namedNodes[object.name] = object; });
  return { root, nodes: namedNodes, materials, textures };
}

export class GymArenaManager {
  constructor(renderer, scene, camera, glbUrl = './models/Pokemon_Gym_Arena_WebGame.glb') {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.glbUrl = glbUrl;
    this.arenaRoot = null; this.nodes = {}; this.materials = {}; this.textures = []; this.activeField = DEFAULT_ARENA_FLOOR;
  }

  async load() {
    const loaded = await loadTexturedArenaGLB(this.glbUrl);
    this.arenaRoot = loaded.root; this.nodes = loaded.nodes; this.materials = Object.fromEntries(loaded.materials.map(material => [material.name, material]));
    this.textures = loaded.textures.filter(Boolean);
    this.fieldTextures = Object.fromEntries(await Promise.all(Object.values(ARENA_FLOORS).map(async floor => {
      let texture = floor.textureName && this.textures.find(item => item.name === floor.textureName);
      if (!texture && floor.floorTextureUrl) {
        texture = await new THREE.TextureLoader().loadAsync(floor.floorTextureUrl);
        texture.name = `External_${floor.id}_Court_Texture`;
        texture.flipY = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
      }
      return [floor.id, texture || null];
    })));
    for (const name of ['Mat_Trim_Red', 'Mat_Trim_Gold', 'Mat_Warm_LED']) {
      const material = this.materials[name];
      if (material?.color) material.userData.gymBaseColor = material.color.clone();
      if (material?.emissive) material.userData.gymBaseEmissive = material.emissive.clone();
    }
    if (this.nodes.Battle_Court) this.nodes.Battle_Court.position.y = Math.max(this.nodes.Battle_Court.position.y, 0.012);
    this.spawnAnchors = {};
    for (const [side, point] of [['playerSide', ARENA_SPAWN_POINTS.playerSide], ['opponentSide', ARENA_SPAWN_POINTS.opponentSide]]) {
      const anchor = new THREE.Object3D(); anchor.name = `Battle_${side}`; anchor.position.copy(point); anchor.visible = false;
      this.arenaRoot.add(anchor); this.spawnAnchors[side] = anchor;
    }
    this.arenaRoot.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = true; object.receiveShadow = true;
      const mats = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of mats) if (material?.name === 'Mat_Warm_LED' || material?.name === 'Mat_Main_Screen') {
        material.emissiveIntensity = material.name === 'Mat_Warm_LED' ? 1.8 : 1.25;
      }
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const ambient = this.scene.children.find(object => object.isHemisphereLight);
    if (ambient) { ambient.color.setHex(0xfff4de); ambient.groundColor.setHex(0x3a3c48); ambient.intensity = 0.15; }
    const formerKey = this.scene.children.find(object => object.isDirectionalLight);
    if (formerKey) formerKey.intensity = 0.65;
    const formerFill = this.scene.children.find(object => object.isPointLight);
    if (formerFill) formerFill.intensity = 0;
    const arenaAmbient = new THREE.HemisphereLight(0xfff4de, 0x3a3c48, 0.9);
    const warmFill = new THREE.PointLight(0xffcf7a, 14, 24, 1.5);
    warmFill.position.set(0, 3.8, -1.5); warmFill.castShadow = true;
    const frontFill = new THREE.PointLight(0xffe1a8, 10, 22, 1.5);
    frontFill.position.set(0, 3.6, 3.8);
    this.scene.add(arenaAmbient, warmFill, frontFill);
    this.lights = [arenaAmbient, warmFill, frontFill];
    this.scene.add(this.arenaRoot);
    this.applyDoorwayView();
    return this.arenaRoot;
  }

  applyDoorwayView() {
    // Keep the front entrance/threshold panel out of the camera sightline so
    // the gym reads as an open-front interior in both game views.
    this.setDoorwayVisible(false);
    this.camera.position.copy(ARENA_SPAWN_POINTS.doorwayCamera.pos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(ARENA_SPAWN_POINTS.doorwayCamera.lookAt);
  }

  applyEditorView() {
    this.camera.position.copy(ARENA_SPAWN_POINTS.editorCamera.pos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(ARENA_SPAWN_POINTS.editorCamera.lookAt);
  }

  positionBattler(entity, side) {
    const point = ARENA_SPAWN_POINTS[side === 'opponent' ? 'opponentSide' : 'playerSide'];
    if (entity?.position?.copy) entity.position.copy(point);
    return point.clone();
  }

  setTheme(themeKey) {
    const theme = themeKey === 'default' ? null : ARENA_THEMES[themeKey];
    if (themeKey !== 'default' && !theme) return;
    const restore = material => { if (material?.userData.gymBaseColor) material.color.copy(material.userData.gymBaseColor); };
    restore(this.materials.Mat_Trim_Red); restore(this.materials.Mat_Trim_Gold);
    const led = this.materials.Mat_Warm_LED;
    if (theme) {
      this.materials.Mat_Trim_Red?.color.setHex(theme.trim);
      this.materials.Mat_Trim_Gold?.color.setHex(theme.gold);
      if (led) { led.color.setHex(theme.led); led.emissive.setHex(theme.led); }
    } else if (led) {
      restore(led);
      if (led.userData.gymBaseEmissive) led.emissive.copy(led.userData.gymBaseEmissive);
    }
  }

  setBattlefield(fieldKey) {
    const key = ARENA_FLOORS[fieldKey] && this.fieldTextures?.[fieldKey] ? fieldKey : DEFAULT_ARENA_FLOOR;
    const material = this.materials.Mat_Battle_Court, texture = this.fieldTextures?.[key];
    if (!material || !texture) return false;
    if (material.map !== texture) { material.map = texture; material.needsUpdate = true; }
    this.activeField = key;
    return true;
  }

  setDoorwayVisible(visible) { if (this.nodes.Entrance_Doorway) this.nodes.Entrance_Doorway.visible = !!visible; }
  setPlantsVisible(visible) { if (this.nodes.Potted_Plants) this.nodes.Potted_Plants.visible = !!visible; }
  setBannersVisible(visible) { if (this.nodes.Wall_Banners) this.nodes.Wall_Banners.visible = !!visible; }
  setBenchesVisible(visible) { if (this.nodes.Benches_Props) this.nodes.Benches_Props.visible = !!visible; }
  setCourtScale(scale) { this.nodes.Battle_Court?.scale.set(scale, 1, scale); }
  setFloorGloss(gloss) {
    const material = this.materials.Mat_Floor_Glossy;
    if (material) { material.roughness = THREE.MathUtils.lerp(0.45, 0.08, THREE.MathUtils.clamp(gloss, 0, 1)); material.metalness = THREE.MathUtils.lerp(0.08, 0.24, THREE.MathUtils.clamp(gloss, 0, 1)); }
  }
  onResize(width, height) {
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
  render() { this.renderer.render(this.scene, this.camera); }
  dispose() {
    if (this.arenaRoot) this.scene.remove(this.arenaRoot);
    for (const light of this.lights || []) this.scene.remove(light);
    this.arenaRoot?.traverse(object => {
      if (object.isMesh) object.geometry?.dispose();
    });
    for (const material of Object.values(this.materials)) material.dispose();
    for (const texture of this.textures) texture?.dispose();
    this.arenaRoot = null;
  }
}
