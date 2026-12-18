import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { AppSettings, Exercise, ExportPayload, Gym, LogEntry } from './types';

const DB_NAME = 'nudge-db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'nudge-settings';

interface NudgeDb extends DBSchema {
  gyms: {
    key: string;
    value: Gym;
  };
  exercises: {
    key: string;
    value: Exercise;
    indexes: {
      by_createdAt: number;
    };
  };
  logEntries: {
    key: string;
    value: LogEntry;
    indexes: {
      by_exerciseId: string;
      by_createdAt: number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<NudgeDb>> | null = null;

const defaultSettings: AppSettings = {
  activeGymId: 'all',
  weightUnit: 'kg'
};

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<NudgeDb>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('gyms', { keyPath: 'id' });

        const exercises = db.createObjectStore('exercises', { keyPath: 'id' });
        exercises.createIndex('by_createdAt', 'createdAt');

        const logs = db.createObjectStore('logEntries', { keyPath: 'id' });
        logs.createIndex('by_exerciseId', 'exerciseId');
        logs.createIndex('by_createdAt', 'createdAt');
      }
    });
  }

  return dbPromise;
}

export async function getAllData() {
  const db = await getDb();
  const [gyms, exercises, logEntries] = await Promise.all([
    db.getAll('gyms'),
    db.getAll('exercises'),
    db.getAll('logEntries')
  ]);

  return { gyms, exercises, logEntries };
}

export async function saveGym(gym: Gym) {
  const db = await getDb();
  await db.put('gyms', gym);
}

export async function deleteGym(gymId: string) {
  const db = await getDb();
  const tx = db.transaction(['gyms', 'exercises'], 'readwrite');
  await tx.objectStore('gyms').delete(gymId);

  const exercises = await tx.objectStore('exercises').getAll();
  await Promise.all(
    exercises
      .filter((exercise) => exercise.gymIds.includes(gymId))
      .map((exercise) =>
        tx.objectStore('exercises').put({
          ...exercise,
          gymIds: exercise.gymIds.filter((id) => id !== gymId)
        })
      )
  );

  await tx.done;
}

export async function saveExercise(exercise: Exercise) {
  const db = await getDb();
  await db.put('exercises', exercise);
}

export async function saveLogEntry(entry: LogEntry) {
  const db = await getDb();
  await db.put('logEntries', entry);
}

export async function deleteLogEntry(id: string) {
  const db = await getDb();
  await db.delete('logEntries', id);
}

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    return { ...defaultSettings, ...JSON.parse(raw) };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: AppSettings) {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function exportData(settings: AppSettings): Promise<ExportPayload> {
  const data = await getAllData();
  return {
    app: 'Nudge',
    schemaVersion: DB_VERSION,
    exportedAt: Date.now(),
    settings,
    ...data
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertValidImport(payload: unknown): asserts payload is ExportPayload {
  if (!isRecord(payload) || payload.app !== 'Nudge' || payload.schemaVersion !== 1) {
    throw new Error('This is not a valid Nudge backup.');
  }

  for (const key of ['gyms', 'exercises', 'logEntries'] as const) {
    if (!Array.isArray(payload[key])) {
      throw new Error('Backup is missing data.');
    }
  }
}

export async function importData(payload: unknown) {
  assertValidImport(payload);
  const db = await getDb();
  const tx = db.transaction(['gyms', 'exercises', 'logEntries'], 'readwrite');

  await Promise.all([
    tx.objectStore('gyms').clear(),
    tx.objectStore('exercises').clear(),
    tx.objectStore('logEntries').clear()
  ]);

  await Promise.all([
    ...payload.gyms.map((gym) => tx.objectStore('gyms').put(gym)),
    ...payload.exercises.map((exercise) => tx.objectStore('exercises').put(exercise)),
    ...payload.logEntries.map((entry) => tx.objectStore('logEntries').put(entry))
  ]);

  await tx.done;
  saveSettings(payload.settings ?? defaultSettings);
}
