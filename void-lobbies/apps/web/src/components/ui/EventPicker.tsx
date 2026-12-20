import { useEffect } from 'react';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import { Select } from './Field';
import type { EventItem } from '@/lib/types';

/** Admin selector listing tournaments and scrims together. */
export function EventPicker({ value, onChange, label = 'Event' }: { value: string; onChange: (id: string, e?: EventItem) => void; label?: string }) {
  const { data } = useAsync(async () => {
    const [a, b] = await Promise.all([api<EventItem[]>('/admin/tournaments?kind=tournament'), api<EventItem[]>('/admin/tournaments?kind=scrim')]);
    return [...a, ...b].filter((e) => e.status !== 'archived').sort((x, y) => y.startsAt.localeCompare(x.startsAt));
  }, []);
  useEffect(() => { if (data && !value && data[0]) onChange(data[0].id, data[0]); }, [data, value, onChange]);
  return (
    <Select label={label} value={value} onChange={(e) => onChange(e.target.value, data?.find((x) => x.id === e.target.value))}>
      {!data && <option>Loading…</option>}
      {data?.length === 0 && <option value="">No events yet</option>}
      {data?.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.kind})</option>)}
    </Select>
  );
}
