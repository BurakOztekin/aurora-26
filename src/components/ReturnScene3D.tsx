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

    // Yıldızlar: yumuşak yuvarlak doku, üç katman farklı hızda parlar (titreşim)
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const dg = dot.getContext('2d')!;
    const rg = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.3, 'rgba(255,255,255,0.8)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    dg.fillStyle = rg;
    dg.fillRect(0, 0, 32, 32);
    const dotTex = new THREE.CanvasTexture(dot);
    const textures: THREE.Texture[] = [dotTex];
    const tints = [new THREE.Color(0xffffff), new THREE.Color(0xe0f2fe), new THREE.Color(0xfde68a), new THREE.Color(0xc7d2fe)];
    const starLayers: THREE.PointsMaterial[] = [];
    for (const [count, size] of [
      [1400, 0.55],
      [500, 0.9],
      [120, 1.5],
    ] as const) {
      const geo = new THREE.BufferGeometry();
      const p = new Float32Array(count * 3);
      const col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        p[i * 3] = (Math.random() - 0.5) * 300;
        p[i * 3 + 1] = (Math.random() - 0.5) * 200;
        p[i * 3 + 2] = -20 - Math.random() * 140;
        const c = tints[Math.floor(Math.random() * tints.length)];
        col.set([c.r, c.g, c.b], i * 3);
      }
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({ size, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      starLayers.push(mat);
      scene.add(new THREE.Points(geo, mat));
    }

    // Bulutsu (nebula): renkli, yumuşak ışık bulutları
    const neb = document.createElement('canvas');
    neb.width = 512;
    neb.height = 256;
    const ng = neb.getContext('2d')!;
    for (const [x, y, r, c] of [
      [170, 120, 130, 'rgba(125,211,252,0.35)'],
      [290, 140, 150, 'rgba(167,139,250,0.30)'],
      [380, 100, 110, 'rgba(104,211,145,0.22)'],
      [240, 90, 90, 'rgba(251,191,36,0.15)'],
    ] as const) {
      const gr = ng.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, c);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ng.fillStyle = gr;
      ng.fillRect(0, 0, 512, 256);
    }
    const nebTex = new THREE.CanvasTexture(neb);
    textures.push(nebTex);
    const nebula = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebTex, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    nebula.position.set(18, 14, -110);
    nebula.scale.set(150, 75, 1);
    scene.add(nebula);

    // Uzak Güneş parıltısı
    const sunGlowCv = document.createElement('canvas');
    sunGlowCv.width = sunGlowCv.height = 128;
    const sg = sunGlowCv.getContext('2d')!;
    const sgr = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
    sgr.addColorStop(0, 'rgba(255,250,230,1)');
    sgr.addColorStop(0.15, 'rgba(253,230,138,0.8)');
    sgr.addColorStop(0.5, 'rgba(251,191,36,0.15)');
    sgr.addColorStop(1, 'rgba(0,0,0,0)');
    sg.fillStyle = sgr;
    sg.fillRect(0, 0, 128, 128);
    const sunGlowTex = new THREE.CanvasTexture(sunGlowCv);
    textures.push(sunGlowTex);
    const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunGlowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sunGlow.position.set(42, 30, -120);
    sunGlow.scale.set(26, 26, 1);
    scene.add(sunGlow);

    // Halkalı gaz devi: bantlı doku + eğik halka
    const band = document.createElement('canvas');
    band.width = 64;
    band.height = 256;
    const bg = band.getContext('2d')!;
    const bandColors = ['#fde68a', '#f5d48a', '#e8c27a', '#fcefc2', '#d9b26a', '#f8e3a5'];
    for (let y = 0; y < 256; y += 16) {
      bg.fillStyle = bandColors[(y / 16) % bandColors.length];
      bg.fillRect(0, y, 64, 16);
    }
    const bandTex = new THREE.CanvasTexture(band);
    bandTex.colorSpace = THREE.SRGBColorSpace;
    textures.push(bandTex);
    const giant = new THREE.Group();
    giant.add(new THREE.Mesh(new THREE.SphereGeometry(3, 40, 40), new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.8 })));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4, 6.2, 64),
      new THREE.MeshBasicMaterial({ color: 0xe9d8a6, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = Math.PI / 2.4;
    giant.add(ring);
    giant.rotation.z = 0.35;
    giant.position.set(wide ? 15 : 12, wide ? 12.5 : 16, -42);
    scene.add(giant);

    // Uzaktaki küçük gezegenler
    const smallPlanets: THREE.Mesh[] = [];
    for (const [x, y, z, r, color] of [
      [26, 1, -58, 1.6, 0x93c5fd],
      [-20, -11, -64, 1.2, 0xc4b5fd],
      [-6, 16, -70, 0.9, 0x6ee7b7],
    ] as const) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 28), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
      m.position.set(x, y, z);
      scene.add(m);
      smallPlanets.push(m);
    }

    // Kayan yıldızlar: belirli aralıklarla gökyüzünü çizen ışık izleri
    const meteors = Array.from({ length: 2 }, (_, k) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-4, 1.6, 0)]);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 0.05, 0.1, 0.2]), 3));
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending }));
      line.visible = false;
      scene.add(line);
      return { line, start: 1500 + k * 4200, period: 8000 + k * 1700, from: new THREE.Vector3(), dir: new THREE.Vector3(1.4, -0.55, 0) };
    });

    // İniş planı: Dünya zamana bağlı döner (kare hızından bağımsız), böylece varış anındaki
    // açısı önceden bilinir. İniş noktası dokuda karaya denk gelecek şekilde seçilir ve oraya kıta çizilir.
    const EARTH_R = 3.2;
    const FLY_MS = reducedMotion ? 0 : 6500;
    const SPIN = reducedMotion ? 0 : 0.05; // rad/sn (bir tur ≈ 2 dk)
    const SHIP_SCALE = wide ? 1.1 : 0.9;
    const LAND_LIFT = EARTH_R + 0.78 * SHIP_SCALE; // motor çanı yüzeye değsin
    const arrivalDir = (wide ? new THREE.Vector3(1.9, 2.3, 1.7) : new THREE.Vector3(2.6, 3.0, 1.4)).normalize();
    const UP = new THREE.Vector3(0, 1, 0);
    // Dünya'nın yerel koordinatında iniş noktası: varış anında arrivalDir'e dönecek nokta
    const landLocal = arrivalDir.clone().applyAxisAngle(UP, -SPIN * (FLY_MS / 1000));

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
    // İniş bölgesi: SphereGeometry UV eşlemesine göre (x = −cos φ·sin θ, y = cos θ, z = sin φ·sin θ)
    {
      const theta = Math.acos(landLocal.y);
      let phi = Math.atan2(landLocal.z, -landLocal.x);
      if (phi < 0) phi += Math.PI * 2;
      const lx = (phi / (Math.PI * 2)) * 1024;
      const ly = (theta / Math.PI) * 512;
      const stretch = 1 / Math.max(0.3, Math.sin(theta)); // kutba yakın yatay gerilme
      for (const off of [-1024, 0, 1024]) {
        for (let i = 0; i < 16; i++) {
          g.fillStyle = ['#2f855a', '#3f9d63', '#276749', '#a3a36b'][i % 4];
          g.beginPath();
          g.ellipse(lx + off + (rnd() - 0.5) * 70 * stretch, ly + (rnd() - 0.5) * 50, (26 + rnd() * 30) * stretch, 18 + rnd() * 20, rnd() * 3, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#3f9d63';
        g.beginPath();
        g.ellipse(lx + off, ly, 42 * stretch, 30, 0, 0, Math.PI * 2);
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

    // Ay: krater dokulu gri küre, Dünya'nın yakınında
    const mc = document.createElement('canvas');
    mc.width = 256;
    mc.height = 128;
    const mg = mc.getContext('2d')!;
    mg.fillStyle = '#cbd5e1';
    mg.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 45; i++) {
      mg.fillStyle = i % 2 ? '#94a3b8' : '#a8b4c6';
      mg.beginPath();
      mg.arc(rnd() * 256, rnd() * 128, 2 + rnd() * 9, 0, Math.PI * 2);
      mg.fill();
    }
    const moonTex = new THREE.CanvasTexture(mc);
    moonTex.colorSpace = THREE.SRGBColorSpace;
    textures.push(moonTex);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.75, 32, 32), new THREE.MeshStandardMaterial({ map: moonTex, roughness: 1 }));
    moon.position.copy(earth.position).add(wide ? new THREE.Vector3(-4.2, 3.4, -4) : new THREE.Vector3(2.8, 5.6, -4));
    scene.add(moon);

    // Asteroitler: yavaşça dönen küçük kayalar
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b8f99, roughness: 1, flatShading: true });
    const rocks: THREE.Mesh[] = [];
    for (let i = 0; i < 7; i++) {
      const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12 + rnd() * 0.22, 0), rockMat);
      r.position.set(-2 + rnd() * 14, -5 + rnd() * 4, -6 - rnd() * 8);
      r.scale.set(1, 0.6 + rnd() * 0.5, 0.8);
      scene.add(r);
      rocks.push(r);
    }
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
    // Noel süsleri: kapsül ve servis modülü çevresinde yanıp sönen ışık zinciri,
    // kenetlenme ağzında çelenk, burunda altın yıldız (kırmızı yok)
    const BULB_COLORS = [0xfbbf24, 0x68d391, 0x7dd3fc, 0xf8fafc];
    const bulbs: THREE.MeshBasicMaterial[] = [];
    const bulbGeo = new THREE.SphereGeometry(0.032, 10, 10);
    for (const [y, r, n] of [
      [0.16, 0.315, 18],
      [-0.42, 0.33, 20],
    ] as const) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const mat = new THREE.MeshBasicMaterial({ color: BULB_COLORS[i % BULB_COLORS.length] });
        const b = new THREE.Mesh(bulbGeo, mat);
        // ışıklar hafifçe sarkan bir zincir gibi dizilir
        b.position.set(Math.cos(a) * r, y - 0.025 * Math.abs(Math.sin(a * 3)), Math.sin(a) * r);
        ship.add(b);
        bulbs.push(mat);
      }
    }
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 10, 28), new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.8 }));
    wreath.rotation.x = Math.PI / 2;
    wreath.position.y = 0.5;
    ship.add(wreath);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), goldFoil);
      berry.position.set(Math.cos(a) * 0.12, 0.53, Math.sin(a) * 0.12);
      ship.add(berry);
    }
    // Altın yıldız (2B yıldız şekli, kalınlıklı)
    const starShape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? 0.045 : 0.11;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      if (i === 0) starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    const topStar = new THREE.Mesh(
      new THREE.ExtrudeGeometry(starShape, { depth: 0.03, bevelEnabled: false }),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb7791f, metalness: 0.6, roughness: 0.3 }),
    );
    topStar.position.set(0, 0.7, -0.015);
    ship.add(topStar);
    ship.scale.setScalar(SHIP_SCALE);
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
      earth.position.clone().addScaledVector(arrivalDir, LAND_LIFT),
    );
    const trailGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(80));
    const trailMat = new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 0.2, gapSize: 0.15, transparent: true });
    const trail = new THREE.Line(trailGeo, trailMat);
    trail.computeLineDistances();
    trailGeo.setDrawRange(0, 0);
    scene.add(trail);

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(8, 6, 10);
    scene.add(sun);

    const DURATION = FLY_MS;
    const t0 = performance.now();
    let raf = 0;
    const tangent = new THREE.Vector3();
    const flightQ = new THREE.Quaternion();
    const landQ = new THREE.Quaternion();
    const surfaceDir = new THREE.Vector3();
    const frame = () => {
      const t = DURATION === 0 ? 1 : Math.min(1, (performance.now() - t0) / DURATION);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const now0 = performance.now();
      const elapsed = (now0 - t0) / 1000;
      earth.rotation.y = SPIN * elapsed;
      if (t < 1) {
        capsule.position.copy(curve.getPoint(e));
        curve.getTangent(e, tangent);
        flightQ.setFromUnitVectors(UP, tangent.normalize());
        // Son çeyrekte araç döner: burun dışarı, motor yüzeye (iniş duruşu)
        const k = Math.max(0, (t - 0.75) / 0.25);
        landQ.setFromUnitVectors(UP, arrivalDir);
        capsule.quaternion.copy(flightQ).slerp(landQ, k * k * (3 - 2 * k));
        trailGeo.setDrawRange(0, Math.floor(e * 81));
      } else {
        // İndi: Dünya'nın yüzeyine sabit, onunla birlikte döner
        surfaceDir.copy(landLocal).applyQuaternion(earth.quaternion);
        capsule.position.copy(earth.position).addScaledVector(surfaceDir, LAND_LIFT);
        capsule.quaternion.setFromUnitVectors(UP, surfaceDir);
        trailGeo.setDrawRange(0, 81);
        trailMat.opacity = Math.max(0, 1 - (now0 - t0 - DURATION) / 2500);
      }
      glow.position.copy(capsule.position);
      // Yolculukta alev titrer, varışta söner
      flame.visible = t < 1;
      if (!reducedMotion) flame.scale.set(1, 0.85 + Math.random() * 0.3, 1);
      const pulse = reducedMotion ? 0 : Math.sin(performance.now() * 0.004) * 0.12;
      glow.scale.setScalar(1 + (t >= 1 ? 0.5 : 0) + pulse);
      if (!reducedMotion) {
        const now = performance.now();
        starLayers.forEach((m, k) => (m.opacity = 0.55 + 0.45 * Math.sin(now * (0.0012 + k * 0.0009) + k * 2)));
        giant.rotation.y += 0.0008;
        moon.rotation.y += 0.002;
        smallPlanets.forEach((m) => (m.rotation.y += 0.003));
        rocks.forEach((r, k) => {
          r.rotation.x += 0.004 + k * 0.001;
          r.rotation.y += 0.003;
          r.position.x += 0.002;
        });
        for (const m of meteors) {
          const local = now - t0 - m.start;
          const phase = local < 0 ? -1 : (local % m.period) / 900;
          if (phase >= 0 && phase <= 1) {
            if (!m.line.visible) m.from.set(-6 + Math.random() * 22, 9 + Math.random() * 6, -25);
            m.line.visible = true;
            m.line.position.copy(m.from).addScaledVector(m.dir, phase * 14);
            (m.line.material as THREE.LineBasicMaterial).opacity = Math.sin(phase * Math.PI);
          } else m.line.visible = false;
        }
        // Işık zinciri sırayla yanıp söner
        bulbs.forEach((m, k) => m.color.setHex(Math.floor(now / 450 + k) % 4 === 0 ? 0x334155 : BULB_COLORS[k % BULB_COLORS.length]));
        topStar.rotation.y += 0.03;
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
      textures.forEach((x) => x.dispose());
      cloudTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reducedMotion]);

  return <div ref={host} className="absolute inset-x-0 top-0 h-[52vh] md:inset-0 md:h-auto" aria-hidden="true" />;
}
