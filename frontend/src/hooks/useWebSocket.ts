import { useCallback, useEffect, useRef, useState } from 'react';
import type { ElevatorData, Event } from '../types';

const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:8000';

interface WsMessage {
  type: string;
  elevator_id?: string;
  data?: ElevatorData & { elevator_id?: string; label?: string; group_id?: string };
  event?: Event;
  config?: { id: string; device_id: string; received_at: string };
}

export function useWebSocket(channel = 'dashboard') {
  const [elevatorUpdates, setElevatorUpdates] = useState<Record<string, ElevatorData & { label?: string }>>({});
  const [events, setEvents] = useState<Event[]>([]);
  const [pendingConfigCount, setPendingConfigCount] = useState(0);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout>>();

  const connect = useCallback(() => {
    const token = localStorage.getItem('token');
    if (!token) return;

    const ws = new WebSocket(`${WS_URL}/ws/${channel}`);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onclose = () => {
      setConnected(false);
      reconnectRef.current = setTimeout(connect, 3000);
    };
    ws.onerror = () => ws.close();

    ws.onmessage = (ev) => {
      try {
        const msg: WsMessage = JSON.parse(ev.data);
        if (msg.type === 'elevator_update' && msg.elevator_id && msg.data) {
          setElevatorUpdates((prev) => ({
            ...prev,
            [msg.elevator_id!]: { ...msg.data!, label: msg.data!.label },
          }));
        } else if (msg.type === 'event' && msg.event) {
          setEvents((prev) => [msg.event!, ...prev].slice(0, 200));
        } else if (msg.type === 'pending_config') {
          setPendingConfigCount((c) => c + 1);
        }
      } catch { /* ignore parse errors */ }
    };
  }, [channel]);

  useEffect(() => {
    connect();
    const heartbeat = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send('ping');
      }
    }, 30000);
    return () => {
      clearInterval(heartbeat);
      clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  return { elevatorUpdates, events, pendingConfigCount, connected };
}
