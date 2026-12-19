import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

function disposeObject(object) {
  object.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) material.dispose();
    }
  });
}

const LEVEL_COLOR = {
  low: '#6fd3a4',
  medium: '#f0c36b',
  high: '#ff9d73',
  critical: '#ff6b6b',
};

export default function FacilityScene({ zones = [], selectedZone = null, onSelectZone = null }) {
  const mountRef = useRef(null);
  const stateRef = useRef({ zones, selectedZone });
  const selectRef = useRef(onSelectZone);
  const [failed, setFailed] = useState(false);

  stateRef.current = { zones, selectedZone };
  selectRef.current = onSelectZone;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || typeof window === 'undefined') return undefined;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return undefined;
    }

    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 320);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#0a0b0d', 16, 36);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 120);
    const cam = {
      radius: 12.6,
      theta: 0.72,
      phi: 1.06,
      targetTheta: 0.72,
      targetPhi: 1.06,
      targetRadius: 12.6,
      dragging: false,
      dragX: 0,
      dragY: 0,
    };

    scene.add(new THREE.HemisphereLight('#ffd9c2', '#161c28', 0.85));
    const keyLight = new THREE.DirectionalLight('#fff0e0', 2.2);
    keyLight.position.set(9, 14, 9);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#ff7a45', 2.4);
    rimLight.position.set(-9, 4, -7);
    scene.add(rimLight);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(16, 96),
      new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.92, metalness: 0.18 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(26, 26, '#5a4034', '#262a33');
    grid.position.y = 0.01;
    grid.material.transparent = true;
    grid.material.opacity = 0.62;
    scene.add(grid);

    const zoneLayouts = [
      { x: -3.6, z: -1.2, w: 4.2, d: 3.2, h: 1.7 },
      { x: 1.4, z: -2.4, w: 3.8, d: 3.0, h: 2.2 },
      { x: 3.2, z: 1.9, w: 4.0, d: 3.2, h: 1.4 },
      { x: -2.2, z: 2.6, w: 3.4, d: 2.8, h: 1.1 },
    ];

    const groups = [];
    const clickable = [];
    const zoneMeta = [];

    const createZoneBuilding = (zone, index) => {
      const layout = zoneLayouts[index % zoneLayouts.length];
      const group = new THREE.Group();
      group.position.set(layout.x, 0, layout.z);

      const level = zone.risk_level || 'low';
      const score = Math.max(0, Math.min(100, Number(zone.risk_score) || 0));
      const active = Boolean(zone.compound_active);
      const tint = LEVEL_COLOR[level] || LEVEL_COLOR.low;

      const baseMaterial = new THREE.MeshPhysicalMaterial({
        color: active ? '#3b2b23' : '#24272e',
        roughness: 0.52,
        metalness: 0.42,
        clearcoat: 0.55,
        clearcoatRoughness: 0.35,
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(layout.w, layout.h, layout.d), baseMaterial);
      body.position.y = layout.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData.zoneId = zone.zone_id;
      group.add(body);
      clickable.push(body);

      const roofMaterial = new THREE.MeshStandardMaterial({
        color: active ? '#ff7a45' : '#343946',
        roughness: 0.38,
        metalness: 0.52,
      });
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(layout.w * 0.88, 0.16, layout.d * 0.88),
        roofMaterial
      );
      roof.position.y = layout.h + 0.08;
      roof.castShadow = true;
      roof.userData.zoneId = zone.zone_id;
      group.add(roof);
      clickable.push(roof);

      const accent = new THREE.Mesh(
        new THREE.BoxGeometry(layout.w * 0.16, layout.h * 0.86, layout.d + 0.05),
        new THREE.MeshStandardMaterial({
          color: tint,
          emissive: tint,
          emissiveIntensity: active ? 0.65 : 0.12,
          roughness: 0.34,
          metalness: 0.4,
        })
      );
      accent.position.set(-layout.w * 0.28, layout.h / 2, 0);
      group.add(accent);

      const beaconMaterial = new THREE.MeshStandardMaterial({
        color: tint,
        emissive: tint,
        emissiveIntensity: active ? 1.2 : 0.25,
        roughness: 0.25,
        metalness: 0.4,
      });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 24), beaconMaterial);
      beacon.position.set(0, layout.h + 0.42, 0);
      group.add(beacon);

      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.36, 10),
        new THREE.MeshStandardMaterial({ color: '#7f8794', metalness: 0.75, roughness: 0.28 })
      );
      mast.position.set(0, layout.h + 0.24, 0);
      group.add(mast);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.022, 12, 90),
        new THREE.MeshStandardMaterial({
          color: tint,
          emissive: tint,
          emissiveIntensity: active ? 0.9 : 0.2,
          metalness: 0.5,
          roughness: 0.28,
          transparent: true,
          opacity: active ? 0.9 : 0.4,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.04;
      group.add(ring);

      if (active) {
        const pulse = new THREE.Mesh(
          new THREE.TorusGeometry(1.05, 0.012, 10, 90),
          new THREE.MeshBasicMaterial({
            color: tint,
            transparent: true,
            opacity: 0.55,
          })
        );
        pulse.rotation.x = Math.PI / 2;
        pulse.position.y = 0.06;
        group.add(pulse);
      }

      scene.add(group);
      groups.push({ group, body, roof, accent, beacon, ring, layout, baseY: 0, score, active, index });
      zoneMeta.push({
        zone_id: zone.zone_id,
        position: new THREE.Vector3(layout.x, layout.h + 0.95, layout.z),
      });
    };

    const rebuildZones = (nextZones) => {
      for (const entry of groups) {
        scene.remove(entry.group);
        disposeObject(entry.group);
      }
      groups.length = 0;
      clickable.length = 0;
      zoneMeta.length = 0;
      nextZones.forEach((zone, index) => createZoneBuilding(zone, index));
    };

    rebuildZones(stateRef.current.zones || []);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const setPointer = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (event) => {
      cam.dragging = true;
      cam.dragX = event.clientX;
      cam.dragY = event.clientY;
      renderer.domElement.setPointerCapture?.(event.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };
    const onPointerMove = (event) => {
      setPointer(event);
      if (cam.dragging) {
        const dx = event.clientX - cam.dragX;
        const dy = event.clientY - cam.dragY;
        cam.dragX = event.clientX;
        cam.dragY = event.clientY;
        cam.targetTheta -= dx * 0.006;
        cam.targetPhi = Math.min(1.42, Math.max(0.62, cam.targetPhi - dy * 0.005));
        return;
      }
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(clickable, false)[0];
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    };
    const onPointerUp = (event) => {
      if (cam.dragging && Math.hypot(event.clientX - cam.dragX, event.clientY - cam.dragY) < 6) {
        setPointer(event);
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(clickable, false)[0];
        if (hit?.object?.userData?.zoneId && selectRef.current) {
          selectRef.current(hit.object.userData.zoneId);
        }
      }
      cam.dragging = false;
      renderer.domElement.style.cursor = 'grab';
    };
    const onWheel = (event) => {
      event.preventDefault();
      cam.targetRadius = Math.min(20, Math.max(8, cam.targetRadius + event.deltaY * 0.006));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    let lastZonesSignature = '';
    let frameId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const renderFrame = (now) => {
      frameId = requestAnimationFrame(renderFrame);
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;
      const motionScale = prefersReduced ? 0 : 1;
      const latest = stateRef.current;
      const signature = (latest.zones || [])
        .map((zone) => `${zone.zone_id}:${zone.risk_score}:${zone.risk_level}:${zone.compound_active}`)
        .join('|');
      if (signature !== lastZonesSignature) {
        lastZonesSignature = signature;
        rebuildZones(latest.zones || []);
      }

      cam.theta += (cam.targetTheta - cam.theta) * 0.08;
      cam.phi += (cam.targetPhi - cam.phi) * 0.08;
      cam.radius += (cam.targetRadius - cam.radius) * 0.08;
      const theta = cam.theta + elapsed * 0.025 * motionScale;
      camera.position.set(
        cam.radius * Math.sin(cam.phi) * Math.sin(theta),
        cam.radius * Math.cos(cam.phi),
        cam.radius * Math.sin(cam.phi) * Math.cos(theta)
      );
      camera.lookAt(0, 0.8, 0);

      groups.forEach((entry) => {
        const isSelected = latest.selectedZone === latest.zones?.[entry.index]?.zone_id;
        const targetY = isSelected ? 0.34 : 0;
        entry.group.position.y += (targetY - entry.group.position.y) * 0.08;
        const pulse = 1 + Math.sin(elapsed * 2.2 + entry.index) * 0.04 * motionScale;
        entry.beacon.scale.setScalar(entry.active ? pulse * 1.15 : 0.85);
        entry.beacon.material.emissiveIntensity =
          (entry.active ? 1.1 : 0.2) + Math.sin(elapsed * 3 + entry.index) * 0.12 * motionScale;
        entry.ring.rotation.z += delta * (0.25 + (entry.score / 100) * 0.6) * motionScale;
        entry.ring.material.opacity = entry.active
          ? 0.55 + Math.sin(elapsed * 2.4) * 0.2 * motionScale
          : 0.3;
      });

      rimLight.intensity = 1.6 + Math.sin(elapsed * 1.4) * 0.18 * motionScale;
      renderer.render(scene, camera);
    };

    const resizeObserver = new ResizeObserver(() => {
      const nextWidth = Math.max(mount.clientWidth, 240);
      const nextHeight = Math.max(mount.clientHeight, 240);
      renderer.setSize(nextWidth, nextHeight);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
    });
    resizeObserver.observe(mount);

    frameId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      for (const entry of groups) {
        scene.remove(entry.group);
        disposeObject(entry.group);
      }
      disposeObject(ground);
      disposeObject(grid);
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className={`nx-facility-scene ${failed ? 'is-fallback' : ''}`} ref={mountRef}>
      {failed && (
        <div className="nexus-scene-fallback" role="img" aria-label="Facility 3D view">
          <span>3D VIEW UNAVAILABLE</span>
        </div>
      )}
    </div>
  );
}
