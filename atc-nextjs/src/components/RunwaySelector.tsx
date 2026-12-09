'use client';

import { useState } from 'react';
import { CheckIcon, CloseIcon } from './Icons';

const RUNWAY_OPTIONS = [
  { id: '23',  heading: '230°', note: 'Preferred · into prevailing wind' },
  { id: '05',  heading: '050°' },
  { id: '24R', heading: '240°' },
  { id: '06L', heading: '060°' },
  { id: '24L', heading: '240°' },
  { id: '06R', heading: '060°' },
  { id: '33R', heading: '330°' },
  { id: '15L', heading: '150°' },
  { id: '33L', heading: '330°' },
  { id: '15R', heading: '150°' },
];

interface RunwaySelectorProps {
  onSelectRunway: (runway: string) => void;
  onCancel?: () => void;
}

export default function RunwaySelector({ onSelectRunway, onCancel }: RunwaySelectorProps) {
  const [selected, setSelected] = useState('23');
  const [loading, setLoading] = useState(false);

  const handleStart = async () => {
    setLoading(true);
    try {
      await fetch('/api/runway', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runway: selected }),
      });
    } catch (e) {
      console.warn('Could not persist active runway (Redis may be unavailable):', e);
    }
    onSelectRunway(selected);
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rwy-title" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">CYYZ · Toronto Pearson</div>
            <h2 id="rwy-title" className="modal-title">Choose arrival runway</h2>
            <p className="modal-subtitle">
              Arrivals will intercept the ILS for this runway and fly a stabilized final approach.
            </p>
          </div>
          {onCancel && (
            <button className="modal-close" onClick={onCancel} aria-label="Close">
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        <div className="modal-body">
          <div className="list-group" role="radiogroup">
            {RUNWAY_OPTIONS.map((rwy) => (
              <label key={rwy.id} className={`list-row ${selected === rwy.id ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="runway"
                  value={rwy.id}
                  checked={selected === rwy.id}
                  onChange={() => setSelected(rwy.id)}
                />
                <span className="row-title mono" style={{ width: 44 }}>{rwy.id}</span>
                <span className="row-detail">
                  Heading {rwy.heading}
                  {rwy.note && <> · <span className="text-green">{rwy.note}</span></>}
                </span>
                <CheckIcon className="row-check" size={16} />
              </label>
            ))}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary btn-lg btn-block" onClick={handleStart} disabled={loading}>
            {loading ? 'Starting…' : `Start with Runway ${selected}`}
          </button>
        </div>
      </div>
    </div>
  );
}
