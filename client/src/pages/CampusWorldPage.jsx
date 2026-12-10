import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CampusWorld from '../features/character-controller/CampusWorld.jsx';
import { CAMPUS_PORTALS } from '../features/character-controller/campusPortals.js';
import './CampusWorldPage.css';

export default function CampusWorldPage() {
  const navigate = useNavigate();
  const [activePortalId, setActivePortalId] = useState(null);
  const activePortal = CAMPUS_PORTALS.find((portal) => portal.id === activePortalId);

  return (
    <main className="campus-world-page">
      <div className="campus-world-scene">
        <CampusWorld navigate={navigate} onActivePortalChange={setActivePortalId} />
      </div>

      <header className="campus-world-topbar">
        <div className="campus-world-brand">
          <span className="campus-world-brand-mark">C</span>
          <div>
            <strong>CampusFind</strong>
            <span>3D campus preview</span>
          </div>
        </div>
        <Link to="/" className="campus-world-exit">Exit 3D preview</Link>
      </header>

      <section className="campus-world-help" aria-label="Movement instructions">
        <strong>Explore CampusFind</strong>
        <span>WASD / arrow keys to move · Space to jump · Shift to sprint</span>
        <span>Right-drag to orbit · Scroll to zoom · Walk up to a portal and press E</span>
      </section>

      <div className={`campus-world-status ${activePortal ? 'is-active' : ''}`} role="status" aria-live="polite">
        {activePortal
          ? <>Near <strong>{activePortal.label}</strong> — press E or click its portal to open.</>
          : 'Walk toward one of the four glowing portals to explore a CampusFind page.'}
      </div>
    </main>
  );
}
