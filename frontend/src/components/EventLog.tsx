const TYPE_COLORS: Record<string, string> = {
  FLOOR_CHANGE: 'text-accent-cyan',
  DOOR_OPEN_F: 'text-accent-green',
  DOOR_CLOSE_F: 'text-gray-400',
  DOOR_OPEN_R: 'text-accent-green',
  DOOR_CLOSE_R: 'text-gray-400',
  FAULT: 'text-red-400',
};

export default function EventLog({ events, maxHeight = '300px' }: { events: import('../types').Event[]; maxHeight?: string }) {
  return (
    <div className="glass-panel p-4">
      <h3 className="text-sm font-semibold text-gray-300 mb-3">Live Event Log</h3>
      <div className="overflow-y-auto space-y-1 mono text-xs" style={{ maxHeight }}>
        {events.length === 0 && <p className="text-gray-600 py-4 text-center">Waiting for events...</p>}
        {events.map((ev, i) => (
          <div key={`${ev.time}-${i}`} className="flex gap-2 py-1 border-b border-white/5">
            <span className="text-gray-600 shrink-0">
              {new Date(ev.time).toLocaleTimeString()}
            </span>
            <span className={`shrink-0 font-medium ${TYPE_COLORS[ev.event_type] || 'text-gray-400'}`}>
              {ev.event_type}
            </span>
            <span className="text-gray-500 truncate">{ev.event_code}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
