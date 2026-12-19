import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CATEGORY_META, CATEGORY_ORDER } from './threeData.js';

function disposeObject(object) {
  object.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      for (const material of materials) {
        if (material.map) material.map.dispose();
        if (material.envMap) material.envMap.dispose();
        material.dispose();
      }
    }
  });
}

function createStudioEnvironment(renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#fffdf8');
  gradient.addColorStop(0.42, '#f3ece1');
  gradient.addColorStop(0.72, '#d8c9b4');
  gradient.addColorStop(1, '#efe8dd');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(150, 52, 95, 38, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(209,82,31,0.30)';
  ctx.beginPath();
  ctx.ellipse(392, 104, 76, 30, 0.25, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envMap = pmrem.fromEquirectangular(texture).texture;
  texture.dispose();
  pmrem.dispose();
  return envMap;
}

function createParticles(count) {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const palette = [
    new THREE.Color('#d9632f'),
    new THREE.Color('#4f74a3'),
    new THREE.Color('#3f7f66'),
    new THREE.Color('#b9a58c'),
  ];
  for (let index = 0; index < count; index += 1) {
    const radius = 4.2 + Math.random() * 6.5;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[index * 3 + 1] = radius * Math.cos(phi) * 0.65;
    positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    const color = palette[index % palette.length];
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.045,
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    sizeAttenuation: true,
  });
  return new THREE.Points(geometry, material);
}

function createArcLine(radius, color, opacity, rotationX = 0, rotationZ = 0) {
  const curve = new THREE.EllipseCurve(0, 0, radius, radius, 0, Math.PI * 2, false, 0);
  const points = curve.getPoints(180).map((point) => new THREE.Vector3(point.x, point.y, 0));
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  const line = new THREE.LineLoop(geometry, material);
  line.rotation.x = rotationX;
  line.rotation.z = rotationZ;
  return line;
}

export default function NexusScene({
  activeCategories = [],
  categoryCounts = {},
  riskScore = 0,
  selectedCategory = null,
  onSelectCategory = null,
  variant = 'hero',
  motion = true,
  mode = 'orbit',
  className = '',
}) {
  const mountRef = useRef(null);
  const labelRefs = useRef({});
  const stateRef = useRef({ activeCategories, categoryCounts, riskScore, selectedCategory, motion, mode });
  const onSelectRef = useRef(onSelectCategory);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  stateRef.current = { activeCategories, categoryCounts, riskScore, selectedCategory, motion, mode };
  onSelectRef.current = onSelectCategory;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || typeof window === 'undefined') return undefined;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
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
    renderer.toneMappingExposure = 1.04;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    const envMap = createStudioEnvironment(renderer);
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    const cameraTarget = new THREE.Vector3(0, 0.05, 0);
    const cameraState = {
      radius: variant === 'compact' ? 9.4 : 8.6,
      theta: 0.34,
      phi: 1.28,
      targetTheta: 0.34,
      targetPhi: 1.28,
      targetRadius: variant === 'compact' ? 9.4 : 8.6,
      dragging: false,
      pointerX: 0,
      pointerY: 0,
    };

    const ambient = new THREE.HemisphereLight('#ffffff', '#cbb9a3', 1.15);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight('#fff6ea', 2.0);
    keyLight.position.set(5, 8, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#ff9a66', 1.15);
    rimLight.position.set(-7, 2, -5);
    scene.add(rimLight);
    const fillLight = new THREE.PointLight('#bcd7ff', 0.95, 28);
    fillLight.position.set(-4, -3, 5);
    scene.add(fillLight);

    const root = new THREE.Group();
    scene.add(root);

    const backdrop = new THREE.Mesh(
      new THREE.CircleGeometry(11.5, 64),
      new THREE.MeshStandardMaterial({
        color: '#f1ece4',
        roughness: 0.95,
        metalness: 0,
        transparent: true,
        opacity: 0.65,
      })
    );
    backdrop.position.set(0, -2.05, -3.2);
    backdrop.rotation.x = -Math.PI / 2;
    root.add(backdrop);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.018, 16, 220),
      new THREE.MeshStandardMaterial({
        color: '#b6aca0',
        metalness: 0.9,
        roughness: 0.22,
        transparent: true,
        opacity: 0.55,
      })
    );
    halo.rotation.x = Math.PI / 2.2;
    root.add(halo);

    const haloTwo = new THREE.Mesh(
      new THREE.TorusGeometry(2.72, 0.008, 12, 200),
      new THREE.MeshStandardMaterial({
        color: '#d1521f',
        metalness: 0.7,
        roughness: 0.35,
        transparent: true,
        opacity: 0.5,
      })
    );
    haloTwo.rotation.x = Math.PI / 2.6;
    haloTwo.rotation.z = 0.42;
    root.add(haloTwo);

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.62, 2),
      new THREE.MeshPhysicalMaterial({
        color: '#3c3833',
        metalness: 0.8,
        roughness: 0.2,
        clearcoat: 0.9,
        clearcoatRoughness: 0.16,
        emissive: '#d9632f',
        emissiveIntensity: 0.2,
      })
    );
    root.add(core);

    const coreShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.88, 1),
      new THREE.MeshBasicMaterial({
        color: '#d9632f',
        wireframe: true,
        transparent: true,
        opacity: 0.32,
      })
    );
    root.add(coreShell);

    const orbitGroup = new THREE.Group();
    root.add(orbitGroup);
    orbitGroup.add(createArcLine(2.05, '#9c8f7e', 0.5, Math.PI / 2.15, 0.2));
    orbitGroup.add(createArcLine(2.5, '#b3a594', 0.42, Math.PI / 2.8, -0.5));
    orbitGroup.add(createArcLine(1.55, '#c58d62', 0.48, Math.PI / 1.8, 0.9));

    const orbiters = [];
    for (let index = 0; index < 5; index += 1) {
      const orbiter = new THREE.Mesh(
        new THREE.SphereGeometry(0.06 + index * 0.008, 18, 18),
        new THREE.MeshStandardMaterial({
          color: index % 2 === 0 ? '#d9632f' : '#8ea3c0',
          emissive: index % 2 === 0 ? '#d9632f' : '#6f88ae',
          emissiveIntensity: 0.5,
          roughness: 0.28,
          metalness: 0.55,
        })
      );
      orbiters.push(orbiter);
      root.add(orbiter);
    }

    const categoryObjects = {};
    const categoryRadius = 2.02;
    const categoryAngles = {
      equipment: 0.35,
      activity: 2.42,
      environmental: 4.52,
    };

    CATEGORY_ORDER.forEach((category) => {
      const meta = CATEGORY_META[category];
      const group = new THREE.Group();
      const angle = categoryAngles[category];
      group.position.set(
        Math.cos(angle) * categoryRadius,
        Math.sin(angle * 1.4) * 0.38 + 0.12,
        Math.sin(angle) * categoryRadius
      );

      let geometry;
      if (category === 'equipment') {
        geometry = new THREE.TorusKnotGeometry(0.34, 0.115, 128, 20, 2, 3);
      } else if (category === 'activity') {
        geometry = new THREE.OctahedronGeometry(0.44, 1);
      } else {
        geometry = new THREE.SphereGeometry(0.4, 44, 44);
      }

      const material = new THREE.MeshPhysicalMaterial({
        color: meta.color,
        metalness: 0.34,
        roughness: 0.18,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
        emissive: meta.color,
        emissiveIntensity: 0.08,
        transparent: true,
        opacity: 0.96,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.category = category;
      group.add(mesh);

      const shell = new THREE.Mesh(
        geometry.clone(),
        new THREE.MeshBasicMaterial({
          color: meta.glow,
          wireframe: true,
          transparent: true,
          opacity: 0.16,
        })
      );
      shell.scale.setScalar(1.28);
      group.add(shell);

      const pedestal = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.012, 12, 100),
        new THREE.MeshStandardMaterial({
          color: meta.glow,
          metalness: 0.8,
          roughness: 0.24,
          transparent: true,
          opacity: 0.5,
        })
      );
      pedestal.rotation.x = Math.PI / 2;
      pedestal.position.y = -0.58;
      group.add(pedestal);

      root.add(group);
      categoryObjects[category] = { group, mesh, shell, material, pedestal, baseY: group.position.y, angle };
    });

    const particles = createParticles(mode === 'converge' ? 900 : 520);
    scene.add(particles);

    const flowGeometry = new THREE.BufferGeometry();
    const flowCount = 150;
    const flowPositions = new Float32Array(flowCount * 3);
    flowGeometry.setAttribute('position', new THREE.BufferAttribute(flowPositions, 3));
    const flowLines = new THREE.LineSegments(
      flowGeometry,
      new THREE.LineBasicMaterial({ color: '#d1521f', transparent: true, opacity: 0.42, depthWrite: false })
    );
    flowLines.visible = false;
    root.add(flowLines);
    const flowSeeds = Array.from({ length: flowCount }, () => ({
      phase: Math.random(),
      angle: Math.random() * Math.PI * 2,
      radius: 1.3 + Math.random() * 1.6,
      height: (Math.random() - 0.5) * 2.2,
    }));
    const flowStart = new THREE.Vector3();
    const flowMid = new THREE.Vector3();

    const labelPos = new THREE.Vector3();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const clickable = CATEGORY_ORDER.map((category) => categoryObjects[category].mesh);

    const setPointerFromEvent = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      cameraState.pointerX = pointer.x;
      cameraState.pointerY = pointer.y;
    };

    const handlePointerDown = (event) => {
      cameraState.dragging = true;
      cameraState.dragX = event.clientX;
      cameraState.dragY = event.clientY;
      renderer.domElement.setPointerCapture?.(event.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };
    const handlePointerMove = (event) => {
      setPointerFromEvent(event);
      if (cameraState.dragging) {
        const dx = event.clientX - cameraState.dragX;
        const dy = event.clientY - cameraState.dragY;
        cameraState.dragX = event.clientX;
        cameraState.dragY = event.clientY;
        cameraState.targetTheta -= dx * 0.006;
        cameraState.targetPhi = Math.min(1.72, Math.max(0.82, cameraState.targetPhi - dy * 0.005));
        return;
      }
      if (onSelectRef.current) {
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(clickable, false)[0];
        renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      }
    };
    const handlePointerUp = (event) => {
      if (cameraState.dragging && Math.hypot(event.clientX - cameraState.dragX, event.clientY - cameraState.dragY) < 6) {
        setPointerFromEvent(event);
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(clickable, false)[0];
        if (hit?.object?.userData?.category && onSelectRef.current) {
          onSelectRef.current(hit.object.userData.category);
        }
      }
      cameraState.dragging = false;
      renderer.domElement.style.cursor = 'grab';
    };
    const handleWheel = (event) => {
      event.preventDefault();
      cameraState.targetRadius = Math.min(12.4, Math.max(6.2, cameraState.targetRadius + event.deltaY * 0.003));
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerUp);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });

    let frameId = 0;
    let lastTime = performance.now();
    const clockStart = lastTime;

    const renderFrame = (now) => {
      frameId = requestAnimationFrame(renderFrame);
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = (now - clockStart) / 1000;
      const motionScale = prefersReduced || !stateRef.current.motion ? 0 : 1;

      const latest = stateRef.current;
      const activeSet = new Set(latest.activeCategories || []);
      const selected = latest.selectedCategory;
      const score = Math.max(0, Math.min(100, Number(latest.riskScore) || 0));
      const riskIntensity = score / 100;
      const converge = latest.mode === 'converge';
      const convergeAmt = root.userData.convergeAmt = THREE.MathUtils.lerp(
        root.userData.convergeAmt ?? 0,
        converge ? 1 : 0,
        0.055
      );

      cameraState.theta += (cameraState.targetTheta - cameraState.theta) * 0.08;
      cameraState.phi += (cameraState.targetPhi - cameraState.phi) * 0.08;
      cameraState.radius += (cameraState.targetRadius - cameraState.radius) * 0.08;
      const drift = motionScale * 0.00035;
      const theta = cameraState.theta + elapsed * drift + cameraState.pointerX * 0.06 * motionScale;
      const phi = cameraState.phi - cameraState.pointerY * 0.04 * motionScale;
      camera.position.set(
        cameraTarget.x + cameraState.radius * Math.sin(phi) * Math.sin(theta),
        cameraTarget.y + cameraState.radius * Math.cos(phi),
        cameraTarget.z + cameraState.radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(cameraTarget);

      root.rotation.y += delta * (0.06 + riskIntensity * 0.05) * motionScale;
      root.rotation.x += ((convergeAmt * 0.2) - root.rotation.x) * 0.06;
      root.rotation.z += ((convergeAmt * -0.12) - root.rotation.z) * 0.06;
      const rootScale = 1 - convergeAmt * 0.3;
      root.scale.setScalar(rootScale);
      halo.rotation.z += delta * 0.09 * motionScale;
      haloTwo.rotation.z -= delta * 0.06 * motionScale;
      core.rotation.x += delta * 0.22 * motionScale;
      core.rotation.y += delta * 0.3 * motionScale;
      coreShell.rotation.y -= delta * 0.16 * motionScale;
      coreShell.rotation.x += delta * 0.1 * motionScale;
      particles.rotation.y += delta * 0.012 * motionScale;

      const pulse = 1 + Math.sin(elapsed * 2.2) * 0.04 * motionScale;
      core.scale.setScalar(pulse + riskIntensity * 0.12);
      core.material.emissiveIntensity = 0.2 + riskIntensity * 0.55 + Math.sin(elapsed * 3.1) * 0.04 * motionScale;

      orbiters.forEach((orbiter, index) => {
        const angle = elapsed * (0.34 + index * 0.06) * motionScale + index * 1.32;
        const radius = 1.5 + index * 0.34;
        orbiter.position.set(
          Math.cos(angle) * radius,
          Math.sin(angle * 1.7 + index) * 0.42,
          Math.sin(angle) * radius
        );
      });

      CATEGORY_ORDER.forEach((category, index) => {
        const entry = categoryObjects[category];
        const isActive = activeSet.has(category);
        const isSelected = selected === category;
        const count = latest.categoryCounts?.[category] || 0;
        const activity = Math.min(1, count / 6);
        const floatY = Math.sin(elapsed * (0.8 + index * 0.16) + index * 1.4) * 0.11 * motionScale;
        const targetScale = isSelected ? 1.24 : isActive ? 1.1 + activity * 0.12 : 0.86 + activity * 0.12;
        const targetEmissive = isSelected ? 0.9 : isActive ? 0.5 + activity * 0.4 : 0.05 + activity * 0.14;
        const targetOpacity = isActive || isSelected ? 1 : 0.52 + activity * 0.25;

        entry.group.position.y = entry.baseY + floatY;
        entry.group.position.x = Math.cos(entry.angle) * categoryRadius * (1 - convergeAmt);
        entry.group.position.z = Math.sin(entry.angle) * categoryRadius * (1 - convergeAmt) * 0.4 + convergeAmt * 0.7;
        entry.group.rotation.y += delta * (0.22 + activity * 0.4) * motionScale;
        entry.mesh.rotation.x += delta * 0.18 * motionScale;
        entry.mesh.rotation.z += delta * 0.1 * motionScale;
        entry.mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.08);
        entry.mesh.material.emissiveIntensity += (targetEmissive - entry.mesh.material.emissiveIntensity) * 0.08;
        entry.mesh.material.opacity += (targetOpacity - entry.mesh.material.opacity) * 0.08;
        entry.shell.material.opacity += ((isActive || isSelected ? 0.34 : 0.1) - entry.shell.material.opacity) * 0.08;
        entry.pedestal.rotation.z += delta * 0.3 * motionScale;
        entry.pedestal.material.opacity += ((isSelected ? 0.95 : isActive ? 0.65 : 0.25) - entry.pedestal.material.opacity) * 0.08;
      });

      rimLight.intensity = 0.9 + riskIntensity * 0.55 + convergeAmt * 0.5 + Math.sin(elapsed * 1.6) * 0.1 * motionScale;

      flowLines.visible = convergeAmt > 0.02;
      if (flowLines.visible) {
        flowLines.material.opacity = convergeAmt * 0.5;
        const pos = flowGeometry.attributes.position.array;
        for (let index = 0; index < flowCount; index += 1) {
          const seed = flowSeeds[index];
          const travel = ((seed.phase + elapsed * 0.16 * motionScale) % 1);
          const startAngle = seed.angle + travel * 2.4;
          const startRadius = seed.radius * (1 - travel * 0.55);
          flowStart.set(
            Math.cos(startAngle) * startRadius,
            Math.sin(travel * Math.PI) * 0.8 + seed.height * (1 - travel * 0.7),
            Math.sin(startAngle) * startRadius
          );
          flowMid.copy(flowStart).lerp(cameraTarget, 0.16 + travel * 0.05);
          pos[index * 6] = flowStart.x;
          pos[index * 6 + 1] = flowStart.y;
          pos[index * 6 + 2] = flowStart.z;
          pos[index * 6 + 3] = flowMid.x;
          pos[index * 6 + 4] = flowMid.y;
          pos[index * 6 + 5] = flowMid.z;
        }
        flowGeometry.attributes.position.needsUpdate = true;
      }

      if (variant === 'hero') {
        CATEGORY_ORDER.forEach((category) => {
          const node = labelRefs.current[category];
          const entry = categoryObjects[category];
          if (!node) return;
          labelPos.setFromMatrixPosition(entry.mesh.matrixWorld);
          labelPos.project(camera);
          const x = (labelPos.x * 0.5 + 0.5) * 100;
          const y = (-labelPos.y * 0.5 + 0.5) * 100;
          node.style.left = x.toFixed(2) + '%';
          node.style.top = y.toFixed(2) + '%';
          node.style.transform = 'translate3d(-50%,-130%,0)';
          node.style.opacity = labelPos.z < 1 ? '1' : '0';
        });
      }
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
    setReady(true);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerUp);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      disposeObject(root);
      disposeObject(particles);
      flowGeometry.dispose();
      flowLines.material.dispose();
      envMap.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [variant]);

  return (
    <div className={`nexus-scene ${ready ? 'is-ready' : ''} ${failed ? 'is-fallback' : ''} ${className}`} ref={mountRef}>
      {!failed && variant === 'hero' && (
        <div className="nx-scene-labels" aria-hidden="true">
          {CATEGORY_ORDER.map((category) => {
            const meta = CATEGORY_META[category];
            const isActive = activeCategories.includes(category);
            const isSelected = selectedCategory === category;
            const count = categoryCounts[category] || 0;
            return (
              <span
                key={category}
                ref={(node) => { labelRefs.current[category] = node; }}
                className={`nx-scene-label ${isActive || isSelected ? 'is-hot' : ''}`}
                style={{ '--cat-color': meta.color }}
              >
                <i />
                <b>{meta.label}</b>
                <em>{String(count).padStart(2, '0')}</em>
              </span>
            );
          })}
        </div>
      )}
      {failed && (
        <div className="nexus-scene-fallback" role="img" aria-label="NEXUS compound risk visualisation">
          <span>EQUIPMENT</span>
          <span>ACTIVITY</span>
          <span>ENVIRONMENT</span>
          <b>N</b>
        </div>
      )}
    </div>
  );
}
