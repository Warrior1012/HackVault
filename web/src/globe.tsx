import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

// Match the look of the original r128 build: no colour management, linear output.
THREE.ColorManagement.enabled = false;
const PI_LIGHT = Math.PI; // newer three no longer scales light intensity by PI

export interface GlobePin { id: string; lat: number; lon: number; color: string; title: string; sub: string; badge: string }
export type GlobeStatus = 'live' | 'paused' | 'locked';
export const REGIONS: Record<string, { label: string; lon: number; lat: number; zoom: number | null }> = {
  global: { label: 'Global overview', lon: 78, lat: 18, zoom: null },
  india: { label: 'India and South Asia', lon: 79, lat: 21, zoom: 2.28 },
  america: { label: 'North America', lon: -96, lat: 37, zoom: 2.38 },
  europe: { label: 'Europe', lon: 11, lat: 48, zoom: 2.32 },
  asia: { label: 'East Asia and Singapore', lon: 114, lat: 16, zoom: 2.38 },
  australia: { label: 'Australia and Oceania', lon: 136, lat: -25, zoom: 2.42 },
};

const rad = (d: number) => (d * Math.PI) / 180;
function toVec(lat: number, lon: number, r: number) {
  const phi = rad(90 - lat), theta = rad(lon + 180);
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}
function angleLerp(cur: number, target: number, a: number) {
  let d = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return cur + d * a;
}

let textureCache: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;
function earthTextures() {
  if (textureCache) return textureCache;
  const W = 2048, H = 1024;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const bc = document.createElement('canvas'); bc.width = 1024; bc.height = 512;
  const b = bc.getContext('2d')!;
  b.fillStyle = '#080808'; b.fillRect(0, 0, 1024, 512);
  const og = x.createLinearGradient(0, 0, 0, H);
  [[0, '#07193b'], [.25, '#06224f'], [.5, '#07295e'], [.75, '#06224f'], [1, '#07193b']].forEach(([s, col]) => og.addColorStop(s as number, col as string));
  x.fillStyle = og; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = 0.32;
  [[1020, 480, 150], [1160, 490, 175], [1280, 540, 160], [940, 390, 130], [560, 440, 190], [1460, 680, 150]].forEach(([px, py, r]) => {
    const g = x.createRadialGradient(px, py, r * 0.1, px, py, r);
    g.addColorStop(0, '#1e68c4'); g.addColorStop(1, 'rgba(7,41,94,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  });
  x.restore();
  const X = (lon: number) => ((lon + 180) / 360) * W, Y = (lat: number) => ((90 - lat) / 180) * H;
  const land: [string, number[][]][] = [
    ['#4d6936', [[37, -6], [36, 10], [32, 32], [22, 37], [12, 44], [11, 51], [2, 45], [-11, 40], [-25, 35], [-34, 26], [-34, 18], [-22, 14], [-6, 12], [4, 9], [5, 1], [4, -8], [14, -17], [21, -17], [28, -13]]],
    ['#486332', [[-12, 49], [-16, 50], [-25, 47], [-25, 44], [-17, 44]]],
    ['#3c5c30', [[36, -9], [43, -9], [48, -4], [51, 2], [54, 8], [58, 10], [62, 5], [70, 20], [70, 30], [65, 42], [55, 45], [46, 38], [45, 28], [40, 26], [38, 22], [41, 16], [44, 12], [43, 5], [37, -1]]],
    ['#3d5c32', [[50, -5], [58, -5], [58, -2], [51, 1]]],
    ['#dbeafe', [[60, -44], [68, -53], [77, -68], [82, -35], [76, -19], [68, -28]]],
    ['#466332', [[42, 28], [55, 42], [68, 55], [73, 80], [75, 110], [70, 145], [65, 175], [58, 162], [50, 142], [40, 132], [35, 129], [30, 122], [22, 114], [16, 108], [10, 105], [13, 101], [2, 103], [6, 99], [16, 97], [22, 91], [20, 86], [13, 80], [8, 77], [15, 74], [22, 69], [25, 62], [27, 56], [30, 48], [34, 36], [37, 35], [41, 29]]],
    ['#3d5c32', [[9.5, 80], [7.5, 81.8], [6, 80.5], [7.5, 79.8]]],
    ['#3d5c32', [[31, 131], [35, 136], [40, 141], [44, 145], [43, 141], [37, 137], [33, 131]]],
    ['#315229', [[5, 95], [-5, 105], [-3, 106], [4, 98]]], ['#315229', [[6, 116], [1, 118], [-3, 115], [-2, 109], [3, 111]]],
    ['#315229', [[-6, 106], [-8, 114], [-7, 114], [-6, 106]]], ['#315229', [[18, 120], [14, 122], [7, 126], [7, 124], [14, 120]]],
    ['#8f643b', [[-12, 131], [-12, 136], [-16, 138], [-11, 142], [-20, 149], [-28, 153], [-37, 150], [-38, 141], [-34, 135], [-32, 126], [-35, 116], [-22, 114], [-15, 124]]],
    ['#3d5c32', [[-35, 174], [-41, 175], [-46, 168], [-42, 171]]],
    ['#466332', [[70, -162], [71, -135], [68, -110], [72, -85], [62, -78], [58, -63], [47, -54], [44, -65], [40, -74], [30, -81], [25, -80], [29, -84], [29, -95], [20, -96], [15, -84], [9, -79], [16, -93], [22, -106], [31, -114], [34, -118], [48, -124], [58, -137], [60, -148], [62, -165]]],
    ['#3b5c2e', [[11, -74], [9, -61], [2, -50], [-6, -35], [-15, -39], [-23, -43], [-34, -53], [-42, -63], [-54, -68], [-52, -74], [-40, -73], [-20, -70], [-5, -81], [3, -77]]],
    ['#e2e8f0', [[-72, -180], [-70, -120], [-74, -60], [-70, 0], [-68, 60], [-71, 120], [-74, 180], [-90, 180], [-90, -180]]],
  ];
  land.forEach(([col, pts]) => {
    x.beginPath(); b.beginPath();
    pts.forEach(([la, lo], i) => { const px = X(lo), py = Y(la); i ? (x.lineTo(px, py), b.lineTo(px / 2, py / 2)) : (x.moveTo(px, py), b.moveTo(px / 2, py / 2)); });
    x.closePath(); b.closePath();
    x.fillStyle = col; x.fill(); x.strokeStyle = 'rgba(148,197,255,.28)'; x.lineWidth = 1.2; x.stroke();
    b.fillStyle = '#555'; b.fill();
  });
  [[14, 23, 165, 68, 'rgba(196,157,98,.86)'], [46, 23, 75, 52, 'rgba(201,162,104,.86)'], [66, 41, 110, 55, 'rgba(166,138,92,.74)'], [98, 41, 120, 48, 'rgba(176,147,98,.76)'],
    [86, 33, 95, 32, 'rgba(241,245,249,.9)'], [105, 66, 260, 42, 'rgba(226,232,240,.84)'], [79, 21, 52, 62, 'rgba(54,96,42,.8)'], [-61, -6, 95, 65, 'rgba(29,74,32,.84)'],
    [22, -1, 75, 52, 'rgba(32,79,34,.82)'], [133, -24, 88, 46, 'rgba(186,116,63,.84)'], [-110, 35, 72, 45, 'rgba(181,143,94,.74)']].forEach(([lon, lat, rx, ry, col]) => {
    x.save(); x.translate(X(lon as number), Y(lat as number)); x.scale(1, (ry as number) / (rx as number));
    const g = x.createRadialGradient(0, 0, (rx as number) * 0.12, 0, 0, rx as number);
    g.addColorStop(0, col as string); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, rx as number, 0, Math.PI * 2); x.fill(); x.restore();
  });
  b.fillStyle = '#fff';
  ([[86, 32, 45, 14], [-70, -22, 10, 65], [-114, 44, 16, 52]] as const).forEach(([lo, la, rx, ry]) => { b.beginPath(); b.ellipse(X(lo) / 2, Y(la) / 2, rx, ry, 0, 0, Math.PI * 2); b.fill(); });
  for (let i = 0; i < 4500; i++) { x.fillStyle = i % 3 ? 'rgba(0,0,0,.048)' : 'rgba(255,255,255,.032)'; x.fillRect(Math.random() * W, Math.random() * H, 2.5, 1.5); }
  x.save(); x.strokeStyle = 'rgba(255,255,255,.14)';
  for (let i = 0; i < 44; i++) {
    const sx = Math.random() * W, sy = 120 + Math.random() * (H - 240);
    x.lineWidth = 2 + Math.random() * 6; x.beginPath(); x.moveTo(sx, sy); x.bezierCurveTo(sx + 80, sy - 18, sx + 160, sy + 22, sx + 250, sy - 6); x.stroke();
  }
  x.restore();
  const map = new THREE.CanvasTexture(c); map.anisotropy = 8;
  return (textureCache = { map, bump: new THREE.CanvasTexture(bc) });
}

function stars(count: number, spread: number) {
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 16 + Math.random() * spread, t = Math.random() * Math.PI * 2, p = Math.acos(2 * Math.random() - 1), br = 0.45 + Math.random() * 0.55;
    pos.set([r * Math.sin(p) * Math.cos(t), r * Math.sin(p) * Math.sin(t), r * Math.cos(p)], i * 3);
    col.set([br * (0.85 + Math.random() * 0.15), br * (0.92 + Math.random() * 0.08), br], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 0.095, vertexColors: true, transparent: true, opacity: 0.92 }));
}

function atmosphere() {
  return new THREE.Mesh(new THREE.SphereGeometry(1.055, 64, 64), new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 vN;void main(){vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'varying vec3 vN;void main(){float i=pow(0.66-dot(vN,vec3(0.0,0.0,1.0)),3.2);gl_FragColor=vec4(0.22,0.74,0.97,1.0)*i*1.35;}',
    blending: THREE.AdditiveBlending, side: THREE.BackSide, transparent: true, depthWrite: false,
  }));
}

interface Api { setPins(p: GlobePin[]): void; setRegion(r: string): void; focus(p: GlobePin | null): void }
interface Props {
  pins: GlobePin[]; mode?: 'full' | 'mini'; region?: string; focus?: GlobePin | null;
  onPick?(p: GlobePin): void; onStatus?(s: GlobeStatus): void; label?: string;
}
const HOLD = 4500;

export function Globe({ pins, mode = 'full', region = 'global', focus = null, onPick, onStatus, label = 'Interactive globe' }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const cb = useRef({ onPick, onStatus });
  cb.current = { onPick, onStatus };
  const [tip, setTip] = useState<{ x: number; y: number; pin: GlobePin } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const full = mode === 'full';
    const tex = earthTextures();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(full ? 40 : 42, 1, 0.1, 120);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(0x030508, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', label);
    renderer.domElement.style.cssText = `width:100%;height:100%;cursor:${full ? 'grab' : 'grab'}`;
    const sky = stars(full ? 3200 : 1800, full ? 52 : 35); scene.add(sky);
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.88 * PI_LIGHT));
    const sun = new THREE.DirectionalLight(0xffffff, 0.95 * PI_LIGHT); sun.position.set(4, 3, 5); scene.add(sun);
    const group = new THREE.Group(); scene.add(group);
    group.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 64), new THREE.MeshPhongMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: 0.018, specular: new THREE.Color(0x1e3a8a), shininess: 20 })));
    const earth = group.children[0] as THREE.Mesh;
    scene.add(atmosphere());
    const pinGroup = new THREE.Group(); group.add(pinGroup);

    const baseZoom = (aspect: number) => (full ? (aspect < 1 ? 3.65 / Math.max(0.62, aspect) : 3.65) : 2.85);
    let rotY = -2.85, rotX = 0.28, zoom = baseZoom(1.6), zoomT = zoom;
    let lockY = 0, lockX = 0, lockUntil = 0, regionLocked = false;
    let dragging = false, over = false, hold = 0, last = { x: 0, y: 0 }, down = { x: 0, y: 0 };
    let hits: THREE.Mesh[] = [], holders: THREE.Group[] = [], hovered: THREE.Group | null = null, status: GlobeStatus | '' = '';
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

    const size = () => {
      const w = Math.max(200, el.clientWidth), h = Math.max(200, el.clientHeight);
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      if (!regionLocked) zoomT = baseZoom(w / h);
    };
    size();
    zoom = zoomT; camera.position.z = zoom;
    const ro = new ResizeObserver(size); ro.observe(el);

    const setPins = (list: GlobePin[]) => {
      pinGroup.clear(); hits = []; holders = []; hovered = null;
      list.forEach((pin, idx) => {
        const pos = toVec(pin.lat, pin.lon, 1.016);
        const h = new THREE.Group(); h.position.copy(pos);
        h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pos.clone().normalize());
        const color = new THREE.Color(pin.color);
        const mat = (c: THREE.Color, o = {}) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, ...o });
        const core = new THREE.Mesh(new THREE.CircleGeometry(0.034, 28), mat(color)); core.position.z = 0.002;
        const rim = new THREE.Mesh(new THREE.RingGeometry(0.034, 0.045, 28), mat(color.clone().lerp(new THREE.Color(0xffffff), 0.6))); rim.position.z = 0.001;
        const pulse = new THREE.Mesh(new THREE.RingGeometry(0.046, 0.058, 28), mat(color, { transparent: true, opacity: 0.55 }));
        const hit = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), new THREE.MeshBasicMaterial({ visible: false }));
        hit.userData = { pin, holder: h };
        h.userData = { phase: idx * 0.65, pulse };
        h.add(pulse, rim, core, hit); pinGroup.add(h); holders.push(h); hits.push(hit);
      });
    };
    const frontHit = (cx: number, cy: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const wp = new THREE.Vector3();
      return ray.intersectObjects(hits, false).find((h) => { h.object.getWorldPosition(wp); return wp.z > 0.12; });
    };
    const aim = (lat: number, lon: number) => { lockY = -rad(lon + 90); lockX = rad(lat); };

    api.current = {
      setPins,
      setRegion(key) {
        const c = REGIONS[key] ?? REGIONS.global;
        aim(c.lat, c.lon);
        regionLocked = c.zoom !== null; lockUntil = regionLocked ? Infinity : 0; hold = 0;
        zoomT = c.zoom ?? baseZoom(camera.aspect);
        if (!regionLocked) lockUntil = 0;
      },
      focus(p) { if (p) { aim(p.lat, p.lon); lockUntil = performance.now() + 3200; hold = 0; } },
    };

    const dc = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      dragging = true; hold = performance.now() + HOLD; lockUntil = 0; regionLocked = false;
      last = { x: e.clientX, y: e.clientY }; down = { ...last };
      dc.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      if (dragging) {
        rotY += (e.clientX - last.x) * 0.0055; rotX = Math.max(-1.05, Math.min(1.05, rotX + (e.clientY - last.y) * 0.0045));
        last = { x: e.clientX, y: e.clientY }; hold = performance.now() + HOLD; setTip(null); return;
      }
      if (e.target !== dc) return;
      const hit = frontHit(e.clientX, e.clientY);
      const r = dc.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      over = ray.intersectObject(earth, false).length > 0 || !!hit;
      if (full && over) hold = performance.now() + HOLD;
      if (hovered && (!hit || hit.object.userData.holder !== hovered)) { hovered.scale.set(1, 1, 1); hovered = null; }
      if (hit) {
        const { pin, holder } = hit.object.userData as { pin: GlobePin; holder: THREE.Group };
        hovered = holder; holder.scale.set(1.38, 1.38, 1.38); dc.style.cursor = 'pointer';
        setTip({ x: e.clientX - r.left, y: e.clientY - r.top, pin });
      } else { dc.style.cursor = 'grab'; setTip(null); }
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false; hold = performance.now() + (full ? HOLD : 2500); dc.style.cursor = 'grab';
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) { const h = frontHit(e.clientX, e.clientY); if (h) cb.current.onPick?.(h.object.userData.pin); }
    };
    const onLeave = () => { over = false; setTip(null); if (hovered) { hovered.scale.set(1, 1, 1); hovered = null; } };
    const onWheel = (e: WheelEvent) => { if (!full) return; e.preventDefault(); hold = performance.now() + HOLD; regionLocked = false; zoomT = Math.max(1.85, Math.min(4.4, zoomT + e.deltaY * 0.0014)); };
    dc.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    dc.addEventListener('pointerleave', onLeave); dc.addEventListener('wheel', onWheel, { passive: false });

    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const held = dragging || (full && over) || now < hold;
      const locked = now < lockUntil;
      if (locked) { rotY = angleLerp(rotY, lockY, 0.075); rotX += (lockX - rotX) * 0.075; }
      else if (!held) rotY += full ? 0.0014 : 0.0032;
      zoom += (zoomT - zoom) * 0.08; camera.position.z = zoom;
      group.rotation.set(rotX, rotY, 0); sky.rotation.y += 0.00012;
      const t = now * 0.003;
      holders.forEach((h) => { const s = 1 + 0.25 * Math.sin(t + h.userData.phase); h.userData.pulse.scale.set(s, s, 1); });
      const next: GlobeStatus = locked && lockUntil === Infinity ? 'locked' : held ? 'paused' : 'live';
      if (next !== status) { status = next; cb.current.onStatus?.(next); }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); api.current = null;
      window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp);
      renderer.dispose(); dc.remove();
    };
  }, [mode, label]);

  useEffect(() => api.current?.setPins(pins), [pins, mode]);
  useEffect(() => api.current?.setRegion(region), [region, mode]);
  useEffect(() => api.current?.focus(focus), [focus]);

  return (
    <div ref={host} className="relative h-full w-full">
      {tip && (
        <div className="glass pointer-events-none absolute z-20 max-w-64 px-3 py-2 text-xs" style={{ left: Math.min(tip.x + 16, (host.current?.clientWidth ?? 600) - 260), top: Math.max(8, tip.y - 14) }}>
          <div className="flex items-center gap-2"><span className="chip !text-[10px] uppercase" style={{ color: tip.pin.color, borderColor: tip.pin.color }}>{tip.pin.badge}</span><span className="font-semibold text-white">{tip.pin.title}</span></div>
          <div className="mt-1 font-mono text-[11px] text-mist">{tip.pin.sub}</div>
        </div>
      )}
    </div>
  );
}
