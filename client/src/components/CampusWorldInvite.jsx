import React from 'react';
import { Link } from 'react-router-dom';
import './CampusWorldInvite.css';

export default function CampusWorldInvite() {
  return (
    <section className="campus-world-invite" aria-label="Explore the 3D campus preview">
      <div className="campus-world-invite-copy">
        <span>EXPERIMENTAL PREVIEW</span>
        <strong>Explore CampusFind in 3D</strong>
        <small>Walk around the campus and open Lost &amp; Found pages through interactive portals.</small>
      </div>
      <Link to="/campus-world" className="campus-world-invite-link">
        Enter 3D campus <span aria-hidden="true">↗</span>
      </Link>
    </section>
  );
}
