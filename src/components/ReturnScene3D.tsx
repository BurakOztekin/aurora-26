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
    // Geniş ekranda sahne sağ yarıya kaydırılır: Dünya, soldaki görev kartının arkasında kalıp bulanıklaşmaz.
    const wide = el.clientWidth >= 768;
    const fitCamera = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      camera.aspect = w / h;
      camera.position.z = wide ? 17 : Math.max(16, 8 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
      if (wide) camera.setViewOffset(w, h, -0.12 * w, 0, w, h);
      else camera.clearViewOffset();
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
    cv.width = 1024;
    cv.height = 512;
    const g = cv.getContext('2d')!;
    const ocean = g.createLinearGradient(0, 0, 0, 512);
    ocean.addColorStop(0, '#1e40af');
    ocean.addColorStop(0.5, '#2563eb');
    ocean.addColorStop(1, '#1e40af');
    g.fillStyle = ocean;
    g.fillRect(0, 0, 1024, 512);
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    // Kıtalar: üst üste binen elips kümeleri
    for (let c = 0; c < 9; c++) {
      const cx = rnd() * 1024;
      const cy = 90 + rnd() * 330;
      for (let i = 0; i < 14; i++) {
        g.fillStyle = ['#2f855a', '#3f9d63', '#276749', '#a3a36b'][Math.floor(rnd() * 4)];
        g.beginPath();
        g.ellipse(cx + (rnd() - 0.5) * 150, cy + (rnd() - 0.5) * 90, 14 + rnd() * 46, 8 + rnd() * 28, rnd() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, 1024, 30);
    g.fillRect(0, 482, 1024, 30);
    const earthTex = new THREE.CanvasTexture(cv);
    earthTex.colorSpace = THREE.SRGBColorSpace;
    const earth = new THREE.Mesh(new THREE.SphereGeometry(3.2, 48, 48), new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.9 }));
    earth.position.set(wide ? -1.4 : -4.5, wide ? -0.4 : -1.5, 0);
    scene.add(earth);
    // Bulut katmanı
    const cc = document.createElement('canvas');
    cc.width = 512;
    cc.height = 256;
    const cg = cc.getContext('2d')!;
    cg.fillStyle = 'rgba(248,250,252,0.55)';
    for (let i = 0; i < 70; i++) {
      cg.beginPath();
      cg.ellipse(rnd() * 512, 30 + rnd() * 196, 8 + rnd() * 30, 2 + rnd() * 6, 0, 0, Math.PI * 2);
      cg.fill();
    }
    const cloudTex = new THREE.CanvasTexture(cc);
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(3.27, 48, 48),
      new THREE.MeshStandardMaterial({ map: cloudTex, transparent: true, depthWrite: false }),
    );
    earth.add(clouds);
    clouds.position.set(0, 0, 0);
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(3.55, 48, 48),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.18, side: THREE.BackSide, blending: THREE.AdditiveBlending }),
    );
    atmo.position.copy(earth.position);
    atmo.scale.copy(earth.scale);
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
    station.position.set(wide ? 6.2 : 6, wide ? 4.4 : 3.2, wide ? -4 : -2);
    if (wide) station.scale.setScalar(0.8);
    station.rotation.set(0.4, 0.3, 0.2);
    scene.add(station);

    // Uzay aracı (yalnızca Three.js geometrileri, harici model yok): burun +Y yönünde
    const ship = new THREE.Group();
    const hull = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5, roughness: 0.35 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });
    const goldFoil = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.25, emissive: 0x5a3d00 });
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      ship.add(m);
      return m;
    };
    part(new THREE.CylinderGeometry(0.13, 0.36, 0.46, 32), hull, 0.27); // mürettebat kapsülü
    part(new THREE.CylinderGeometry(0.07, 0.1, 0.09, 20), darkMetal, 0.54); // kenetlenme ağzı
    part(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 32), new THREE.MeshStandardMaterial({ color: 0x5b4a3a, roughness: 0.9 }), 0.03); // ısı kalkanı
    part(new THREE.CylinderGeometry(0.31, 0.31, 0.52, 32), hull, -0.26); // servis modülü
    part(new THREE.CylinderGeometry(0.315, 0.315, 0.07, 32), goldFoil, -0.16); // altın folyo bandı
    part(new THREE.CylinderGeometry(0.1, 0.21, 0.24, 24, 1, true), darkMetal, -0.64); // motor çanı
    // Pencereler: kapsülün kameraya bakan yüzünde iki küçük ışık
    for (const x of [-0.08, 0.08]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
      w.position.set(x, 0.3, 0.27);
      w.rotation.x = -0.45;
      ship.add(w);
    }
    // Güneş panelleri
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.03), darkMetal);
      strut.position.set(side * 0.42, -0.3, 0);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.3), panelMat);
      wing.position.set(side * 1.0, -0.3, 0);
      ship.add(strut, wing);
    }
    // Motor alevi (buz mavisi iyon izi; kırmızı yalnızca alarm için)
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.6, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    flame.rotation.x = Math.PI; // uç geriye baksın
    flame.position.y = -1.05;
    ship.add(flame);
    ship.scale.setScalar(0.85);
    scene.add(ship);
    const capsule = ship;

    // Kapsülün etrafında altın parıltı (varışta büyür)
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    scene.add(glow);
    // Varış noktası: Dünya'nın kameraya bakan üst-sağ yüzünün hemen dışında, panellerin üstünde kalır
    const curve = new THREE.QuadraticBezierCurve3(
      station.position.clone(),
      wide ? new THREE.Vector3(3, 7, 1) : new THREE.Vector3(2.5, 6, 2),
      earth.position.clone().add(wide ? new THREE.Vector3(1.9, 2.3, 1.7) : new THREE.Vector3(2.6, 3.0, 1.4)),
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
      // Yolculukta alev titrer, varışta söner
      flame.visible = t < 1;
      if (!reducedMotion) flame.scale.set(1, 0.85 + Math.random() * 0.3, 1);
      const pulse = reducedMotion ? 0 : Math.sin(performance.now() * 0.004) * 0.12;
      glow.scale.setScalar(1 + (t >= 1 ? 0.5 : 0) + pulse);
      if (!reducedMotion) {
        earth.rotation.y += 0.0015;
        clouds.rotation.y += 0.0007;
        station.rotation.z += 0.001;
        const a = performance.now() * 0.00005;
        camera.position.x = Math.sin(a) * (wide ? 1 : 2);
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
      cloudTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reducedMotion]);

  return <div ref={host} className="absolute inset-x-0 top-0 h-[52vh] md:inset-0 md:h-auto" aria-hidden="true" />;
}
