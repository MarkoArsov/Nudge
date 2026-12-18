import { Exercise, Gym, LogEntry, WeightUnit } from './types';

export function createId() {
  return crypto.randomUUID();
}

export function formatLog(entry: Pick<LogEntry, 'weight' | 'reps' | 'sets'>, unit: WeightUnit) {
  const parts: string[] = [];
  if (entry.weight !== null) parts.push(`${formatNumber(entry.weight)} ${unit}`);
  if (entry.reps !== null) parts.push(`${formatNumber(entry.reps)} reps`);
  if (entry.sets !== null) parts.push(`${formatNumber(entry.sets)} sets`);
  return parts.join(' / ');
}

export function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function formatRelativeTime(timestamp: number) {
  const diff = Date.now() - timestamp;
  const minute = 60_000;
  const hour = minute * 60;
  const day = hour * 24;

  if (diff < minute) return 'just now';
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`;
  if (diff < day) return `${Math.floor(diff / hour)}h ago`;
  if (diff < day * 7) return `${Math.floor(diff / day)}d ago`;

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric'
  }).format(timestamp);
}

export function formatDateTime(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(timestamp);
}

export function findLatestLog(exerciseId: string, logs: LogEntry[]) {
  return logs
    .filter((entry) => entry.exerciseId === exerciseId)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

export function isExerciseVisible(exercise: Exercise, activeGymId: string | 'all') {
  if (exercise.archived) return false;
  if (activeGymId === 'all') return true;
  return exercise.gymIds.length === 0 || exercise.gymIds.includes(activeGymId);
}

export function resolveLogGym(exercise: Exercise, gyms: Gym[], activeGymId: string | 'all') {
  if (activeGymId !== 'all') return activeGymId;
  if (exercise.gymIds.length === 1 && gyms.some((gym) => gym.id === exercise.gymIds[0])) {
    return exercise.gymIds[0];
  }
  return null;
}
