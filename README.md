# Nudge

Nudge is a minimalist, offline-first progressive overload tracker. It is built for fast logging: tap an exercise, optionally bump a number, then tap `Log it`.

## Run

```bash
npm install
npm run dev
```

For a production PWA check:

```bash
npm run build
npm run preview
```

## Data model

Nudge stores all app data locally in IndexedDB using three object stores:

```ts
Gym {
  id: string
  name: string
  createdAt: number
}

Exercise {
  id: string
  name: string
  gymIds: string[]
  createdAt: number
  archived: boolean
}

LogEntry {
  id: string
  exerciseId: string
  gymId: string | null
  weight: number | null
  reps: number | null
  sets: number | null
  createdAt: number
}
```

`gymIds: []` means an exercise is available at all gyms. Weight, reps, and sets are optional per log entry.

The active gym filter and display unit are local settings stored in `localStorage`; the raw logged number is unchanged when switching between `kg` and `lb`.

## Export and import

Settings includes `Export data`, which downloads a JSON backup containing:

- app/schema metadata
- local settings
- all gyms
- all exercises
- all log entries

`Import data` reads a Nudge JSON backup and replaces the current local data on this device after confirmation.

## Install as PWA

Build and serve the production app with `npm run build && npm run preview`, then open it in a browser that supports installation. Use the browser's install action. After the first production load, the app shell is cached by the service worker and works offline.
