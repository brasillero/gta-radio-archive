interface RadioMemory {
  band: string;
  station: string;
  track: string | null;
}

const KEY = "archive-radio";

function read(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // The tuner still works when browser storage is unavailable.
  }
}

function isMemory(value: unknown): value is RadioMemory {
  return typeof value === "object" && value !== null
    && "band" in value && typeof value.band === "string"
    && "station" in value && typeof value.station === "string"
    && "track" in value && (typeof value.track === "string" || value.track === null);
}

export function recallRadio(defaultBand: string, multi: boolean, currentHref?: string) {
  const entry: unknown = history.state?.archiveRadio;
  if (isMemory(entry)) return entry;
  try {
    const band = multi ? read(`${KEY}:home`) ?? defaultBand : defaultBand;
    const recent: unknown = JSON.parse(read(`${KEY}:${band}`) ?? "null");
    if (isMemory(recent) && (!currentHref || recent.station === currentHref)) {
      return recent;
    }
  } catch {
    // Ignore storage written by another build of the archive.
  }
  return null;
}

export function rememberRadio(memory: RadioMemory, multi: boolean) {
  history.replaceState({ ...history.state, archiveRadio: memory }, "");
  store(`${KEY}:${memory.band}`, JSON.stringify(memory));
  if (multi) store(`${KEY}:home`, memory.band);
}
