import { useState } from 'react';

const HOTSPOTS = [
  { x: 28, y: 34, label: 'North America' },
  { x: 53, y: 39, label: 'Europe' },
  { x: 61, y: 48, label: 'South Asia' },
  { x: 73, y: 62, label: 'East Asia' },
  { x: 48, y: 68, label: 'South America' },
];

export function DiscoveryGlobe() {
  const [active, setActive] = useState(2);
  return (
    <div className="discovery-globe" aria-label="Illustrated rotating Earth with highlighted global regions">
      <div className="globe-orbit globe-orbit-one" />
      <div className="globe-orbit globe-orbit-two" />
      <div className="globe-halo" />
      <div className="globe-sphere">
        <div className="globe-grid globe-grid-lat" />
        <div className="globe-grid globe-grid-long" />
        <svg className="globe-land" viewBox="0 0 720 720" role="img" aria-label="Stylized continents">
          <defs>
            <linearGradient id="landFill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#b7e8d8" />
              <stop offset="1" stopColor="#4f9f91" />
            </linearGradient>
            <filter id="landGlow"><feGaussianBlur stdDeviation="5" /></filter>
          </defs>
          <g fill="url(#landFill)" stroke="#c4f5e7" strokeOpacity=".36" strokeWidth="2">
            <path d="M112 164l38-37 54-13 27 15 43-4 28 24-8 31-31 13-12 27-35 9-17 29-32 5-19 35-28-12-6-37-25-20-14-35z"/>
            <path d="M235 302l39 7 26 28-5 44-24 31-9 58-26 54-23-19-8-53-22-43 5-55z"/>
            <path d="M333 154l37-27 49 8 19-14 57 12 27 29 47 5 37 29-13 27-45 4-23 28-35-8-29 25-36-5-18 31-32-8-22-30-34-9-8-39-31-16z"/>
            <path d="M386 314l37-17 39 12 28 40-6 55-26 41-19 58-28 34-24-29-9-49-24-46 9-58z"/>
            <path d="M535 452l31-18 43 12 29 32-13 31-43 7-33-20z"/>
            <path d="M90 382l19-9 17 17-11 24-22-7z"/>
            <path d="M583 274l18-11 19 12-7 25-22 5z"/>
          </g>
          <g fill="#d8fff3" opacity=".28" filter="url(#landGlow)">
            <path d="M112 164l38-37 54-13 27 15 43-4 28 24-8 31-31 13-12 27-35 9-17 29-32 5-19 35-28-12-6-37-25-20-14-35z"/>
            <path d="M333 154l37-27 49 8 19-14 57 12 27 29 47 5 37 29-13 27-45 4-23 28-35-8-29 25-36-5-18 31-32-8-22-30-34-9-8-39-31-16z"/>
          </g>
        </svg>
        {HOTSPOTS.map((spot, i) => (
          <button key={spot.label} className={`globe-hotspot ${active === i ? 'is-active' : ''}`}
            style={{ left: `${spot.x}%`, top: `${spot.y}%` }} onClick={() => setActive(i)}
            aria-label={`Highlight ${spot.label}`} aria-pressed={active === i}>
            <span />
          </button>
        ))}
        <div className="globe-shade" />
      </div>
      <div className="globe-caption">
        <span className="globe-live-dot" />
        <span>GLOBAL INNOVATION</span>
        <strong>{HOTSPOTS[active].label}</strong>
      </div>
      <div className="globe-coordinates">EARTH · 01 / 05</div>
    </div>
  );
}
