import { useCallback, useEffect, useState } from 'react';
import type { BuildingPosition, Group } from '../types';

const STORAGE_KEY = 'telemetry_building_positions';

function loadPositions(): Record<string, BuildingPosition> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePositions(positions: Record<string, BuildingPosition>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
}

function defaultLayout(groups: Group[]): Record<string, BuildingPosition> {
  const cols = Math.ceil(Math.sqrt(groups.length));
  const result: Record<string, BuildingPosition> = {};
  groups.forEach((g, i) => {
    const id = String(g.group_id);
    result[id] = {
      groupId: id,
      x: 80 + (i % cols) * 220,
      y: 80 + Math.floor(i / cols) * 200,
      order: i,
    };
  });
  return result;
}

export function useBuildingPositions(groups: Group[]) {
  const [positions, setPositions] = useState<Record<string, BuildingPosition>>({});

  useEffect(() => {
    if (groups.length === 0) return;
    const saved = loadPositions();
    const merged = { ...defaultLayout(groups), ...saved };
    groups.forEach((g, i) => {
      const id = String(g.group_id);
      if (!merged[id]) {
        merged[id] = { groupId: id, x: 100, y: 100 + i * 180, order: i };
      }
    });
    setPositions(merged);
  }, [groups]);

  const updatePosition = useCallback((groupId: string, x: number, y: number) => {
    setPositions((prev) => {
      const next = { ...prev, [groupId]: { ...prev[groupId], groupId, x, y } };
      savePositions(next);
      return next;
    });
  }, []);

  const updateOrder = useCallback((orderedIds: string[]) => {
    setPositions((prev) => {
      const next = { ...prev };
      orderedIds.forEach((id, i) => {
        if (next[id]) next[id] = { ...next[id], order: i };
      });
      savePositions(next);
      return next;
    });
  }, []);

  const sortedGroups = [...groups].sort(
    (a, b) => (positions[a.group_id]?.order ?? 0) - (positions[b.group_id]?.order ?? 0),
  );

  return { positions, updatePosition, updateOrder, sortedGroups };
}
