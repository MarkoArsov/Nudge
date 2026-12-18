import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Database,
  Download,
  Dumbbell,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Settings,
  SlidersHorizontal,
  Trash2,
  Upload,
  X
} from 'lucide-preact';
import {
  deleteGym,
  deleteLogEntry,
  exportData,
  getAllData,
  importData,
  loadSettings,
  saveExercise,
  saveGym,
  saveLogEntry,
  saveSettings
} from './db';
import { AppSettings, Exercise, Gym, LogEntry } from './types';
import {
  createId,
  findLatestLog,
  formatDateTime,
  formatLog,
  formatNumber,
  formatRelativeTime,
  isExerciseVisible,
  resolveLogGym
} from './utils';
import '@fontsource-variable/manrope';
import './styles.css';

registerSW({ immediate: true });

type SheetMode =
  | { type: 'none' }
  | { type: 'log'; exercise: Exercise }
  | { type: 'exercise'; exercise?: Exercise }
  | { type: 'settings' };

type DraftValues = {
  weight: string;
  reps: string;
  sets: string;
};

function App() {
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [logEntries, setLogEntries] = useState<LogEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [sheet, setSheet] = useState<SheetMode>({ type: 'none' });
  const [toast, setToast] = useState('');
  const [highlightedExerciseId, setHighlightedExerciseId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  async function refresh() {
    const data = await getAllData();
    setGyms(data.gyms.sort((a, b) => a.createdAt - b.createdAt));
    setExercises(data.exercises.sort((a, b) => a.createdAt - b.createdAt));
    setLogEntries(data.logEntries);
    setIsLoading(false);
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    const activeExists =
      settings.activeGymId === 'all' || gyms.some((gym) => gym.id === settings.activeGymId);
    if (!activeExists) updateSettings({ ...settings, activeGymId: 'all' });
  }, [gyms, settings]);

  function updateSettings(next: AppSettings) {
    setSettings(next);
    saveSettings(next);
  }

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(''), 1800);
  }

  async function handleDeleteGym(gymId: string) {
    const gym = gyms.find((item) => item.id === gymId);
    if (!gym) return;
    const ok = window.confirm(`Delete ${gym.name}? Exercises stay in your list and lose this gym assignment.`);
    if (!ok) return;
    await deleteGym(gymId);
    if (settings.activeGymId === gymId) {
      updateSettings({ ...settings, activeGymId: 'all' });
    }
    await refresh();
  }

  const visibleExercises = useMemo(() => {
    return exercises
      .filter((exercise) => isExerciseVisible(exercise, settings.activeGymId))
      .sort((a, b) => {
        const aLatest = findLatestLog(a.id, logEntries)?.createdAt ?? 0;
        const bLatest = findLatestLog(b.id, logEntries)?.createdAt ?? 0;
        if (aLatest !== bLatest) return bLatest - aLatest;
        return a.name.localeCompare(b.name);
      });
  }, [exercises, logEntries, settings.activeGymId]);

  const hasAnyExercise = exercises.some((exercise) => !exercise.archived);
  const activeGymName =
    settings.activeGymId === 'all'
      ? 'All gyms'
      : gyms.find((gym) => gym.id === settings.activeGymId)?.name ?? 'All gyms';
  const recentEntries = useMemo(() => {
    const visibleIds = new Set(visibleExercises.map((exercise) => exercise.id));
    return [...logEntries]
      .filter((entry) => visibleIds.has(entry.exerciseId))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 4);
  }, [logEntries, visibleExercises]);

  return (
    <main class="app-shell">
      <header class="top-bar">
        <button class="brand" type="button" onClick={() => setSheet({ type: 'none' })} aria-label="Nudge home">
          <span class="brand-mark" aria-hidden="true"><Dumbbell /></span>
          <span class="wordmark">Nudge</span>
        </button>
        <div class="top-actions">
          <div class="gym-filter-wrap">
            <MapPin aria-hidden="true" />
            <select
              class="gym-filter"
              aria-label="Gym filter"
              value={settings.activeGymId}
              onChange={(event) =>
                updateSettings({ ...settings, activeGymId: event.currentTarget.value as AppSettings['activeGymId'] })
              }
            >
              <option value="all">All gyms</option>
              {gyms.map((gym) => (
                <option key={gym.id} value={gym.id}>
                  {gym.name}
                </option>
              ))}
            </select>
            <ChevronDown class="select-chevron" aria-hidden="true" />
          </div>
          <button class="icon-button" type="button" aria-label="Settings" title="Settings" onClick={() => setSheet({ type: 'settings' })}>
            <Settings />
          </button>
        </div>
      </header>

      <section class="page-intro">
        <div>
          <p class="eyebrow">Progressive overload</p>
          <h1>Training</h1>
          <p class="intro-meta">
            <span>{activeGymName}</span>
            <span aria-hidden="true">/</span>
            <span>{visibleExercises.length} {visibleExercises.length === 1 ? 'exercise' : 'exercises'}</span>
          </p>
        </div>
        <button class="add-command" type="button" onClick={() => setSheet({ type: 'exercise' })}>
          <Plus aria-hidden="true" />
          <span>Add exercise</span>
        </button>
      </section>

      <div class="home-layout">
        <section class="exercise-section" aria-labelledby="exercise-heading">
          <header class="section-heading">
            <h2 id="exercise-heading">Exercises</h2>
            <span>Last performance</span>
          </header>

          {isLoading ? (
            <div class="exercise-list" aria-label="Loading exercises" aria-busy="true">
              {[0, 1, 2, 3].map((item) => <div class="exercise-skeleton" key={item} />)}
            </div>
          ) : (
            <div class="exercise-list" aria-label="Exercises">
              {visibleExercises.map((exercise, index) => {
                const latest = findLatestLog(exercise.id, logEntries);
                const summary = latest ? formatLog(latest, settings.weightUnit) : '';
                return (
                  <article
                    key={exercise.id}
                    class={`exercise-row ${highlightedExerciseId === exercise.id ? 'is-highlighted' : ''}`}
                  >
                    <button
                      class="exercise-row-action"
                      type="button"
                      onClick={() => setSheet({ type: 'log', exercise })}
                      aria-label={`Log ${exercise.name}`}
                    >
                      <span class="exercise-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      <span class="exercise-row-content">
                        <span class="exercise-name">{exercise.name}</span>
                        {latest && summary ? (
                          <span class="last-log">
                            <strong>{summary}</strong>
                            <span>Last time, {formatRelativeTime(latest.createdAt)}</span>
                          </span>
                        ) : (
                          <span class="last-log muted">No sessions yet</span>
                        )}
                      </span>
                      <span class="row-disclosure" aria-hidden="true"><ChevronRight /></span>
                    </button>
                    <button class="row-edit" type="button" aria-label={`Edit ${exercise.name}`} title={`Edit ${exercise.name}`} onClick={(event) => {
                      event.stopPropagation();
                      setSheet({ type: 'exercise', exercise });
                    }}>
                      <Pencil />
                    </button>
                  </article>
                );
              })}
            </div>
          )}

          {!isLoading && !hasAnyExercise && (
            <section class="empty-state">
              <span class="empty-mark" aria-hidden="true"><Dumbbell /></span>
              <p class="eyebrow">Your training list</p>
              <h2>Start with one exercise.</h2>
              <p>Nudge will remember the numbers for your next session.</p>
              <button class="primary-button" type="button" onClick={() => setSheet({ type: 'exercise' })}>
                <Plus aria-hidden="true" />
                Add exercise
              </button>
            </section>
          )}

          {!isLoading && hasAnyExercise && visibleExercises.length === 0 && (
            <section class="empty-state">
              <span class="empty-mark" aria-hidden="true"><MapPin /></span>
              <p class="eyebrow">{activeGymName}</p>
              <h2>No exercises here yet.</h2>
              <p>Add one for this gym or switch the location filter.</p>
              <button class="primary-button" type="button" onClick={() => setSheet({ type: 'exercise' })}>
                <Plus aria-hidden="true" />
                Add exercise
              </button>
            </section>
          )}
        </section>

        <aside class="recent-panel" aria-labelledby="recent-heading">
          <header class="section-heading">
            <h2 id="recent-heading">Recent sessions</h2>
            <Clock3 aria-hidden="true" />
          </header>
          {recentEntries.length > 0 ? (
            <ol class="recent-list">
              {recentEntries.map((entry) => {
                const exercise = exercises.find((item) => item.id === entry.exerciseId);
                return (
                  <li key={entry.id}>
                    <div>
                      <strong>{exercise?.name ?? 'Archived exercise'}</strong>
                      <span>{formatLog(entry, settings.weightUnit) || 'Empty log'}</span>
                    </div>
                    <time dateTime={new Date(entry.createdAt).toISOString()}>{formatRelativeTime(entry.createdAt)}</time>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div class="recent-empty">
              <p>No entries yet.</p>
              <span>Your latest sessions will collect here.</span>
            </div>
          )}
        </aside>
      </div>

      {hasAnyExercise && !isLoading && (
        <button class="fab" type="button" aria-label="Add exercise" onClick={() => setSheet({ type: 'exercise' })}>
          <Plus />
        </button>
      )}

      {sheet.type === 'log' && (
        <LogSheet
          exercise={sheet.exercise}
          gyms={gyms}
          settings={settings}
          logEntries={logEntries}
          onClose={() => setSheet({ type: 'none' })}
          onDelete={async (id) => {
            await deleteLogEntry(id);
            await refresh();
          }}
          onSave={async (entry) => {
            await saveLogEntry(entry);
            await refresh();
            setSheet({ type: 'none' });
            setHighlightedExerciseId(entry.exerciseId);
            showToast('Session logged');
            window.setTimeout(() => setHighlightedExerciseId(null), 900);
          }}
        />
      )}

      {sheet.type === 'exercise' && (
        <ExerciseSheet
          exercise={sheet.exercise}
          gyms={gyms}
          onClose={() => setSheet({ type: 'none' })}
          onCreateGym={async (name) => {
            const gym: Gym = { id: createId(), name, createdAt: Date.now() };
            await saveGym(gym);
            await refresh();
            return gym;
          }}
          onSave={async (exercise) => {
            await saveExercise(exercise);
            await refresh();
            setSheet({ type: 'none' });
          }}
        />
      )}

      {sheet.type === 'settings' && (
        <SettingsSheet
          gyms={gyms}
          exercises={exercises}
          settings={settings}
          onClose={() => setSheet({ type: 'none' })}
          onSettingsChange={updateSettings}
          onSaveGym={async (gym) => {
            await saveGym(gym);
            await refresh();
          }}
          onDeleteGym={handleDeleteGym}
          onSaveExercise={async (exercise) => {
            await saveExercise(exercise);
            await refresh();
          }}
          onExport={async () => {
            const payload = await exportData(settings);
            const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `nudge-backup-${new Date().toISOString().slice(0, 10)}.json`;
            anchor.click();
            URL.revokeObjectURL(url);
          }}
          onImport={async (file) => {
            try {
              const text = await file.text();
              const payload = JSON.parse(text);
              const ok = window.confirm('Import this backup? It will replace the data currently on this device.');
              if (!ok) return;
              await importData(payload);
              setSettings(loadSettings());
              await refresh();
              showToast('Import complete');
            } catch (error) {
              window.alert(error instanceof Error ? error.message : 'Import failed.');
            }
          }}
        />
      )}

      {toast && <div class="toast" role="status"><Check aria-hidden="true" />{toast}</div>}
    </main>
  );
}

function LogSheet({
  exercise,
  gyms,
  settings,
  logEntries,
  onClose,
  onSave,
  onDelete
}: {
  exercise: Exercise;
  gyms: Gym[];
  settings: AppSettings;
  logEntries: LogEntry[];
  onClose: () => void;
  onSave: (entry: LogEntry) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const latest = findLatestLog(exercise.id, logEntries);
  const history = logEntries
    .filter((entry) => entry.exerciseId === exercise.id)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20);
  const logGymId = resolveLogGym(exercise, gyms, settings.activeGymId);
  const logGym = gyms.find((gym) => gym.id === logGymId);
  const [draft, setDraft] = useState<DraftValues>({
    weight: latest?.weight !== null && latest?.weight !== undefined ? String(latest.weight) : '',
    reps: latest?.reps !== null && latest?.reps !== undefined ? String(latest.reps) : '',
    sets: latest?.sets !== null && latest?.sets !== undefined ? String(latest.sets) : ''
  });
  const [historyOpen, setHistoryOpen] = useState(false);

  function parseValue(value: string) {
    if (value.trim() === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return (
    <BottomSheet onClose={onClose} title={exercise.name} eyebrow={logGym?.name ?? 'No gym'}>
      <div class="log-context">
        <span>Last time</span>
        {latest ? (
          <p>
            <strong>{formatLog(latest, settings.weightUnit) || 'Empty log'}</strong>
            <span>{formatRelativeTime(latest.createdAt)}</span>
          </p>
        ) : (
          <p><strong>First session</strong><span>Set a starting point</span></p>
        )}
      </div>
      <div class="stepper-stack">
        <Stepper
          label={`Weight (${settings.weightUnit})`}
          value={draft.weight}
          step={2.5}
          onChange={(weight) => setDraft({ ...draft, weight })}
        />
        <Stepper label="Reps" value={draft.reps} step={1} onChange={(reps) => setDraft({ ...draft, reps })} />
        <Stepper label="Sets" value={draft.sets} step={1} onChange={(sets) => setDraft({ ...draft, sets })} />
      </div>

      <button
        class="primary-button log-button"
        type="button"
        onClick={() =>
          onSave({
            id: createId(),
            exerciseId: exercise.id,
            gymId: logGymId,
            weight: parseValue(draft.weight),
            reps: parseValue(draft.reps),
            sets: parseValue(draft.sets),
            createdAt: Date.now()
          })
        }
      >
        <Check aria-hidden="true" />
        Log set
      </button>

      <section class="history-panel">
        <button class="plain-row-button" type="button" onClick={() => setHistoryOpen(!historyOpen)}>
          <span><Clock3 aria-hidden="true" /> History</span>
          <ChevronDown class={historyOpen ? 'is-open' : ''} aria-hidden="true" />
        </button>
        {historyOpen && (
          <div class="history-list">
            {history.length === 0 && <p class="subtle">No entries yet.</p>}
            {history.map((entry) => (
              <div class="history-row" key={entry.id}>
                <div>
                  <strong>{formatLog(entry, settings.weightUnit) || 'Empty log'}</strong>
                  <span>{formatDateTime(entry.createdAt)}</span>
                </div>
                <button class="danger-button icon-only" type="button" aria-label={`Delete log from ${formatDateTime(entry.createdAt)}`} title="Delete log" onClick={() => onDelete(entry.id)}>
                  <Trash2 aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </BottomSheet>
  );
}

function Stepper({
  label,
  value,
  step,
  onChange
}: {
  label: string;
  value: string;
  step: number;
  onChange: (value: string) => void;
}) {
  const [pulse, setPulse] = useState(false);

  function bump(direction: -1 | 1) {
    const current = value.trim() === '' ? 0 : Number(value);
    const next = Math.max(0, (Number.isFinite(current) ? current : 0) + step * direction);
    onChange(formatNumber(next));
    setPulse(false);
    window.requestAnimationFrame(() => setPulse(true));
  }

  return (
    <label class="stepper">
      <span>{label}</span>
      <div class="stepper-control">
        <button type="button" aria-label={`Decrease ${label}`} onClick={() => bump(-1)}>
          <Minus aria-hidden="true" />
        </button>
        <input
          class={pulse ? 'pulse' : ''}
          value={value}
          inputMode="decimal"
          placeholder="-"
          aria-label={label}
          onAnimationEnd={() => setPulse(false)}
          onInput={(event) => onChange(event.currentTarget.value.replace(/[^\d.]/g, ''))}
        />
        <button type="button" aria-label={`Increase ${label}`} onClick={() => bump(1)}>
          <Plus aria-hidden="true" />
        </button>
      </div>
    </label>
  );
}

function ExerciseSheet({
  exercise,
  gyms,
  onClose,
  onCreateGym,
  onSave
}: {
  exercise?: Exercise;
  gyms: Gym[];
  onClose: () => void;
  onCreateGym: (name: string) => Promise<Gym>;
  onSave: (exercise: Exercise) => Promise<void>;
}) {
  const [name, setName] = useState(exercise?.name ?? '');
  const [availableEverywhere, setAvailableEverywhere] = useState(!exercise || exercise.gymIds.length === 0);
  const [selectedGymIds, setSelectedGymIds] = useState<string[]>(exercise?.gymIds ?? []);
  const [newGymName, setNewGymName] = useState('');

  async function addGym() {
    const trimmed = newGymName.trim();
    if (!trimmed) return;
    const gym = await onCreateGym(trimmed);
    setNewGymName('');
    setAvailableEverywhere(false);
    setSelectedGymIds([...selectedGymIds, gym.id]);
  }

  const canSave = name.trim().length > 0 && (availableEverywhere || selectedGymIds.length > 0);

  return (
    <BottomSheet onClose={onClose} title={exercise ? 'Edit exercise' : 'Add exercise'}>
      <div class="form-stack">
        <label class="field">
          <span>Exercise name</span>
          <input value={name} placeholder="Dumbbell curl" onInput={(event) => setName(event.currentTarget.value)} />
        </label>

        <label class="toggle-row">
          <input
            type="checkbox"
            checked={availableEverywhere}
            onChange={(event) => setAvailableEverywhere(event.currentTarget.checked)}
          />
          <span>Available at all gyms</span>
        </label>

        <div class={`gym-checks ${availableEverywhere ? 'is-disabled' : ''}`} aria-label="Gym availability">
          {gyms.length === 0 && <p class="subtle">No gyms yet.</p>}
          {gyms.map((gym) => (
            <label class="check-pill" key={gym.id}>
              <input
                type="checkbox"
                disabled={availableEverywhere}
                checked={selectedGymIds.includes(gym.id)}
                onChange={(event) => {
                  if (event.currentTarget.checked) {
                    setSelectedGymIds([...selectedGymIds, gym.id]);
                  } else {
                    setSelectedGymIds(selectedGymIds.filter((id) => id !== gym.id));
                  }
                }}
              />
              <span>{gym.name}</span>
            </label>
          ))}
        </div>

        <div class="inline-create">
          <input value={newGymName} placeholder="New gym" onInput={(event) => setNewGymName(event.currentTarget.value)} />
          <button type="button" onClick={addGym} disabled={!newGymName.trim()}>
            <Plus aria-hidden="true" />
            Add
          </button>
        </div>

        <button
          class="primary-button"
          type="button"
          disabled={!canSave}
          onClick={() =>
            onSave({
              id: exercise?.id ?? createId(),
              name: name.trim(),
              gymIds: availableEverywhere ? [] : selectedGymIds,
              createdAt: exercise?.createdAt ?? Date.now(),
              archived: exercise?.archived ?? false
            })
          }
        >
          <Check aria-hidden="true" />
          Save
        </button>

        {exercise && (
          <button
            class="danger-link"
            type="button"
            onClick={() => onSave({ ...exercise, archived: true })}
          >
            <Archive aria-hidden="true" />
            Archive exercise
          </button>
        )}
      </div>
    </BottomSheet>
  );
}

function SettingsSheet({
  gyms,
  exercises,
  settings,
  onClose,
  onSettingsChange,
  onSaveGym,
  onDeleteGym,
  onSaveExercise,
  onExport,
  onImport
}: {
  gyms: Gym[];
  exercises: Exercise[];
  settings: AppSettings;
  onClose: () => void;
  onSettingsChange: (settings: AppSettings) => void;
  onSaveGym: (gym: Gym) => Promise<void>;
  onDeleteGym: (id: string) => Promise<void>;
  onSaveExercise: (exercise: Exercise) => Promise<void>;
  onExport: () => Promise<void>;
  onImport: (file: File) => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const archived = exercises.filter((exercise) => exercise.archived);

  return (
    <BottomSheet onClose={onClose} title="Settings">
      <div class="settings-stack">
        <section class="settings-section">
          <h2><SlidersHorizontal aria-hidden="true" /> Weight unit</h2>
          <div class="segmented">
            {(['kg', 'lb'] as const).map((unit) => (
              <button
                type="button"
                class={settings.weightUnit === unit ? 'is-active' : ''}
                onClick={() => onSettingsChange({ ...settings, weightUnit: unit })}
              >
                {unit}
              </button>
            ))}
          </div>
        </section>

        <section class="settings-section">
          <h2><MapPin aria-hidden="true" /> Gyms</h2>
          <div class="manage-list">
            {gyms.length === 0 && <p class="subtle">No gyms yet.</p>}
            {gyms.map((gym) => (
              <GymEditor key={gym.id} gym={gym} onSave={onSaveGym} onDelete={onDeleteGym} />
            ))}
          </div>
        </section>

        <section class="settings-section">
          <h2><Database aria-hidden="true" /> Data</h2>
          <div class="button-grid">
            <button type="button" onClick={onExport}><Download aria-hidden="true" /> Export</button>
            <button type="button" onClick={() => fileRef.current?.click()}><Upload aria-hidden="true" /> Import</button>
          </div>
          <input
            ref={fileRef}
            class="visually-hidden"
            type="file"
            accept="application/json"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) onImport(file);
              event.currentTarget.value = '';
            }}
          />
        </section>

        <section class="settings-section">
          <h2><Archive aria-hidden="true" /> Archived exercises</h2>
          <div class="manage-list">
            {archived.length === 0 && <p class="subtle">Nothing archived.</p>}
            {archived.map((exercise) => (
              <div class="manage-row" key={exercise.id}>
                <span>{exercise.name}</span>
                <button type="button" onClick={() => onSaveExercise({ ...exercise, archived: false })}>
                  <ArchiveRestore aria-hidden="true" />
                  Restore
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </BottomSheet>
  );
}

function GymEditor({
  gym,
  onSave,
  onDelete
}: {
  gym: Gym;
  onSave: (gym: Gym) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState(gym.name);
  return (
    <div class="manage-row">
      <input value={name} onInput={(event) => setName(event.currentTarget.value)} aria-label={`${gym.name} name`} />
      <button class="icon-only" type="button" aria-label={`Save ${gym.name}`} title="Save gym" onClick={() => onSave({ ...gym, name: name.trim() || gym.name })}>
        <Check aria-hidden="true" />
      </button>
      <button class="danger-button icon-only" type="button" aria-label={`Delete ${gym.name}`} title="Delete gym" onClick={() => onDelete(gym.id)}>
        <Trash2 aria-hidden="true" />
      </button>
    </div>
  );
}

function BottomSheet({
  title,
  eyebrow,
  children,
  onClose
}: {
  title: string;
  eyebrow?: string;
  children: preact.ComponentChildren;
  onClose: () => void;
}) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.body.classList.add('sheet-is-open');
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('sheet-is-open');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div class="sheet-layer" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
      <button class="sheet-backdrop" aria-label="Close" type="button" onClick={onClose} />
      <section class="bottom-sheet">
        <div class="sheet-handle" />
        <header class="sheet-header">
          <div>
            {eyebrow && <p>{eyebrow}</p>}
            <h1 id="sheet-title">{title}</h1>
          </div>
          <button class="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

render(<App />, document.getElementById('app')!);
