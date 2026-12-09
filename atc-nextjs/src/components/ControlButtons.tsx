'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import AircraftSelector from './AircraftSelector';
import { AlertIcon, PlayIcon, PlusIcon } from './Icons';

interface ControlButtonsProps {
  systemActive?: boolean;
  onStartSystem: () => void;
  onAddAircraft: () => void;
  onSimulateEmergency: () => void;
}

export default function ControlButtons({ systemActive, onStartSystem, onAddAircraft, onSimulateEmergency }: ControlButtonsProps) {
  const [showAircraftSelector, setShowAircraftSelector] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);

  useEffect(() => {
    fetch('/api/speed').then(r => r.json()).then(d => setSpeedMultiplier(d.multiplier || 1)).catch(() => {});
  }, []);

  const setSpeed = async (m: number) => {
    await fetch('/api/speed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ multiplier: m }) });
    setSpeedMultiplier(m);
  };

  const handleAircraftGenerated = (aircraft: any) => {
    console.log('New aircraft generated:', aircraft);
    // Here you can add the aircraft to the system or handle it as needed
    setShowAircraftSelector(false);
  };

  return (
    <>
      <button className="btn btn-primary" onClick={onStartSystem}>
        <PlayIcon size={12} />
        {systemActive ? 'Change Runway' : 'Start Simulation'}
      </button>
      <button className="btn" onClick={() => setShowAircraftSelector(true)}>
        <PlusIcon size={14} />
        Aircraft
      </button>
      <button className="btn btn-danger" onClick={onSimulateEmergency} title="Simulate emergency">
        <AlertIcon size={14} />
        Emergency
      </button>

      <div className="toolbar-sep" />

      <span className="toolbar-label">Speed</span>
      <div className="segmented" role="group" aria-label="Simulation speed">
        {([1, 2, 4, 8] as const).map(m => (
          <button
            key={m}
            className={speedMultiplier === m ? 'active' : ''}
            onClick={() => setSpeed(m)}
          >
            {m}×
          </button>
        ))}
      </div>

      <div className="toolbar-sep" />

      <nav className="nav-links">
        <Link href="/ground" className="btn btn-plain">Ground</Link>
        <Link href="/engine-ops" className="btn btn-plain">Engine</Link>
        <Link href="/logs" className="btn btn-plain">Logs</Link>
      </nav>

      <AircraftSelector
        isOpen={showAircraftSelector}
        onClose={() => setShowAircraftSelector(false)}
        onAircraftGenerated={handleAircraftGenerated}
      />
    </>
  );
}
