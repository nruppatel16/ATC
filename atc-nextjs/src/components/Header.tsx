'use client';

import type { ReactNode } from 'react';
import { SystemStatus } from '@/types/atc';
import { PlaneIcon } from './Icons';

interface HeaderProps {
  systemStatus: SystemStatus;
  currentTime: string;
  activeRunway?: string | null;
  onTabChange: (tabId: string) => void;
  children?: ReactNode;
}

export default function Header({ systemStatus, currentTime, activeRunway, children }: HeaderProps) {
  const getStatusClass = (status: string) => {
    switch (status) {
      case 'active': return 'active';
      case 'warning': return 'warning';
      case 'emergency': return 'emergency';
      default: return 'active';
    }
  };

  const indicators: { label: string; status: string }[] = [
    { label: 'Tower AI', status: systemStatus.towerAI },
    { label: 'Ground AI', status: systemStatus.groundAI },
    { label: 'Weather', status: systemStatus.weather },
    { label: 'Emergency', status: systemStatus.emergency },
  ];

  return (
    <header className="main-header">
      <div className="brand">
        <div className="brand-mark"><PlaneIcon size={17} /></div>
        <div className="brand-text">
          <span className="brand-title">Toronto Pearson</span>
          <span className="brand-sub">CYYZ · {activeRunway ? `RWY ${activeRunway} active` : 'Standby'}</span>
        </div>
      </div>

      <div className="toolbar">{children}</div>

      <div className="system-status">
        {indicators.map((i) => (
          <div key={i.label} className="status-indicator" title={`${i.label}: ${i.status}`}>
            <div className={`status-dot ${getStatusClass(i.status)}`} />
            <span>{i.label}</span>
          </div>
        ))}
        <div className="clock">{currentTime}<span className="subtle">UTC</span></div>
      </div>
    </header>
  );
}
