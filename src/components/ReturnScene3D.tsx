import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** Kapsülün istasyondan Dünya'ya dönüşü. Harici doku yok (CSP + hız). */
export default function ReturnScene3D({ reducedMotion }: { reducedMotion: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.1, 500);
    // Dar (dikey) ekranda istasyon ve Dünya kadraja sığsın diye kamera geri çekilir.
    const fitCamera = () => {
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.position.z = Math.max(16, 8 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
      camera.updateProjectionMatrix();
    };
    camera.position.set(0, 3, 16);
    fitCamera();

    // Yıldızlar
    const starGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(2000 * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = (Math.random() - 0.5) * 300;
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, sizeAttenuation: true }));
    scene.add(stars);

    // Dünya: prosedürel doku (canvas)
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 256;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#1d4ed8';
    g.fillRect(0, 0, 512, 256);
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = i % 3 ? '#2f855a' : '#3f9d63';
      g.beginPath();
      g.ellipse(rnd() * 512, 40 + rnd() * 176, 10 + rnd() * 40, 6 + rnd() * 22, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, 512, 16);
    g.fillRect(0, 240, 512, 16);
    const earthTex = new THREE.CanvasTexture(cv);
    earthTex.colorSpace = THREE.SRGBColorSpace;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(3.2, 48, 48), new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.9 }));
    earth.position.set(-4.5, -1.5, 0);
    scene.add(earth);
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(3.55, 48, 48),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.18, side: THREE.BackSide, blending: THREE.AdditiveBlending }),
    );
    atmo.position.copy(earth.position);
    scene.add(atmo);

    // İstasyon
    const station = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.4 });
    station.add(new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.12, 12, 40), metal));
    station.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2.2, 16), metal));
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.3, roughness: 0.5 });
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.7), panelMat);
    p1.position.x = 2;
    const p2 = p1.clone();
    p2.position.x = -2;
    station.add(p1, p2);
    station.position.set(6, 3.2, -2);
    station.rotation.set(0.4, 0.3, 0.2);
    scene.add(station);

    // Kapsül
    const capsule = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 24), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x9a6a00 }));
    scene.add(capsule);
    // Kapsülün etrafında altın parıltı (varışta büyür)
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    scene.add(glow);
    // Varış noktası: Dünya'nın kameraya bakan üst-sağ yüzünün hemen dışında, panellerin üstünde kalır
    const curve = new THREE.QuadraticBezierCurve3(
      station.position.clone(),
      new THREE.Vector3(2.5, 6, 2),
      earth.position.clone().add(new THREE.Vector3(2.6, 3.0, 1.4)),
    );
    const trailGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(80));
    const trail = new THREE.Line(trailGeo, new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 0.2, gapSize: 0.15 }));
    trail.computeLineDistances();
    trailGeo.setDrawRange(0, 0);
    scene.add(trail);

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(8, 6, 10);
    scene.add(sun);

    const DURATION = reducedMotion ? 0 : 6500;
    const t0 = performance.now();
    let raf = 0;
    const tangent = new THREE.Vector3();
    const frame = () => {
      const t = DURATION === 0 ? 1 : Math.min(1, (performance.now() - t0) / DURATION);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      capsule.position.copy(curve.getPoint(e));
      curve.getTangent(e, tangent);
      capsule.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent.normalize());
      trailGeo.setDrawRange(0, Math.floor(e * 81));
      glow.position.copy(capsule.position);
      const pulse = reducedMotion ? 0 : Math.sin(performance.now() * 0.004) * 0.12;
      glow.scale.setScalar(1 + (t >= 1 ? 0.5 : 0) + pulse);
      if (!reducedMotion) {
        earth.rotation.y += 0.0015;
        station.rotation.z += 0.001;
        const a = performance.now() * 0.00005;
        camera.position.x = Math.sin(a) * 2;
      }
      camera.lookAt(0, 0.5, 0);
      renderer.render(scene, camera);
      if (!reducedMotion || t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onResize = () => {
      fitCamera();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      earthTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reducedMotion]);

  return <div ref={host} className="absolute inset-x-0 top-0 h-[52vh] md:inset-0 md:h-auto" aria-hidden="true" />;
}
