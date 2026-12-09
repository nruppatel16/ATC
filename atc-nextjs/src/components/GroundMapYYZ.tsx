'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, GeoJSON } from 'react-leaflet';
import L, { GeoJSON as LGeoJSON, Layer, PathOptions, LatLng } from 'leaflet';
import type { Feature, FeatureCollection, Geometry, GeoJsonObject } from 'geojson';
import 'leaflet/dist/leaflet.css';

// Fix for default markers in react-leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

import { calculateBoundsFromRunways } from '../utils/coordinateUtils';
import Link from 'next/link';
import { ChevronLeftIcon, MoonIcon, SunIcon } from './Icons';

type AnyFeat = Feature<Geometry, Record<string, any>>;
type FC = FeatureCollection<Geometry, Record<string, any>>;

const featureId = (f: AnyFeat) =>
  (f.properties?.id as string) ||
  (f.properties?.['@id'] as string) ||
  `${f.geometry?.type}-${Math.random().toString(36).slice(2)}`;

const tooltipHTML = (p: Record<string, any>) => {
  const rows = Object.entries(p)
    .filter(([k]) => !k.startsWith('@')) // hide internal keys
    .map(([k, v]) => `<tr><td>${k}</td><td>${String(v)}</td></tr>`)
    .join('');
  return `<div class="dark-tooltip__inner"><table>${rows}</table></div>`;
};

const styleFor =
  (selectedId: string | null) =>
  (f: AnyFeat): PathOptions => {
    const t = f.properties?.aeroway;
    const id = featureId(f);
    const sel = selectedId && id === selectedId;

    if (t === 'runway')  return { color: sel ? '#ff9f0a' : '#8e8e93', weight: sel ? 7 : 6, opacity: 0.95 };
    if (t === 'taxiway') return { color: sel ? '#64d2ff' : '#0a84ff', weight: sel ? 4 : 2.5, opacity: 0.85 };
    if (t === 'apron')   return { color: sel ? '#48484a' : '#2c2c2e', weight: sel ? 3 : 2, fillColor: '#2c2c2e', fillOpacity: 0.5, opacity: 0.7 };
    if (f.properties?.building === 'terminal')
      return { color: sel ? '#f5f5f7' : '#8e8e93', weight: sel ? 2.5 : 1.5, fillColor: '#3a3a3c', fillOpacity: 0.6, opacity: 0.9 };

    // roads (service/unclassified/etc.) keep your red theme
    if (f.properties?.highway)
      return { color: sel ? '#ff6961' : '#ff453a', weight: sel ? 2 : 1, opacity: 0.6 };

    return { color: '#444', weight: 1, opacity: 0.5 };
  };

// Keep only GATE nodes as points; strip other point features.
const onlyGatesForPoints = (fc: FC): FC => ({
  type: 'FeatureCollection',
  features: fc.features.map((f) => {
    if (f.geometry?.type === 'Point' && f.properties?.aeroway !== 'gate') {
      return { ...f, geometry: { type: 'Point', coordinates: [Infinity, Infinity] } as any }; // effectively hidden
    }
    return f;
  }),
});

// No hardcoded center or bbox - everything calculated from API data

type AnyFeature = Feature<Geometry, any>;

interface GroundMapYYZProps {
  airport?: string;
}

export default function GroundMapYYZ({ airport = 'CYYZ' }: GroundMapYYZProps) {
  const [data, setData] = useState<GeoJsonObject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [mapCenter, setMapCenter] = useState<[number, number]>([43.675, -79.63]); // Default fallback
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const geoRef = useRef<LGeoJSON | null>(null);

  // Fetch GeoJSON from our API
  useEffect(() => {
    const url = `/api/airport/${airport}`; // No hardcoded bbox - let API use default
    fetch(url)
      .then(async (r) => {
        if (!r.ok) throw new Error(`API ${r.status}`);
        return r.json();
      })
      .then((geo) => {
        const filtered = onlyGatesForPoints(geo);
        setData(filtered);
        
        // Calculate center dynamically from the actual API data
        if (geo.features && geo.features.length > 0) {
          const calculatedBounds = calculateBoundsFromRunways(geo.features);
          if (calculatedBounds) {
            const centerLat = (calculatedBounds.minLat + calculatedBounds.maxLat) / 2;
            const centerLon = (calculatedBounds.minLon + calculatedBounds.maxLon) / 2;
            setMapCenter([centerLat, centerLon]);
          }
        }
      })
      .catch((e) => setError(e.message || 'Failed to load'));
  }, [airport]);



  return (
    <div className="ground-page">
      <div className="floating-bar left">
        <Link href="/" className="back-link"><ChevronLeftIcon size={18} />Operations</Link>
        <span className="bar-title">Ground · {airport}</span>
      </div>

      <div className="floating-bar right">
        <div className="segmented" role="group" aria-label="Map style">
          <button className={isDarkMode ? 'active' : ''} onClick={() => setIsDarkMode(true)}>
            <MoonIcon size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />Dark
          </button>
          <button className={!isDarkMode ? 'active' : ''} onClick={() => setIsDarkMode(false)}>
            <SunIcon size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />Map
          </button>
        </div>
      </div>

      {error && <div className="floating-notice notice">Data unavailable: {error}</div>}

      <MapContainer
        {...({ center: mapCenter } as any)}
        zoom={14}
        minZoom={11}
        maxZoom={19}
        scrollWheelZoom
        style={{ 
          width: '100%', 
          height: '100%',
          background: isDarkMode ? '#0b0b0d' : '#ffffff'
        }}
      >
        <TileLayer
          key={isDarkMode ? 'dark' : 'light'}
          {...({
            attribution: isDarkMode
              ? 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
              : '&copy; OpenStreetMap contributors',
            maxNativeZoom: isDarkMode ? 16 : 19,
          } as any)}
          url={isDarkMode
            ? "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          }
        />

        {data && (
          <>
            {/* Background aprons - non-interactive */}
            <GeoJSON
              data={{
                type: 'FeatureCollection',
                features: (data as any).features.filter((f: AnyFeat) => f.properties?.aeroway === 'apron')
              }}
              style={() => ({ 
                color: '#2c2c2e', 
                weight: 2, 
                fillColor: '#2c2c2e', 
                fillOpacity: 0.5, 
                opacity: 0.7 
              })}
              interactive={false}
            />
            
            {/* Interactive features (everything except aprons) */}
            <GeoJSON
              {...({ ref: geoRef, data: {
                type: 'FeatureCollection',
                features: (data as any).features.filter((f: AnyFeat) => f.properties?.aeroway !== 'apron')
              }, style: styleFor(selectedId) } as any)}
              pointToLayer={(feature: AnyFeat, latlng: LatLng) => {
                if (feature.properties?.aeroway === 'gate') {
                  return L.circleMarker(latlng, {
                    radius: 3.5,
                    color: '#111',
                    weight: 1,
                    fillColor: '#ffd60a',
                    fillOpacity: 0.95,
                  });
                }
                // hide any other points safely
                return L.circleMarker(latlng, { radius: 0, opacity: 0, fillOpacity: 0 });
              }}
              onEachFeature={(feature: AnyFeat, layer: Layer) => {
                layer.on('mouseover', (e: any) => {
                  const l = e.target;
                  const html = tooltipHTML(feature.properties || {});
                  l.bindTooltip(html, {
                    className: 'dark-tooltip',
                    sticky: true,
                    direction: 'top',
                    opacity: 0.95,
                  }).openTooltip();

                  // bump style on hover
                  const base = styleFor(selectedId)(feature);
                  const hover: PathOptions = { ...base, weight: (base.weight || 1) + 1, color: '#ffffff' };
                  // setStyle is only for Path layers
                  (l as any).setStyle?.(hover);
                  (l as any).bringToFront?.();
                });

                layer.on('mouseout', (e: any) => {
                  e.target.closeTooltip?.();
                  (geoRef.current as any)?.resetStyle?.(e.target);
                });

                layer.on('click', () => {
                  setSelectedId(featureId(feature));
                });
              }}
            />
          </>
        )}
      </MapContainer>
    </div>
  );
}
