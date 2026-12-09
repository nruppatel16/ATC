'use client';

import { useState, useEffect } from 'react';
import { LLMClearance } from '@/types/atc';

interface ControlPanelsProps {
  emergencyCoord: boolean;
}

interface LiveAircraft {
  id: number;
  callsign: string;
  registration?: string;
  aircraft_type?: { icao_type: string };
  airline?: { icao: string };
  position?: { altitude_ft?: number; speed_kts?: number };
  phase?: string;
  distance_to_airport_nm?: number;
  status?: string;
}

export default function ControlPanels({ emergencyCoord }: ControlPanelsProps) {
  const [clearances, setClearances] = useState<LLMClearance[]>([]);
  const [liveAircraft, setLiveAircraft] = useState<LiveAircraft[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchClearances = async () => {
      try {
        const response = await fetch('/api/clearances?limit=10&status=ACTIVE');
        const data = await response.json();
        if (data.success) {
          setClearances(data.clearances || []);
        }
      } catch (error) {
        console.error('Error fetching clearances:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchClearances();
    const interval = setInterval(fetchClearances, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const fetchAircraft = async () => {
      try {
        const r = await fetch('/api/aircraft?limit=20');
        const d = await r.json();
        if (d.aircraft) setLiveAircraft(d.aircraft.slice(0, 10));
      } catch {}
    };
    fetchAircraft();
    const interval = setInterval(fetchAircraft, 2000);
    return () => clearInterval(interval);
  }, []);

  const formatClearance = (clearance: LLMClearance) => {
    const { callsign, clearance_type, instructions, validated, issued_by } = clearance;
    const inst = instructions || {};
    
    let text = '';
    if (issued_by === 'AIR_LLM') {
      // Air clearances
      if (inst.target_altitude_ft) text += `ALT ${inst.target_altitude_ft}ft `;
      if (inst.target_speed_kts) text += `SPD ${inst.target_speed_kts}kts `;
      if (inst.target_heading_deg) text += `HDG ${inst.target_heading_deg}° `;
      if (inst.runway) text += `RWY ${inst.runway}`;
    } else {
      // Ground clearances
      if (inst.assigned_gate) text += `GATE ${inst.assigned_gate} `;
      if (inst.taxi_route && inst.taxi_route.length > 0) {
        text += `TAXI ${inst.taxi_route.join('-')}`;
      }
      if (inst.runway) text += `RWY ${inst.runway}`;
    }
    
    return {
      callsign,
      type: clearance_type,
      text: text.trim() || clearance_type,
      validated: validated !== false,
      issued_by
    };
  };

  const airClearances = clearances.filter(c => c.issued_by === 'AIR_LLM').slice(0, 5);
  const groundClearances = clearances.filter(c => c.issued_by === 'GROUND_LLM').slice(0, 5);

  const renderClearances = (list: LLMClearance[], emptyText: string) => {
    if (loading) return <div className="empty-inline">Loading…</div>;
    if (list.length === 0) return <div className="empty-inline">{emptyText}</div>;
    return (
      <div className="clearance-list">
        {list.map((clearance) => {
          const formatted = formatClearance(clearance);
          return (
            <div key={clearance.id} className="clearance">
              <div className="clearance-head">
                <span className="clearance-callsign">{formatted.callsign}</span>
                {formatted.validated
                  ? <span className="badge">{formatted.type}</span>
                  : <span className="badge orange">Not validated</span>}
              </div>
              <div className="clearance-text">{formatted.text}</div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="control-panels">
      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Flight Strips</span>
          <span className="panel-count">{liveAircraft.length}</span>
        </div>
        <div className="strip-container">
          {liveAircraft.length === 0 ? (
            <div className="empty-inline">No active aircraft</div>
          ) : liveAircraft.map((ac) => {
            const alt = ac.position?.altitude_ft;
            const fl = alt ? `FL${Math.round(alt / 100)}` : 'N/A';
            const dist = ac.distance_to_airport_nm ? `${Number(ac.distance_to_airport_nm).toFixed(0)} NM` : '';
            const phase = ac.phase || 'CRUISE';
            return (
              <div key={ac.id} className={`flight-strip ${ac.status === 'active' ? 'active' : ''}`}>
                <span className="strip-callsign">{ac.callsign}</span>
                <span className="strip-meta">{ac.aircraft_type?.icao_type || ''} {ac.airline?.icao || ''}</span>
                <span className="strip-phase">{phase}</span>
                <span className="strip-data">{fl}{dist && ` · ${dist}`}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Air Clearances</span>
          <span className="badge blue">LLM</span>
        </div>
        {renderClearances(airClearances, 'No active air clearances')}
      </div>

      <div className="panel">
        <div className="panel-header">
          <span className="panel-title">Ground Clearances</span>
          <span className="badge teal">LLM</span>
        </div>
        {renderClearances(groundClearances, 'No active ground clearances')}
        {emergencyCoord && (
          <div className="notice" style={{ marginTop: 10 }}>Emergency · priority handling active</div>
        )}
      </div>
    </div>
  );
}
