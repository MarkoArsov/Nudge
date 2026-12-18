export type Gym = {
  id: string;
  name: string;
  createdAt: number;
};

export type Exercise = {
  id: string;
  name: string;
  gymIds: string[];
  createdAt: number;
  archived: boolean;
};

export type LogEntry = {
  id: string;
  exerciseId: string;
  gymId: string | null;
  weight: number | null;
  reps: number | null;
  sets: number | null;
  createdAt: number;
};

export type WeightUnit = 'kg' | 'lb';

export type AppSettings = {
  activeGymId: string | 'all';
  weightUnit: WeightUnit;
};

export type ExportPayload = {
  app: 'Nudge';
  schemaVersion: 1;
  exportedAt: number;
  settings: AppSettings;
  gyms: Gym[];
  exercises: Exercise[];
  logEntries: LogEntry[];
};
