import { useCallback, useEffect, useState } from 'react';
import { GripVertical, Building2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { useBuildingPositions } from '../hooks/useBuildingPositions';
import Building3D from '../components/Building3D';
import { StatusBadge, DoorIndicator } from '../components/StatusBadge';
import EventLog from '../components/EventLog';
import type { Elevator, Group } from '../types';
import { getElevatorStatus } from '../types';

export default function BuildingMap() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [elevators, setElevators] = useState<Elevator[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const { positions, updatePosition, updateOrder, sortedGroups } = useBuildingPositions(groups);
  const { elevatorUpdates, events } = useWebSocket();

  useEffect(() => {
    Promise.all([api.getGroups(), api.getElevators()]).then(([g, e]) => {
      setGroups(g);
      setElevators(e);
    });
  }, []);

  const getGroupElevators = (groupId: string) =>
    elevators.filter((e) => e.group_ids.includes(groupId)).map((e) => {
      const live = elevatorUpdates[e.elevator_id];
      return live ? { ...e, data: { ...e.data!, ...live } as Elevator['data'] } : e;
    });

  const handleDragStart = (groupId: string) => setDragging(groupId);

  const handleDrag = useCallback(
    (e: React.MouseEvent, groupId: string) => {
      if (!dragging || dragging !== groupId) return;
      const container = (e.currentTarget as HTMLElement).parentElement;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      updatePosition(groupId, e.clientX - rect.left - 60, e.clientY - rect.top - 40);
    },
    [dragging, updatePosition],
  );

  const moveBuilding = (groupId: string, direction: 'up' | 'down') => {
    const ids = sortedGroups.map((g) => g.group_id);
    const idx = ids.indexOf(groupId);
    if (direction === 'up' && idx > 0) {
      [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
    } else if (direction === 'down' && idx < ids.length - 1) {
      [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
    }
    updateOrder(ids);
  };

  return (
    <div className="space-y-4 h-full">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Building Map</h1>
          <p className="text-xs text-gray-500">Drag buildings to reposition · Click to inspect · Order saved locally</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-5 gap-4" style={{ minHeight: 'calc(100vh - 120px)' }}>
        {/* Map canvas */}
        <div className="lg:col-span-2 glass-panel relative overflow-hidden" style={{ minHeight: 500 }}>
          <div className="absolute inset-0 opacity-10"
            style={{
              backgroundImage: 'linear-gradient(rgba(45,212,191,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(45,212,191,0.3) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}
          />
          {sortedGroups.map((g) => {
            const pos = positions[g.group_id];
            if (!pos) return null;
            const groupElevs = getGroupElevators(g.group_id);
            const onlineCount = groupElevs.filter((e) => e.data?.online).length;
            const faultCount = groupElevs.filter((e) => getElevatorStatus(e) === 'fault').length;

            return (
              <div
                key={g.group_id}
                className={`absolute cursor-grab active:cursor-grabbing transition-shadow ${
                  selectedGroup?.group_id === g.group_id ? 'z-20' : 'z-10'
                }`}
                style={{ left: pos.x, top: pos.y, width: 140 }}
                onMouseDown={() => handleDragStart(g.group_id)}
                onMouseMove={(e) => handleDrag(e, g.group_id)}
                onMouseUp={() => setDragging(null)}
                onMouseLeave={() => setDragging(null)}
                onClick={() => setSelectedGroup(g)}
              >
                <div className={`glass-panel p-3 transition-all ${
                  selectedGroup?.group_id === g.group_id
                    ? 'border-accent-teal/50 shadow-lg shadow-accent-teal/10'
                    : 'hover:border-accent-teal/30'
                }`}>
                  <div className="flex items-center gap-1 mb-1">
                    <GripVertical size={12} className="text-gray-600" />
                    <Building2 size={14} className="text-accent-teal" />
                    <span className="text-xs font-semibold text-white truncate">{g.group_name}</span>
                  </div>
                  <p className="text-[10px] text-gray-500 truncate">{g.ip_address || g.description}</p>
                  <div className="flex gap-2 mt-2 text-[10px]">
                    <span className="text-accent-green">{onlineCount} online</span>
                    {faultCount > 0 && <span className="text-red-400">{faultCount} fault</span>}
                    <span className="text-gray-500">{g.num_floors}F</span>
                  </div>
                  <div className="flex gap-1 mt-1">
                    <button onClick={(e) => { e.stopPropagation(); moveBuilding(g.group_id, 'up'); }}
                      className="btn-ghost text-[10px] px-1">↑</button>
                    <button onClick={(e) => { e.stopPropagation(); moveBuilding(g.group_id, 'down'); }}
                      className="btn-ghost text-[10px] px-1">↓</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Detail panel */}
        <div className="lg:col-span-3 space-y-4">
          {selectedGroup ? (
            <>
              <div className="glass-panel p-4 flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white">{selectedGroup.group_name}</h2>
                  <p className="text-sm text-gray-400">{selectedGroup.ip_address || selectedGroup.description}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {selectedGroup.num_floors} floors · {getGroupElevators(selectedGroup.group_id).length} cars
                    · Gateway {selectedGroup.device_id}
                    {selectedGroup.is_smartrise && ' · SmartRise'}
                  </p>
                </div>
                <button onClick={() => setSelectedGroup(null)} className="btn-ghost"><X size={16} /></button>
              </div>

              <Building3D
                group={selectedGroup}
                elevators={getGroupElevators(selectedGroup.group_id)}
                liveData={elevatorUpdates}
                className="h-[450px]"
              />

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {getGroupElevators(selectedGroup.group_id).map((e) => (
                  <div key={e.elevator_id} className="glass-panel p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-white">{e.label}</span>
                      <StatusBadge status={getElevatorStatus(e)} />
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-400 flex-wrap">
                      <span>Floor <strong className="text-accent-teal">{e.data?.current_landing ?? '—'}</strong></span>
                      <span>Spd <strong className="text-accent-cyan">{e.data?.speed ?? 0}</strong></span>
                      <DoorIndicator label="F" open={e.data?.door_front ?? false} />
                      <DoorIndicator label="R" open={e.data?.door_rear ?? false} />
                    </div>
                  </div>
                ))}
              </div>

              <EventLog
                events={events.filter(
                  (ev) => getGroupElevators(selectedGroup.group_id).some((e) => e.elevator_id === ev.elevator_id),
                )}
                maxHeight="200px"
              />
            </>
          ) : (
            <div className="glass-panel flex items-center justify-center h-full min-h-[400px]">
              <div className="text-center text-gray-500">
                <Building2 size={48} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">Select a building on the map</p>
                <p className="text-xs mt-1">Drag to reposition · Use arrows to sort</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
