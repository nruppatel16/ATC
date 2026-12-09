'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { AircraftInstance } from '@/types/atc';
import { calculateSector } from '@/utils/geoUtils';
import { ChevronLeftIcon, RefreshIcon, TrashIcon } from '@/components/Icons';

interface EngineOpsAircraft extends AircraftInstance {
  sector?: string;
  distance_to_airport_nm?: number;
  vertical_speed_fpm?: number;
  last_event_fired?: string;
  controller?: string;
  phase?: string;
}

export default function EngineOpsPage() {
  const [aircraft, setAircraft] = useState<EngineOpsAircraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [sectorFilter, setSectorFilter] = useState<string>('ENTRY');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  // Use the logic-based sector calculation from geoUtils
  const getSectorFromDistance = (distance: number | string | undefined): string => {
    if (!distance) return 'UNKNOWN';
    const dist = typeof distance === 'string' ? parseFloat(distance) : distance;
    if (isNaN(dist)) return 'UNKNOWN';
    return calculateSector(dist);
  };

  // Fetch aircraft data
  const fetchAircraft = async () => {
    try {
      const response = await fetch('/api/aircraft');
      if (!response.ok) {
        throw new Error('Failed to fetch aircraft data');
      }
      const data = await response.json();
      
      // Add computed sector based on distance using logic-based calculation
      const aircraftWithSectors = data.aircraft.map((ac: EngineOpsAircraft) => ({
        ...ac,
        sector: ac.sector || getSectorFromDistance(ac.distance_to_airport_nm)
      }));
      
      // Filter by sector if specified
      const filteredAircraft = sectorFilter === 'ALL' 
        ? aircraftWithSectors 
        : aircraftWithSectors.filter((ac: EngineOpsAircraft) => ac.sector === sectorFilter);
      
      setAircraft(filteredAircraft);
      setLastUpdate(new Date());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch aircraft');
    } finally {
      setLoading(false);
    }
  };

  const deleteAircraft = async (id: number) => {
    setDeleting(id);
    try {
      await fetch(`/api/aircraft/${id}`, { method: 'DELETE' });
      await fetchAircraft();
    } catch (err) {
      console.error('Error deleting aircraft:', err);
    } finally {
      setDeleting(null);
    }
  };

  const clearAllAircraft = async () => {
    if (!confirm('Delete ALL aircraft? This cannot be undone.')) return;
    setClearingAll(true);
    try {
      await fetch('/api/aircraft/clear', { method: 'DELETE' });
      await fetchAircraft();
    } catch (err) {
      console.error('Error clearing aircraft:', err);
    } finally {
      setClearingAll(false);
    }
  };

  // Set up real-time updates
  useEffect(() => {
    if (!autoRefresh) return;

    // Initial fetch
    fetchAircraft();

    // Set up interval for updates
    const interval = setInterval(fetchAircraft, 1000); // Update every second

    // Set up SSE for real-time updates
    const eventSource = new EventSource('/api/events/stream');
    
    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'aircraft.position_updated' || data.type === 'aircraft.created') {
          fetchAircraft(); // Refresh data when aircraft position updates
        }
      } catch (err) {
        console.error('Error parsing SSE data:', err);
      }
    };

    eventSource.onerror = (err) => {
      console.error('SSE connection error:', err);
    };

    return () => {
      clearInterval(interval);
      eventSource.close();
    };
  }, [autoRefresh, sectorFilter]);

  // Format distance for display
  const formatDistance = (distance: number | string | undefined) => {
    if (distance === undefined || distance === null) return 'N/A';
    const dist = typeof distance === 'string' ? parseFloat(distance) : distance;
    if (isNaN(dist)) return 'N/A';
    return `${dist.toFixed(1)} NM`;
  };

  // Format altitude for display
  const formatAltitude = (altitude: number | string | undefined) => {
    if (altitude === undefined || altitude === null) return 'N/A';
    const alt = typeof altitude === 'string' ? parseFloat(altitude) : altitude;
    if (isNaN(alt)) return 'N/A';
    return `FL${Math.round(alt / 100)}`;
  };

  // Format speed for display
  const formatSpeed = (speed: number | string | undefined) => {
    if (speed === undefined || speed === null) return 'N/A';
    const spd = typeof speed === 'string' ? parseFloat(speed) : speed;
    if (isNaN(spd)) return 'N/A';
    return `${spd.toFixed(0)} kts`;
  };

  // Format heading for display
  const formatHeading = (heading: number | string | undefined) => {
    if (heading === undefined || heading === null) return 'N/A';
    const hdg = typeof heading === 'string' ? parseFloat(heading) : heading;
    if (isNaN(hdg)) return 'N/A';
    return `${hdg.toFixed(0)}°`;
  };

  // Format vertical speed for display
  const formatVerticalSpeed = (vSpeed: number | string | undefined) => {
    if (vSpeed === undefined || vSpeed === null) return 'N/A';
    const vs = typeof vSpeed === 'string' ? parseFloat(vSpeed) : vSpeed;
    if (isNaN(vs)) return 'N/A';
    const sign = vs >= 0 ? '+' : '';
    return `${sign}${vs.toFixed(0)} fpm`;
  };

  const SECTORS = [
    { id: 'ENTRY', color: 'var(--blue)', range: '30–60 NM', alt: 'FL200–FL600' },
    { id: 'ENROUTE', color: 'var(--green)', range: '10–30 NM', alt: 'FL180–FL350', ops: ['Descent', '280–320 kts', '−2000 fpm'] },
    { id: 'APPROACH', color: 'var(--orange)', range: '3–10 NM', alt: 'SFC–FL180', ops: ['Sequencing', '180–220 kts', 'Stabilize 3000 ft'] },
    { id: 'RUNWAY', color: 'var(--red)', range: '0–3 NM', alt: 'SFC–3000 ft', ops: ['Final approach', '140–170 kts', 'Glideslope 3.0°'] },
  ];
  const ENTRY_FIXES = ['BOXUM', 'DUVOS', 'NUBER', 'KEDMA', 'PILMU', 'VERKO', 'IMEBA', 'RAGID'];

  // Get sector color
  const getSectorColor = (sector: string | undefined) => {
    switch (sector) {
      case 'ENTRY': return 'blue';
      case 'ENROUTE': return 'green';
      case 'APPROACH': return 'orange';
      case 'RUNWAY': return 'red';
      default: return '';
    }
  };

  // Get phase color
  const getPhaseColor = (phase: string | undefined) => {
    switch (phase) {
      case 'CRUISE': return 'teal';
      case 'DESCENT': return 'yellow';
      case 'APPROACH': return 'orange';
      case 'FINAL': return 'red';
      case 'TOUCHDOWN': return 'green';
      default: return '';
    }
  };

  const sectorLabel = sectorFilter === 'ALL' ? 'all sectors' : sectorFilter.toLowerCase();

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header-left">
          <Link href="/" className="back-link"><ChevronLeftIcon size={18} />Operations</Link>
        </div>
        <div className="page-title">Engine Ops</div>
        <div className="page-header-right">
          <label className="switch">
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
            Live
          </label>
          <button className="btn btn-sm" onClick={fetchAircraft} disabled={loading}>
            <RefreshIcon size={13} />
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      <div className="page-body">
        <div className="page-container">
          <div className="page-hero">
            <div>
              <h1>Live aircraft</h1>
              <p>
                {aircraft.length} aircraft in {sectorLabel}
                {lastUpdate && <span className="subtle"> · updated {lastUpdate.toLocaleTimeString()}</span>}
              </p>
            </div>
            <div className="toolbar-row">
              {error && <div className="notice">{error}</div>}
              <select className="select" value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)}>
                <option value="ENTRY">Entry (30–60 NM)</option>
                <option value="ENROUTE">En-route (10–30 NM)</option>
                <option value="APPROACH">Approach (3–10 NM)</option>
                <option value="RUNWAY">Runway (0–3 NM)</option>
                <option value="ALL">All sectors</option>
              </select>
              <button className="btn btn-danger" onClick={clearAllAircraft} disabled={clearingAll}>
                <TrashIcon size={14} />
                {clearingAll ? 'Clearing…' : 'Delete All'}
              </button>
            </div>
          </div>

          <div className="sector-grid">
            {SECTORS.map((sec) => (
              <button
                key={sec.id}
                className={`sector-tile ${sectorFilter === sec.id ? 'active' : ''}`}
                style={{ ['--tile-color' as any]: sec.color }}
                onClick={() => setSectorFilter(sectorFilter === sec.id ? 'ALL' : sec.id)}
              >
                <div className="sector-tile-head">
                  <span className="sector-tile-name"><i />{sec.id.charAt(0) + sec.id.slice(1).toLowerCase()}</span>
                  <span className="sector-tile-range">{sec.range}</span>
                </div>
                <div className="sector-tile-body">
                  <div>{sec.alt}</div>
                  {sec.ops ? (
                    <div className="subtle">{sec.ops.join(' · ')}</div>
                  ) : (
                    <div className="fixes">{ENTRY_FIXES.map((f) => <span key={f}>{f}</span>)}</div>
                  )}
                </div>
              </button>
            ))}
          </div>

          {loading && aircraft.length === 0 ? (
            <div className="table-card"><div className="empty"><div className="spinner" /><p>Loading aircraft data…</p></div></div>
          ) : aircraft.length === 0 ? (
            <div className="table-card">
              <div className="empty">
                <h3>No aircraft in {sectorLabel}</h3>
                <p>Generate aircraft from the operations toolbar to see them here.</p>
              </div>
            </div>
          ) : (
            <div className="table-card">
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Callsign</th>
                      <th>Aircraft</th>
                      <th>Airline</th>
                      <th>ICAO24</th>
                      <th>Position</th>
                      <th>Distance</th>
                      <th>Altitude</th>
                      <th>Speed</th>
                      <th>Heading</th>
                      <th>V/S</th>
                      <th>Sector</th>
                      <th>Phase</th>
                      <th>Controller</th>
                      <th>Targets</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {aircraft.map((ac) => (
                      <tr key={ac.id}>
                        <td className="cell-mono subtle">#{ac.id}</td>
                        <td>
                          <div className="cell-primary cell-mono">{ac.callsign}</div>
                          <div className="cell-secondary cell-mono">{ac.registration}</div>
                        </td>
                        <td>
                          <div className="cell-mono">{ac.aircraft_type?.icao_type || 'N/A'}</div>
                          <div className="cell-secondary">Wake {ac.aircraft_type?.wake || 'N/A'}</div>
                        </td>
                        <td>
                          <div>{ac.airline?.icao || 'N/A'}</div>
                          <div className="cell-secondary">{ac.airline?.name?.substring(0, 20) || 'N/A'}</div>
                        </td>
                        <td>
                          <div className="cell-mono">{ac.icao24}</div>
                          <div className="cell-secondary">Squawk {ac.squawk_code || 'N/A'}</div>
                        </td>
                        <td className="cell-mono muted">
                          <div>{ac.position?.lat?.toFixed(4) || 'N/A'}°N</div>
                          <div>{ac.position?.lon?.toFixed(4) || 'N/A'}°W</div>
                        </td>
                        <td className="cell-mono cell-primary">{formatDistance(ac.distance_to_airport_nm)}</td>
                        <td>
                          <div className="cell-mono cell-primary">{formatAltitude(ac.position?.altitude_ft)}</div>
                          <div className="cell-secondary cell-mono">{ac.position?.altitude_ft?.toFixed(0)} ft</div>
                        </td>
                        <td className="cell-mono">{formatSpeed(ac.position?.speed_kts)}</td>
                        <td className="cell-mono">{formatHeading(ac.position?.heading)}</td>
                        <td className={`cell-mono ${(ac.vertical_speed_fpm || 0) > 0 ? 'text-green' : (ac.vertical_speed_fpm || 0) < 0 ? 'text-red' : 'subtle'}`}>
                          {formatVerticalSpeed(ac.vertical_speed_fpm)}
                        </td>
                        <td><span className={`badge ${getSectorColor(ac.sector)}`}>{ac.sector || 'N/A'}</span></td>
                        <td><span className={`badge ${getPhaseColor(ac.phase)}`}>{ac.phase || 'N/A'}</span></td>
                        <td>
                          <div>{ac.controller || 'ENGINE'}</div>
                          <div className="cell-secondary">{ac.last_event_fired?.substring(0, 15) || 'None'}</div>
                        </td>
                        <td className="cell-mono muted" style={{ fontSize: 11 }}>
                          <div>ALT {ac.target_altitude_ft ? `${ac.target_altitude_ft} ft` : '—'}</div>
                          <div>SPD {ac.target_speed_kts ? `${ac.target_speed_kts} kts` : '—'}</div>
                          <div>HDG {ac.target_heading_deg ? `${ac.target_heading_deg}°` : '—'}</div>
                        </td>
                        <td>
                          <span className={`badge ${ac.status === 'active' ? 'green' : ''}`}>{ac.status || 'active'}</span>
                        </td>
                        <td>
                          <button
                            className="btn btn-sm btn-plain btn-icon"
                            onClick={() => deleteAircraft(ac.id)}
                            disabled={deleting === ac.id}
                            title="Delete aircraft"
                            aria-label={`Delete ${ac.callsign}`}
                          >
                            {deleting === ac.id ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} /> : <TrashIcon size={14} />}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="table-card-footer">
                <span>Showing {aircraft.length} aircraft</span>
                <span>Engine 1 Hz · real-time via SSE</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
