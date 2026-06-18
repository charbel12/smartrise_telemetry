import { useCallback, useEffect, useState, useRef, useMemo } from 'react';
import { GripVertical, Building2, X, ZoomIn, ZoomOut, Maximize2, Minimize2, Move } from 'lucide-react';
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
  const [groupElevators, setGroupElevators] = useState<Elevator[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Pan and Zoom State
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [touchStartDist, setTouchStartDist] = useState<number | null>(null);
  const [touchStartZoom, setTouchStartZoom] = useState<number>(1);
  const lastTouchTimeRef = useRef<number>(0);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLDivElement>(null);

  const { positions, updatePosition, updateOrder, sortedGroups } = useBuildingPositions(groups);

  // Subscribe to building-specific WebSocket updates or default to dashboard
  const wsChannel = selectedGroup ? `group:${selectedGroup.group_id}` : 'dashboard';
  const { elevatorUpdates, events } = useWebSocket(wsChannel);

  // Fetch groups on mount
  useEffect(() => {
    api.getGroups().then(setGroups);
  }, []);

  // Fetch elevators for the selected group only
  useEffect(() => {
    if (selectedGroup) {
      setGroupElevators([]); // reset while loading
      api.getElevators(selectedGroup.group_id).then(setGroupElevators);
    } else {
      setGroupElevators([]);
    }
  }, [selectedGroup]);

  // Merge websocket updates into active elevators list
  const mergedGroupElevators = useMemo(() => {
    return groupElevators.map((e) => {
      const live = elevatorUpdates[e.elevator_id];
      return live ? { ...e, data: { ...e.data!, ...live } as Elevator['data'] } : e;
    });
  }, [groupElevators, elevatorUpdates]);

  const handleDragStart = (groupId: string, e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    if (e.type !== 'touchstart') {
      e.preventDefault();
    }
    setDragging(groupId);
  };

  // Window-level mousemove and mouseup handlers for smooth drag-and-drop
  useEffect(() => {
    if (!dragging) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      const canvas = mapCanvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const screenX = e.clientX - rect.left;
      const screenY = e.clientY - rect.top;

      // Center the card (width 150px, height ~100px) under the cursor
      const localX = (screenX - 75 - pan.x) / zoom;
      const localY = (screenY - 50 - pan.y) / zoom;

      updatePosition(dragging, localX, localY);
    };

    const handleWindowMouseUp = () => {
      setDragging(null);
    };

    const handleWindowTouchMove = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
      const canvas = mapCanvasRef.current;
      if (!canvas || e.touches.length === 0) return;

      const touch = e.touches[0];
      const rect = canvas.getBoundingClientRect();
      const screenX = touch.clientX - rect.left;
      const screenY = touch.clientY - rect.top;

      const localX = (screenX - 75 - pan.x) / zoom;
      const localY = (screenY - 50 - pan.y) / zoom;

      updatePosition(dragging, localX, localY);
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
    window.addEventListener('touchend', handleWindowMouseUp);
    window.addEventListener('touchcancel', handleWindowMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      window.removeEventListener('touchmove', handleWindowTouchMove);
      window.removeEventListener('touchend', handleWindowMouseUp);
      window.removeEventListener('touchcancel', handleWindowMouseUp);
    };
  }, [dragging, pan.x, pan.y, zoom, updatePosition]);

  const moveBuilding = (groupId: string, direction: 'up' | 'down') => {
    const ids = sortedGroups.map((g) => String(g.group_id));
    const idx = ids.indexOf(groupId);
    if (direction === 'up' && idx > 0) {
      [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
    } else if (direction === 'down' && idx < ids.length - 1) {
      [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
    }
    updateOrder(ids);
  };

  // Fullscreen Handlers
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      mapContainerRef.current?.requestFullscreen().then(() => setIsFullscreen(true)).catch((err) => {
        console.error(`Error entering fullscreen: ${err.message}`);
      });
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false));
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Map Panning Handlers
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.building-card-wrapper')) return; // ignore dragging if clicked on a building card

    setIsPanning(true);
    setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
  };

  const handleCanvasMouseUpOrLeave = () => {
    setIsPanning(false);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.building-card-wrapper')) return;

    const canvas = mapCanvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;

      const mapX = (clientX - pan.x) / zoom;
      const mapY = (clientY - pan.y) / zoom;

      const nextZoom = Math.min(2.5, zoom * 1.5);
      const nextPan = {
        x: clientX - mapX * nextZoom,
        y: clientY - mapY * nextZoom,
      };

      setZoom(nextZoom);
      setPan(nextPan);
    }
  };

  // Map Touch (Mobile Gesture) Handlers
  const handleCanvasTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      const target = e.target as HTMLElement;
      if (target.closest('.building-card-wrapper')) return;

      const now = Date.now();
      const isDoubleTap = now - lastTouchTimeRef.current < 300;
      lastTouchTimeRef.current = now;

      if (isDoubleTap) {
        const touch = e.touches[0];
        const canvas = mapCanvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          const clientX = touch.clientX - rect.left;
          const clientY = touch.clientY - rect.top;

          const mapX = (clientX - pan.x) / zoom;
          const mapY = (clientY - pan.y) / zoom;

          const nextZoom = Math.min(2.5, zoom * 1.5);
          const nextPan = {
            x: clientX - mapX * nextZoom,
            y: clientY - mapY * nextZoom,
          };

          setZoom(nextZoom);
          setPan(nextPan);
        }
        return;
      }

      setIsPanning(true);
      setPanStart({ x: e.touches[0].clientX - pan.x, y: e.touches[0].clientY - pan.y });
    } else if (e.touches.length === 2) {
      setIsPanning(false);
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      setTouchStartDist(dist);
      setTouchStartZoom(zoom);
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isPanning) {
      setPan({
        x: e.touches[0].clientX - panStart.x,
        y: e.touches[0].clientY - panStart.y
      });
    } else if (e.touches.length === 2 && touchStartDist !== null) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const ratio = dist / touchStartDist;
      setZoom(Math.max(0.4, Math.min(2.5, touchStartZoom * ratio)));
    }
  };

  const handleCanvasTouchEnd = () => {
    setIsPanning(false);
    setTouchStartDist(null);
  };

  // Attach non-passive wheel event for zooming
  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const nextZoom = Math.max(0.4, Math.min(2.5, zoom - e.deltaY * 0.001));
      setZoom(nextZoom);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', handleWheel);
    };
  }, [zoom]);

  const handleZoomIn = () => setZoom((z) => Math.min(2.5, z + 0.15));
  const handleZoomOut = () => setZoom((z) => Math.max(0.4, z - 0.15));
  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="space-y-4 h-full flex flex-col">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Interactive Building Map</h1>
          <p className="text-xs text-gray-500">
            Drag background to pan · Scroll to zoom · Drag building handles to position · Click to select
          </p>
        </div>
      </div>

      <div ref={mapContainerRef} className={`grid lg:grid-cols-5 gap-4 flex-1 ${isFullscreen ? 'bg-[#0a0f14] p-6' : ''}`} style={{ minHeight: isFullscreen ? '100vh' : 'calc(100vh - 120px)' }}>
        {/* Map Canvas */}
        <div
          ref={mapCanvasRef}
          className="lg:col-span-2 glass-panel relative overflow-hidden select-none cursor-grab active:cursor-grabbing"
          style={{ minHeight: 700, touchAction: 'none' }}
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleCanvasMouseMove}
          onMouseUp={handleCanvasMouseUpOrLeave}
          onMouseLeave={handleCanvasMouseUpOrLeave}
          onDoubleClick={handleCanvasDoubleClick}
          onTouchStart={handleCanvasTouchStart}
          onTouchMove={handleCanvasTouchMove}
          onTouchEnd={handleCanvasTouchEnd}
        >
          {/* Controls overlay */}
          <div className="absolute top-3 right-3 z-30 flex items-center gap-1">
            <button onClick={handleZoomIn} className="w-8 h-8 rounded-lg glass-panel flex items-center justify-center text-white hover:border-accent-teal/50" title="Zoom In">
              <ZoomIn size={14} />
            </button>
            <button onClick={handleZoomOut} className="w-8 h-8 rounded-lg glass-panel flex items-center justify-center text-white hover:border-accent-teal/50" title="Zoom Out">
              <ZoomOut size={14} />
            </button>
            <button onClick={handleResetView} className="px-2 h-8 rounded-lg glass-panel flex items-center justify-center text-white hover:border-accent-teal/50 text-[10px] font-medium" title="Reset View">
              Reset
            </button>
            <button onClick={toggleFullscreen} className="w-8 h-8 rounded-lg glass-panel flex items-center justify-center text-white hover:border-accent-teal/50" title="Toggle Fullscreen">
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </div>

          <div className="absolute top-3 left-3 z-30 pointer-events-none glass-panel px-2.5 py-1 text-[10px] text-accent-teal border-accent-teal/30">
            Zoom: {Math.round(zoom * 100)}%
          </div>

          {/* Interactive grid container */}
          <div
            className="absolute inset-0 transition-transform duration-75 ease-out"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0',
              width: 2000,
              height: 2000
            }}
          >
            {/* Grid Pattern Background */}
            <div className="absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage: 'linear-gradient(rgba(45,212,191,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(45,212,191,0.35) 1px, transparent 1px)',
                backgroundSize: '40px 40px',
              }}
            />

            {/* Building nodes */}
            {sortedGroups.map((g) => {
              const pos = positions[String(g.group_id)];
              if (!pos) return null;

              const isSelected = selectedGroup?.group_id === g.group_id;

              return (
                <div
                  key={g.group_id}
                  className={`absolute building-card-wrapper cursor-default ${isSelected ? 'z-20' : 'z-10'
                    }`}
                  style={{ left: pos.x, top: pos.y, width: 150 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedGroup(g);
                  }}
                >
                  <div className={`glass-panel p-3 transition-all ${isSelected
                    ? 'border-accent-teal/70 shadow-lg shadow-accent-teal/20 bg-accent-teal/5'
                    : 'hover:border-accent-teal/40'
                    }`}>
                    <div className="flex items-center gap-1 mb-1">
                      <div
                        className="cursor-grab active:cursor-grabbing text-gray-500 hover:text-white p-0.5 rounded"
                        onMouseDown={(e) => handleDragStart(String(g.group_id), e)}
                        onTouchStart={(e) => handleDragStart(String(g.group_id), e)}
                      >
                        <GripVertical size={11} />
                      </div>
                      <Building2 size={13} className="text-accent-teal shrink-0" />
                      <span className="text-[11px] font-bold text-white truncate flex-1">{g.group_name}</span>
                    </div>
                    <p className="text-[9px] text-gray-500 truncate mb-1">{g.ip_address || g.description || 'No Gateway IP'}</p>
                    <div className="flex gap-2 text-[9px]">
                      <span className="text-accent-green">{g.online_count} online</span>
                      {g.fault_count > 0 && <span className="text-red-400 font-semibold">{g.fault_count} fault</span>}
                      <span className="text-gray-500">{g.num_floors}F</span>
                    </div>
                    <div className="flex gap-1 mt-1.5 border-t border-white/5 pt-1.5 justify-end">
                        <button onClick={(e) => { e.stopPropagation(); moveBuilding(String(g.group_id), 'up'); }}
                        className="btn-ghost text-[9px] py-0 px-1 hover:bg-white/10">↑</button>
                        <button onClick={(e) => { e.stopPropagation(); moveBuilding(String(g.group_id), 'down'); }}
                        className="btn-ghost text-[9px] py-0 px-1 hover:bg-white/10">↓</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Group Detail Panel */}
        <div className="lg:col-span-3 space-y-4 flex flex-col justify-start overflow-auto">
          {selectedGroup ? (
            <>
              <div className="glass-panel p-4 flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Building2 size={18} className="text-accent-teal" />
                    {selectedGroup.group_name}
                  </h2>
                  <p className="text-xs text-gray-400">{selectedGroup.description || 'No description'}</p>
                  <p className="text-[10px] text-gray-500 mt-1">
                    Gateway ID: <code className="text-accent-teal bg-accent-teal/5 px-1 rounded">{selectedGroup.device_id}</code> ·
                    IP Address: <code className="text-accent-cyan bg-accent-cyan/5 px-1 rounded">{selectedGroup.ip_address || 'Unassigned'}</code> ·
                    Floors: <strong className="text-white">{selectedGroup.num_floors}</strong> ·
                    Cars: <strong className="text-white">{selectedGroup.number_of_cars}</strong>
                  </p>
                </div>
                <button onClick={() => setSelectedGroup(null)} className="btn-ghost p-1.5 hover:bg-white/10 rounded-lg">
                  <X size={16} />
                </button>
              </div>

              {/* modern 3D view */}
              <Building3D
                group={selectedGroup}
                elevators={mergedGroupElevators}
                className="h-[600px] shrink-0"
              />

              {/* elevator cards listing */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 shrink-0">
                {mergedGroupElevators.map((e) => (
                  <div key={e.elevator_id} className="glass-panel p-3 hover:border-white/15 transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-white">{e.label}</span>
                      <StatusBadge status={getElevatorStatus(e)} />
                    </div>
                    <div className="flex items-center gap-2.5 text-[11px] text-gray-400 flex-wrap">
                      <span>Floor <strong className="text-accent-teal font-bold">{e.data?.current_landing ?? '—'}</strong></span>
                      <span>Speed <strong className="text-accent-cyan font-bold">{e.data?.speed ?? 0} fpm</strong></span>
                      <DoorIndicator label="F" open={e.data?.door_front ?? false} />
                      <DoorIndicator label="R" open={e.data?.door_rear ?? false} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Event logging */}
              <div className="shrink-0">
                <EventLog
                  events={events.filter((ev) =>
                    mergedGroupElevators.some((e) => e.elevator_id === ev.elevator_id)
                  )}
                  elevators={mergedGroupElevators}
                  groups={groups}
                  maxHeight="180px"
                />
              </div>
            </>
          ) : (
            <div className="glass-panel flex items-center justify-center h-full min-h-[400px]">
              <div className="text-center text-gray-500 p-8">
                <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4 border border-white/5">
                  <Move size={24} className="text-accent-teal animate-pulse" />
                </div>
                <h3 className="text-sm font-bold text-white mb-1">No Building Selected</h3>
                <p className="text-xs max-w-xs mx-auto">
                  Click a building on the map canvas to establish a WebSocket channel and monitor live telemetry in 3D.
                </p>
                <div className="mt-4 flex flex-wrap gap-2 justify-center text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-black/30 text-gray-400">Drag bg to Pan</span>
                  <span className="px-2 py-0.5 rounded bg-black/30 text-gray-400">Scroll to Zoom</span>
                  <span className="px-2 py-0.5 rounded bg-black/30 text-gray-400">Fullscreen mode</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
