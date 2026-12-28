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

// NASA GSFC Scientific Visualization Studio, "Equirectangular Projected Earth for LARGEST".
// 8192 × 4096 global texture, explicitly published to be wrapped onto a sphere.
const NASA_EARTH_TEXTURE = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a003600/a003615/flat_earth_Largest_still-0330.jpg';
const NASA_EARTH_FALLBACK = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a003600/a003615/flat_earth03.jpg';

let textureCache: { map: THREE.Texture } | null = null;
function earthTextures() {
  if (textureCache) return textureCache;

  // A quiet ocean fallback is shown until the NASA image finishes loading.
  const placeholder = document.createElement('canvas');
  placeholder.width = 4;
  placeholder.height = 2;
  const ctx = placeholder.getContext('2d')!;
  const ocean = ctx.createLinearGradient(0, 0, 0, 2);
  ocean.addColorStop(0, '#102b4b');
  ocean.addColorStop(0.5, '#071f3d');
  ocean.addColorStop(1, '#102b4b');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 4, 2);

  const map = new THREE.CanvasTexture(placeholder);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 8;
  map.generateMipmaps = true;

  const cache = (textureCache = { map });
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  const applyImage = (loaded: THREE.Texture) => {
    const source = loaded.image as HTMLImageElement;
    // Keep high detail while capping GPU texture memory on mid-range laptops.
    const maxWidth = 4096;
    const scale = Math.min(1, maxWidth / source.width);
    if (scale < 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(source.width * scale);
      canvas.height = Math.round(source.height * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Could not prepare NASA Earth texture.');
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      map.image = canvas;
    } else {
      map.image = source;
    }
    map.needsUpdate = true;
    loaded.dispose();
  };

  loader.load(
    NASA_EARTH_TEXTURE,
    applyImage,
    undefined,
    () => loader.load(
      NASA_EARTH_FALLBACK,
      applyImage,
      undefined,
      () => console.warn('NASA Earth imagery could not be loaded; showing the low-bandwidth ocean fallback.'),
    ),
  );

  return cache;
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
  return new THREE.Mesh(new THREE.SphereGeometry(1.065, 128, 128), new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDirection;
      void main() {
        vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDirection = normalize(-viewPosition.xyz);
        gl_Position = projectionMatrix * viewPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDirection;
      void main() {
        float facing = max(dot(normalize(vNormal), normalize(vViewDirection)), 0.0);
        float rim = pow(1.0 - facing, 2.8);
        vec3 atmosphereColor = mix(vec3(0.10, 0.34, 0.72), vec3(0.28, 0.68, 1.0), rim);
        gl_FragColor = vec4(atmosphereColor, rim * 0.72);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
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
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !full });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(0x030508, full ? 1 : 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', label);
    renderer.domElement.style.cssText = `width:100%;height:100%;cursor:${full ? 'grab' : 'grab'}`;
    const sky = stars(full ? 3200 : 1800, full ? 52 : 35); scene.add(sky);
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.62 * PI_LIGHT));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9 * PI_LIGHT); sun.position.set(4, 3, 5); scene.add(sun);
    const group = new THREE.Group(); scene.add(group);
    group.add(new THREE.Mesh(
      new THREE.SphereGeometry(1, 192, 192),
      new THREE.MeshPhongMaterial({
        map: tex.map,
        specular: new THREE.Color(0x10253f),
        shininess: 12,
      }),
    ));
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
