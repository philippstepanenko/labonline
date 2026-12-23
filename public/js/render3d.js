import * as THREE from '../vendor/three.module.min.js';
import { BOARD_BACKGROUND, TILE_COLORS } from './palette.js';
import {
  collectTiles,
  groupPlayers,
  staleTileKeys,
  tileKey,
  tileToWorld,
} from './render3d-model.js';
import { hueForPlayer } from './state.js';
import { measureBoardArea } from './layout.js';
import { cellAtWorldPoint } from './controls.js';
import {
  focusPoint,
  isOverview,
  viewTiles,
} from './camera.js';

const WALL_HEIGHT = 0.5;
const FLOOR_THICKNESS = 0.08;
const PLAYER_RADIUS = 0.22;
const PLAYER_LENGTH = 0.32;
const CAMERA_DISTANCE = 60;
const MIN_VIEWPORT_SIZE = 120;

function hslColor(hue) {
  return new THREE.Color().setHSL(hue / 360, 0.7, 0.52);
}

export class ThreeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
    });
    this.renderer.setClearColor(BOARD_BACKGROUND, 1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BOARD_BACKGROUND);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);

    const hemisphere = new THREE.HemisphereLight(0xffffff, 0x223044, 1.4);
    const directional = new THREE.DirectionalLight(0xffffff, 2.2);
    directional.position.set(6, 12, 8);
    this.scene.add(hemisphere, directional);

    this.tileGroup = new THREE.Group();
    this.playerGroup = new THREE.Group();
    this.scene.add(this.tileGroup, this.playerGroup);

    this.floorGeometry = new THREE.BoxGeometry(1, FLOOR_THICKNESS, 1);
    this.wallGeometry = new THREE.BoxGeometry(1, WALL_HEIGHT, 1);
    this.exitRingGeometry = new THREE.TorusGeometry(0.2, 0.035, 8, 28);
    this.crossGeometry = new THREE.BoxGeometry(0.6, 0.04, 0.1);
    this.playerGeometry = new THREE.CapsuleGeometry(
      PLAYER_RADIUS,
      PLAYER_LENGTH,
      4,
      12,
    );
    this.ringGeometry = new THREE.TorusGeometry(0.32, 0.04, 8, 24);
    this.watchedRingGeometry = new THREE.TorusGeometry(0.4, 0.045, 8, 28);
    this.defeatedGeometry = new THREE.SphereGeometry(0.07, 10, 10);

    this.tileMaterials = {
      floor: {
        remembered: new THREE.MeshLambertMaterial({
          color: TILE_COLORS.floor.remembered,
        }),
        visible: new THREE.MeshLambertMaterial({
          color: TILE_COLORS.floor.visible,
        }),
      },
      wall: {
        remembered: new THREE.MeshLambertMaterial({
          color: TILE_COLORS.wall.remembered,
        }),
        visible: new THREE.MeshLambertMaterial({
          color: TILE_COLORS.wall.visible,
        }),
      },
    };

    this.exitRingMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.ringMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.watchedRingMaterial = new THREE.MeshBasicMaterial({ color: 0x33ccff });
    this.defeatedMaterial = new THREE.MeshBasicMaterial({ color: 0xff6b6b });
    this.playerMaterials = new Map();

    this.tileMeshes = new Map();
    this.lastState = null;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  }

  resize() {
    if (this.lastState) this.draw(this.lastState);
  }

  cellAt(clientX, clientY) {
    if (!this.lastState) return null;

    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    this.pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, hit)) return null;

    return cellAtWorldPoint({
      x: hit.x,
      z: hit.z,
      width: this.lastState.width,
      height: this.lastState.height,
    });
  }

  reset() {
    for (const entry of this.tileMeshes.values()) {
      this.tileGroup.remove(entry.mesh);
    }
    this.tileMeshes.clear();
    this.playerGroup.clear();
    this.lastState = null;
  }

  dispose() {
    this.reset();
    this.floorGeometry.dispose();
    this.wallGeometry.dispose();
    this.exitRingGeometry.dispose();
    this.crossGeometry.dispose();
    this.playerGeometry.dispose();
    this.ringGeometry.dispose();
    this.watchedRingGeometry.dispose();
    this.defeatedGeometry.dispose();
    this.exitRingMaterial.dispose();
    this.ringMaterial.dispose();
    this.watchedRingMaterial.dispose();
    this.defeatedMaterial.dispose();

    for (const materials of Object.values(this.tileMaterials)) {
      materials.remembered.dispose();
      materials.visible.dispose();
    }
    for (const material of this.playerMaterials.values()) {
      material.dispose();
    }
    this.playerMaterials.clear();

    this.renderer.dispose();
  }

  draw(current) {
    if (!current.width || !current.height) return;
    this.lastState = current;

    this.updateViewport(current);
    this.updateTiles(current);
    this.updatePlayers(current);
    this.updateCamera(current);
    this.renderer.render(this.scene, this.camera);
  }

  playerMaterial(hue) {
    let material = this.playerMaterials.get(hue);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color: hslColor(hue) });
      this.playerMaterials.set(hue, material);
    }
    return material;
  }

  updateViewport(current) {
    const { width, height } = current;
    const area = measureBoardArea(this.canvas);
    const cssWidth = Math.max(MIN_VIEWPORT_SIZE, area.width);
    const cssHeight = Math.max(MIN_VIEWPORT_SIZE, area.height);
    const aspect = cssWidth / cssHeight;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(cssWidth, cssHeight, true);

    const span = isOverview(current)
      ? Math.max(width, height) * 1.45 + 2
      : viewTiles(current) + 1;
    let viewHeight = span;
    let viewWidth = span;
    if (viewWidth / viewHeight < aspect) {
      viewWidth = viewHeight * aspect;
    } else {
      viewHeight = viewWidth / aspect;
    }

    this.camera.left = -viewWidth / 2;
    this.camera.right = viewWidth / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
  }

  updateCamera(current) {
    const target = new THREE.Vector3(0, 0, 0);
    const focus = focusPoint(current);
    if (focus) {
      const world = tileToWorld(focus.x, focus.y, current.width, current.height);
      target.set(world.x, 0, world.z);
    }
    const offset = new THREE.Vector3(1, 1.4, 1)
      .normalize()
      .multiplyScalar(CAMERA_DISTANCE);
    this.camera.position.copy(target).add(offset);
    this.camera.lookAt(target);
  }

  updateTiles(current) {
    const tileData = collectTiles(current);
    const { width, height } = current;

    const escapeHues = new Map();
    for (const record of current.escapes ?? []) {
      const hue = Number.isFinite(record.hue) ? record.hue : hueForPlayer(record);
      escapeHues.set(tileKey(record.x, record.y), hue);
    }

    for (const staleKey of staleTileKeys(this.tileMeshes.keys(), tileData)) {
      const entry = this.tileMeshes.get(staleKey);
      if (!entry) continue;
      this.tileGroup.remove(entry.mesh);
      this.tileMeshes.delete(staleKey);
    }

    for (const tile of tileData) {
      const key = tileKey(tile.x, tile.y);
      let entry = this.tileMeshes.get(key);

      if (entry && entry.type !== tile.type) {
        this.tileGroup.remove(entry.mesh);
        this.tileMeshes.delete(key);
        entry = undefined;
      }

      if (!entry) {
        const mesh = this.createTileMesh(
          tile.type,
          escapeHues.get(key),
          tile.visible,
        );
        const world = tileToWorld(tile.x, tile.y, width, height);
        mesh.position.set(world.x, mesh.userData.baseY, world.z);
        this.tileGroup.add(mesh);
        entry = { mesh, type: tile.type };
        this.tileMeshes.set(key, entry);
      }

      if (tile.type === 'exit' || tile.type === 'exitUsed') {
        const base = entry.mesh.children[0];
        if (base) {
          base.material = tile.visible
            ? this.tileMaterials.floor.visible
            : this.tileMaterials.floor.remembered;
        }
        continue;
      }

      const materials = this.tileMaterials[tile.type];
      entry.mesh.material = tile.visible
        ? materials.visible
        : materials.remembered;
    }
  }

  createTileMesh(type, hue, visible) {
    if (type === 'wall') {
      const mesh = new THREE.Mesh(
        this.wallGeometry,
        this.tileMaterials.wall.remembered,
      );
      mesh.userData.baseY = WALL_HEIGHT / 2;
      return mesh;
    }

    if (type === 'exit' || type === 'exitUsed') {
      const group = new THREE.Group();
      group.userData.baseY = 0;

      const base = new THREE.Mesh(
        this.floorGeometry,
        visible
          ? this.tileMaterials.floor.visible
          : this.tileMaterials.floor.remembered,
      );
      base.position.y = -FLOOR_THICKNESS / 2;
      group.add(base);

      if (type === 'exit') {
        const ring = new THREE.Mesh(
          this.exitRingGeometry,
          this.exitRingMaterial,
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;
        group.add(ring);
      } else {
        const hueValue = Number.isFinite(hue) ? hue : 0;
        const material = this.playerMaterial(hueValue);
        for (const angle of [Math.PI / 4, -Math.PI / 4]) {
          const bar = new THREE.Mesh(this.crossGeometry, material);
          bar.rotation.y = angle;
          bar.position.y = 0.06;
          group.add(bar);
        }
      }

      return group;
    }

    const mesh = new THREE.Mesh(
      this.floorGeometry,
      this.tileMaterials.floor.remembered,
    );
    mesh.userData.baseY = -FLOOR_THICKNESS / 2;
    return mesh;
  }

  updatePlayers(current) {
    this.playerGroup.clear();
    const { width, height } = current;
    const entries = groupPlayers(current.players, current.youId);

    for (const entry of entries) {
      const { player, offsetX, isYou } = entry;
      const world = tileToWorld(player.pos.x, player.pos.y, width, height);
      const hue = hueForPlayer(player);
      const group = new THREE.Group();
      group.position.set(world.x + offsetX, 0, world.z);

      const body = new THREE.Mesh(
        this.playerGeometry,
        this.playerMaterial(hue),
      );
      body.position.y = (PLAYER_LENGTH + PLAYER_RADIUS * 2) / 2;
      group.add(body);

      if (isYou && player.isTurn) {
        const ring = new THREE.Mesh(this.ringGeometry, this.ringMaterial);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        group.add(ring);
      }

      if (current.watchedId && player.id === current.watchedId) {
        const ring = new THREE.Mesh(
          this.watchedRingGeometry,
          this.watchedRingMaterial,
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.06;
        group.add(ring);
      }

      if (player.defeated && player.energy < 1) {
        const badge = new THREE.Mesh(
          this.defeatedGeometry,
          this.defeatedMaterial,
        );
        badge.position.y = PLAYER_LENGTH + PLAYER_RADIUS * 2 + 0.18;
        group.add(badge);
      }

      this.playerGroup.add(group);
    }
  }
}
