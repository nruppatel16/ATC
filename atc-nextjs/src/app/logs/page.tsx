'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ChevronLeftIcon, SpeakerIcon, TrashIcon } from '@/components/Icons';
import { AtcLogEntry, LogDirection } from '@/types/atc';

// Direction badge component
function DirBadge({ d }: { d: LogDirection }) {
  const map: Record<LogDirection, { label: string; tone: string }> = {
    TX:   { label: 'TX',    tone: 'green' },
    RX:   { label: 'RX',    tone: 'blue' },
    CPDLC:{ label: 'CPDLC', tone: 'purple' },
    XFER: { label: 'XFER',  tone: 'indigo' },
    SYS:  { label: 'SYS',   tone: '' },
  };
  const { label, tone } = map[d];
  return <span className={`badge ${tone}`}>{label}</span>;
}

// Event interface for SSE
interface SSEEvent {
  type: 'initial' | 'realtime' | 'initial_complete' | 'error';
  event?: any;
  count?: number;
  message?: string;
}

export default function Logs() {
  const [logs, setLogs] = useState<AtcLogEntry[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilters, setActiveFilters] = useState<Set<LogDirection>>(new Set(['TX', 'RX', 'CPDLC', 'XFER', 'SYS']));
  const [arrivalFilter, setArrivalFilter] = useState<'all' | 'arrival' | 'departure'>('all');
  const [sectorFilter, setSectorFilter] = useState<Set<string>>(new Set(['TWR', 'GND', 'APP', 'CTR']));
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string>('');
  const eventSourceRef = useRef<EventSource | null>(null);
  
  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      // Filter by direction
      if (!activeFilters.has(log.direction)) return false;
      
      // Filter by arrival/departure
      if (arrivalFilter !== 'all') {
        if (arrivalFilter === 'arrival' && log.arrival !== true) return false;
        if (arrivalFilter === 'departure' && log.arrival !== false) return false;
      }
      
      // Filter by sector
      if (log.sector && !sectorFilter.has(log.sector)) return false;
      
      // Filter by search term
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        return (
          log.callsign?.toLowerCase().includes(searchLower) ||
          log.summary.toLowerCase().includes(searchLower) ||
          log.transcript?.toLowerCase().includes(searchLower)
        );
      }
      
      return true;
    });
  }, [logs, searchTerm, activeFilters, arrivalFilter, sectorFilter]);

  // Convert database event to AtcLogEntry
  const convertEventToLog = (event: any): AtcLogEntry => {
    return {
      id: event.id.toString(),
      ts: event.timestamp,
      callsign: event.aircraft?.callsign || event.callsign,
      sector: event.sector,
      frequency: event.frequency,
      direction: event.direction || 'SYS',
      summary: event.message,
      arrival: event.details?.arrival,
      flight: event.aircraft ? {
        type: event.aircraft.aircraft_type?.icao_type,
        from: event.details?.from,
        to: event.details?.to,
        squawk: event.aircraft.squawk_code
      } : undefined,
      audioUrl: event.details?.audioUrl,
      transcript: event.details?.transcript,
      handoffFrom: event.details?.handoffFrom,
      handoffTo: event.details?.handoffTo
    };
  };

  // Load initial events and setup SSE
  useEffect(() => {
    const loadInitialEvents = async () => {
      try {
        setLoading(true);
        setError('');
        
        // Build query parameters
        const params = new URLSearchParams();
        params.set('limit', '100');
        if (activeFilters.size < 5) {
          // If not all directions are selected, we'd need to filter on the server
          // For now, we'll load all and filter client-side
        }
        
        const response = await fetch(`/api/events?${params.toString()}`);
        if (!response.ok) {
          throw new Error('Failed to load events');
        }
        
        const data = await response.json();
        if (data.success) {
          const convertedLogs = data.events.map(convertEventToLog);
          setLogs(convertedLogs);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load events');
        console.error('Error loading initial events:', err);
      } finally {
        setLoading(false);
      }
    };

    loadInitialEvents();
  }, []);

  // Setup SSE connection
  useEffect(() => {
    const setupSSE = () => {
      try {
        // Build SSE URL with filters
        const params = new URLSearchParams();
        params.set('limit', '50');
        
        const eventSource = new EventSource(`/api/events/stream?${params.toString()}`);
        eventSourceRef.current = eventSource;
        
        eventSource.onopen = () => {
          setConnected(true);
          setError('');
        };
        
        eventSource.onmessage = (event) => {
          try {
            const data: SSEEvent = JSON.parse(event.data);
            
            if (data.type === 'initial') {
              // Add initial event
              const log = convertEventToLog(data.event);
              setLogs(prev => [log, ...prev]);
            } else if (data.type === 'realtime') {
              // Add real-time event
              const log = convertEventToLog(data.event);
              setLogs(prev => [log, ...prev]);
            } else if (data.type === 'initial_complete') {
              console.log(`Loaded ${data.count} initial events`);
            } else if (data.type === 'error') {
              setError(data.message || 'SSE error');
            }
          } catch (err) {
            console.error('Error parsing SSE event:', err);
          }
        };
        
        eventSource.onerror = (err) => {
          console.error('SSE error:', err);
          setConnected(false);
          setError('Connection lost');
          
          // Attempt to reconnect after 5 seconds
          setTimeout(() => {
            if (eventSourceRef.current) {
              eventSourceRef.current.close();
            }
            setupSSE();
          }, 5000);
        };
        
      } catch (err) {
        console.error('Error setting up SSE:', err);
        setError('Failed to connect to real-time stream');
      }
    };

    setupSSE();

    // Cleanup on unmount
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, []);

  const handleGenerateMock = () => {
    // This is now handled by the real API, but we can keep it for testing
    console.log('Mock generation is now handled by the real API');
  };

  const handleClearAllAircraft = async () => {
    if (!confirm('Are you sure you want to clear all aircraft and events? This action cannot be undone.')) {
      return;
    }

    try {
      setLoading(true);
      
      // Clear all aircraft instances
      const aircraftResponse = await fetch('/api/aircraft/clear', {
        method: 'DELETE'
      });
      
      if (!aircraftResponse.ok) {
        throw new Error('Failed to clear aircraft');
      }
      
      // Clear all events
      const eventsResponse = await fetch('/api/events', {
        method: 'DELETE'
      });
      
      if (!eventsResponse.ok) {
        throw new Error('Failed to clear events');
      }
      
      // Clear local state
      setLogs([]);
      setError('');
      
      console.log('All aircraft and events cleared successfully');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear data');
      console.error('Error clearing data:', err);
    } finally {
      setLoading(false);
    }
  };
  
  const toggleFilter = (direction: LogDirection) => {
    const newFilters = new Set(activeFilters);
    if (newFilters.has(direction)) {
      newFilters.delete(direction);
    } else {
      newFilters.add(direction);
    }
    setActiveFilters(newFilters);
  };
  
  const formatTime = (ts: string) => {
    return new Date(ts).toLocaleTimeString('en-US', {
      hour12: false,
      timeZone: 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };
  
  const formatMessage = (log: AtcLogEntry) => {
    let message = log.summary;
    
    // Apply arrival/departure styling
    if (log.arrival === true) {
      message = message.replace(/ARRIVAL:/, '<span class="hl-arr">ARRIVAL:</span>');
      // Highlight callsign and aircraft type with red glow
      const callsignMatch = log.callsign;
      if (callsignMatch) {
        message = message.replace(
          new RegExp(`(${callsignMatch})\\s*\\(([^)]+)\\)`, 'g'),
          '<span class="hl-arr">$1 ($2)</span>'
        );
      }
    } else if (log.arrival === false) {
      message = message.replace(/DEPARTURE:/, '<span class="hl-dep">DEPARTURE:</span>');
      // Highlight callsign and aircraft type with green glow
      const callsignMatch = log.callsign;
      if (callsignMatch) {
        message = message.replace(
          new RegExp(`(${callsignMatch})\\s*\\(([^)]+)\\)`, 'g'),
          '<span class="hl-dep">$1 ($2)</span>'
        );
      }
    }
    
    return message;
  };
  
  const toggleSector = (sector: string) => {
    const newSectors = new Set(sectorFilter);
    if (newSectors.has(sector)) {
      newSectors.delete(sector);
    } else {
      newSectors.add(sector);
    }
    setSectorFilter(newSectors);
  };

  const liveDot = loading ? 'connecting' : connected ? 'live' : 'offline';
  const liveLabel = loading ? 'Loading…' : connected ? 'Live' : 'Disconnected';

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-header-left">
          <Link href="/" className="back-link"><ChevronLeftIcon size={18} />Operations</Link>
        </div>
        <div className="page-title">Communication Logs</div>
        <div className="page-header-right">
          <span className="status-indicator"><span className={`status-dot ${liveDot}`} />{liveLabel}</span>
        </div>
      </header>

      <div className="page-body">
        <div className="page-container">
          <div className="page-hero">
            <div>
              <h1>Logs</h1>
              <p>{filteredLogs.length} of {logs.length} events · times in UTC</p>
            </div>
            <div className="toolbar-row">
              {error && <div className="notice">{error}</div>}
              <button className="btn btn-plain" onClick={handleGenerateMock}>Generate Mock Logs</button>
              <button className="btn btn-danger" onClick={handleClearAllAircraft} disabled={loading}>
                <TrashIcon size={14} />
                {loading ? 'Clearing…' : 'Clear All Aircraft'}
              </button>
            </div>
          </div>

          <div className="toolbar-row">
            <div className="search-field" style={{ width: 260 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input
                type="text"
                className="input"
                placeholder="Search callsign or transcript"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="segmented" role="group" aria-label="Flight type">
              {(['all', 'arrival', 'departure'] as const).map(type => (
                <button key={type} className={arrivalFilter === type ? 'active' : ''} onClick={() => setArrivalFilter(type)}>
                  {type === 'all' ? 'All' : type === 'arrival' ? 'Arrivals' : 'Departures'}
                </button>
              ))}
            </div>

            <div className="toolbar-sep" />

            {(['TX', 'RX', 'CPDLC', 'XFER', 'SYS'] as LogDirection[]).map(direction => (
              <button key={direction} className={`chip ${activeFilters.has(direction) ? 'active' : ''}`} onClick={() => toggleFilter(direction)}>
                {direction}
              </button>
            ))}

            <div className="toolbar-sep" />

            {(['TWR', 'GND', 'APP', 'CTR']).map(sector => (
              <button key={sector} className={`chip ${sectorFilter.has(sector) ? 'active' : ''}`} onClick={() => toggleSector(sector)}>
                {sector}
              </button>
            ))}
          </div>

          <div className="table-card">
            {filteredLogs.length === 0 ? (
              <div className="empty">
                {loading && <div className="spinner" />}
                <h3>{loading ? 'Loading events…' : 'No events yet'}</h3>
                <p>
                  {loading
                    ? 'Connecting to real-time event stream…'
                    : connected
                      ? 'Waiting for events to appear…'
                      : 'Unable to connect to event stream'}
                </p>
                {!connected && !loading && (
                  <div className="notice" style={{ marginTop: 8 }}>Check database and Redis connections</div>
                )}
              </div>
            ) : (
              <div className="table-scroll" style={{ maxHeight: 'calc(100vh - 260px)' }}>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Dir</th>
                      <th>Sector / Freq</th>
                      <th>Callsign</th>
                      <th>Message</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((log, index) => (
                      <tr key={`${log.id}-${log.ts}-${index}`}>
                        <td className="cell-mono subtle">{formatTime(log.ts)}</td>
                        <td><DirBadge d={log.direction} /></td>
                        <td className="cell-mono muted">{log.sector}/{log.frequency}</td>
                        <td className="cell-mono cell-primary">{log.callsign}</td>
                        <td className="cell-wrap log-msg">
                          <span dangerouslySetInnerHTML={{ __html: formatMessage(log) }} />
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {log.audioUrl && (
                            <button
                              className="btn btn-sm btn-plain btn-icon"
                              onClick={() => {
                                const audio = new Audio(log.audioUrl);
                                audio.play().catch(console.error);
                              }}
                              title="Play audio"
                              aria-label="Play audio"
                            >
                              <SpeakerIcon size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
