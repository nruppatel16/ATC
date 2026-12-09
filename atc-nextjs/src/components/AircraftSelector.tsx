'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './Icons';

interface AircraftSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onAircraftGenerated: (aircraft: any) => void;
}

interface AircraftType {
  icao_type: string;
  wake: string;
  engines: {
    count: number;
    type: string;
  };
  mtow_kg: number;
  cruise_speed_kts: number;
  notes?: any;
}

interface Airline {
  name: string;
  icao: string;
  iata: string;
}

export default function AircraftSelector({ isOpen, onClose, onAircraftGenerated }: AircraftSelectorProps) {
  const [aircraftData, setAircraftData] = useState<{ aircraftTypes: AircraftType[], airlines: Airline[] } | null>(null);
  const [selectedAircraft, setSelectedAircraft] = useState<string>('');
  const [selectedAirline, setSelectedAirline] = useState<string>('');
  const [aircraftSearch, setAircraftSearch] = useState<string>('');
  const [airlineSearch, setAirlineSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [showAircraftList, setShowAircraftList] = useState<boolean>(false);
  const [showAirlineList, setShowAirlineList] = useState<boolean>(false);
  
  const aircraftRef = useRef<HTMLDivElement>(null);
  const airlineRef = useRef<HTMLDivElement>(null);

  // Load aircraft data when component opens
  useEffect(() => {
    if (isOpen && !aircraftData) {
      loadAircraftData();
    }
  }, [isOpen]);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (aircraftRef.current && !aircraftRef.current.contains(event.target as Node)) {
        setShowAircraftList(false);
      }
      if (airlineRef.current && !airlineRef.current.contains(event.target as Node)) {
        setShowAirlineList(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadAircraftData = async () => {
    try {
      const response = await fetch('/api/aircraft/types');
      if (!response.ok) {
        throw new Error('Failed to load aircraft data');
      }
      const data = await response.json();
      setAircraftData(data);
    } catch (err) {
      setError('Failed to load aircraft data');
      console.error(err);
    }
  };

  const handleGenerate = async () => {
    if (!selectedAircraft || !selectedAirline) {
      setError('Please select both aircraft type and airline');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/aircraft/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          aircraftType: selectedAircraft,
          airline: selectedAirline,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to generate aircraft');
      }

      const result = await response.json();
      onAircraftGenerated(result);
      onClose();
      
      // Reset form
      setSelectedAircraft('');
      setSelectedAirline('');
      setAircraftSearch('');
      setAirlineSearch('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate aircraft');
    } finally {
      setLoading(false);
    }
  };

  const filteredAircraftTypes = aircraftData?.aircraftTypes.filter(aircraft =>
    aircraftSearch === '' || aircraft.icao_type.toLowerCase().includes(aircraftSearch.toLowerCase())
  ) || [];

  // Debug logging
  if (aircraftSearch && filteredAircraftTypes.length === 0) {
    console.log('Search term:', aircraftSearch);
    console.log('Available aircraft:', aircraftData?.aircraftTypes.map(a => a.icao_type));
  }

  const filteredAirlines = aircraftData?.airlines.filter(airline =>
    airlineSearch === '' || 
    airline.name.toLowerCase().includes(airlineSearch.toLowerCase()) ||
    airline.icao.toLowerCase().includes(airlineSearch.toLowerCase())
  ) || [];

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="gen-title" style={{ maxWidth: 420, overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">New arrival</div>
            <h2 id="gen-title" className="modal-title">Generate aircraft</h2>
            <p className="modal-subtitle">Spawns an inbound flight at the edge of the CYYZ terminal area.</p>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            <CloseIcon size={14} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14, overflow: 'visible' }}>
          {error && <div className="notice">{error}</div>}

          <div className="field" ref={aircraftRef}>
            <label className="field-label">Aircraft type</label>
            <input
              type="text"
              className="input"
              placeholder="Search by ICAO type, e.g. A320"
              value={aircraftSearch}
              onChange={(e) => {
                setAircraftSearch(e.target.value);
                setShowAircraftList(true);
              }}
              onFocus={() => setShowAircraftList(true)}
            />
            {showAircraftList && (
              <div className="popover-list">
                {filteredAircraftTypes.length === 0 ? (
                  <div className="popover-empty">
                    No aircraft found. Available: A318, A319, A320, A321, A332, A333, A343, A346, A35K, A359, BE58
                  </div>
                ) : (
                  filteredAircraftTypes.map((aircraft) => (
                    <div
                      key={aircraft.icao_type}
                      className="popover-item"
                      onClick={() => {
                        setSelectedAircraft(aircraft.icao_type);
                        setAircraftSearch(aircraft.icao_type);
                        setShowAircraftList(false);
                      }}
                    >
                      <div className="popover-title mono">{aircraft.icao_type}</div>
                      <div className="popover-detail">
                        {aircraft.engines.count} × {aircraft.engines.type} · Wake {aircraft.wake}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="field" ref={airlineRef}>
            <label className="field-label">Airline</label>
            <input
              type="text"
              className="input"
              placeholder="Search by name or ICAO code"
              value={airlineSearch}
              onChange={(e) => {
                setAirlineSearch(e.target.value);
                setShowAirlineList(true);
              }}
              onFocus={() => setShowAirlineList(true)}
            />
            {showAirlineList && (
              <div className="popover-list">
                {filteredAirlines.length === 0 ? (
                  <div className="popover-empty">No airlines found. Try searching by name or ICAO code.</div>
                ) : (
                  filteredAirlines.map((airline, index) => (
                    <div
                      key={`${airline.icao}-${airline.name}-${index}`}
                      className="popover-item"
                      onClick={() => {
                        setSelectedAirline(`${airline.icao}-${airline.name}`);
                        setAirlineSearch(`${airline.icao}-${airline.name}`);
                        setShowAirlineList(false);
                      }}
                    >
                      <div className="popover-title">{airline.name}</div>
                      <div className="popover-detail mono">{airline.icao}</div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={handleGenerate}
            disabled={!selectedAircraft || !selectedAirline || loading}
          >
            {loading ? 'Generating…' : 'Generate'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
