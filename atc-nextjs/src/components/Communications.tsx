'use client';

import { StageMessage } from '@/types/atc';

interface CommunicationsProps {
  messages: { [key: string]: StageMessage[] };
  systemEmergency: boolean;
}

export default function Communications({ messages, systemEmergency }: CommunicationsProps) {
  const panels = [
    { id: 'entryExit', title: 'Airspace Entry / Exit' },
    { id: 'enroute', title: 'En-route' },
    { id: 'seq', title: 'Sequencing' },
    { id: 'runway', title: 'Runway' },
    { id: 'groundMove', title: 'Ground Movement' },
    { id: 'gate', title: 'Gates' },
  ];

  const renderMessage = (message: StageMessage) => {
    const isDep = message.kind === 'departure';
    return (
      <div key={message.id} className="stage-message">
        <div className="stage-message-head">
          <span className={`badge ${isDep ? 'dep' : 'arr'}`}>{isDep ? 'DEP' : 'ARR'}</span>
          <span className="flight">{message.flight}</span>
          <span className="ac-type">{message.type}</span>
        </div>
        <div className="msg">{message.text}</div>
      </div>
    );
  };

  return (
    <div className="communications-area">
      {panels.map((panel) => {
        const items = messages[panel.id]?.slice(-5) ?? [];
        return (
          <div key={panel.id} className="comm-panel">
            <h4>{panel.title}</h4>
            <div className="comm-messages">
              {items.length === 0 ? <div className="empty-inline">No activity</div> : items.map(renderMessage)}
            </div>
          </div>
        );
      })}

      <div className="comm-panel">
        <h4>System Status</h4>
        <div className="status-list">
          <div className="status-row"><div className="status-dot active" /><span>AI controllers <b>4/4</b></span></div>
          <div className="status-row"><div className="status-dot active" /><span>Radar <b>Operational</b></span></div>
          <div className="status-row"><div className="status-dot active" /><span>Comms <b>All frequencies</b></span></div>
          <div className="status-row"><div className="status-dot warning" /><span>Weather <b>Low visibility</b></span></div>
          <div className="status-row"><div className="status-dot warning" /><span>Traffic <b>Heavy</b></span></div>
          {systemEmergency && (
            <>
              <div className="status-row"><div className="status-dot emergency" /><span className="text-red">1 active emergency</span></div>
              <div className="status-row"><div className="status-dot emergency" /><span className="text-red">Runway 25R closed</span></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
