/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Where the code of a notebook or of a document's cells runs: in the app
 * (Pyodide, Python compiled to WebAssembly, no server and no account), on
 * this machine (a Jupyter server the app starts with the person's own
 * Python) or on a cloud runtime of Datalayer.
 *
 * Here: the three sources, how each is said, the groups the picker shows,
 * a source read from what the picker's `<select>` holds, the cloud runtime
 * a space notebook starts with, the local Jupyter server as the main
 * process tells it, and the Pyodide files shipped with the app. Mapping a
 * source to a Jupyter service manager is the renderer's
 * (`renderer/services/kernelSources`).
 *
 * Pure: no Electron, no React, no Jupyter package.
 *
 * @module shared/kernelSources
 */

/** The kinds of source, in the order the picker lists them. */
export const KERNEL_SOURCE_TYPES = ['pyodide', 'local', 'cloud'] as const;

/** One of the kinds. */
export type KernelSourceType = (typeof KERNEL_SOURCE_TYPES)[number];

/** What is needed of a cloud runtime to run code on it. */
export interface CloudRuntimeFacts {
  uid: string;
  /** What the runtime is addressed by. */
  runtimeName: string;
  /** Its Jupyter server's URL. */
  ingress: string;
  /** Its Jupyter server's token. */
  token: string;
}

/** Where code runs. */
export type KernelSource =
  | { type: 'pyodide' }
  | { type: 'local' }
  | ({ type: 'cloud' } & CloudRuntimeFacts);

/** What the picker and the pages say of the sources. */
export const KERNEL_SOURCE_WORDS = {
  groups: {
    pyodide: 'In the app (Pyodide)',
    local: 'This machine',
    cloud: 'Cloud runtimes',
  } satisfies Record<KernelSourceType, string>,
  pyodide: 'Python in the app (Pyodide)',
  local: 'Python on this machine (Jupyter)',
  placeholder: 'Pick where the code runs',
  label: 'Where the code runs',
  noCloud: 'No cloud runtime is running',
  signedOut: 'Sign in to use a cloud runtime',
  pick: 'Pick where the code runs first: in the app (Pyodide), on this machine, or on a cloud runtime.',
  connecting: (said: string): string => `Starting ${said}…`,
  failed: (said: string, why: string): string =>
    `${said} did not start: ${why}`,
  expired: (name: string): string =>
    `The cloud runtime ${name} ended: pick where the code runs again.`,
  signedOutLeft: (name: string): string =>
    `You signed out: the cloud runtime ${name} is not used any more. Pick where the code runs again.`,
} as const;

/** What the picker's `<select>` holds for no source. */
export const NO_KERNEL_SOURCE = 'none';

/**
 * What names a source: the value of its entry in the picker, and what an
 * editor is rebuilt on when it changes.
 *
 * @param source - The source, or null for none.
 *
 * @returns `none`, `pyodide`, `local` or `cloud:<runtime name>`.
 */
export function kernelSourceKey(source: KernelSource | null): string {
  if (!source) {
    return NO_KERNEL_SOURCE;
  }
  return source.type === 'cloud' ? `cloud:${source.runtimeName}` : source.type;
}

/**
 * How a source is said in a sentence.
 *
 * @param source - The source.
 *
 * @returns *Python in the app (Pyodide)*, *Python on this machine (Jupyter)*, or the cloud runtime's name.
 */
export function kernelSourceSaid(source: KernelSource): string {
  if (source.type === 'cloud') {
    return `the cloud runtime ${source.runtimeName}`;
  }
  return KERNEL_SOURCE_WORDS[source.type];
}

/** A cloud runtime as Datalayer lists it: what is read of it here. */
export interface ListedRuntime {
  uid?: string;
  runtimeName?: string;
  ingress?: string;
  token?: string;
  givenName?: string;
  environmentTitle?: string;
  startedAt?: string;
  expiredAt?: string;
}

/**
 * The source a listed cloud runtime is.
 *
 * @param runtime - The runtime, as Datalayer lists it.
 *
 * @returns The source; null when the runtime has no name, no URL or no token to run code with.
 */
export function cloudSourceOf(runtime: ListedRuntime): KernelSource | null {
  const { uid, runtimeName, ingress, token } = runtime;
  if (!runtimeName || !ingress || !token) {
    return null;
  }
  return {
    type: 'cloud',
    uid: uid ?? runtimeName,
    runtimeName,
    ingress,
    token,
  };
}

const timeOf = (iso: string | undefined): number =>
  iso ? new Date(iso).getTime() : Number.NaN;

/**
 * The cloud runtimes code can run on now: each with a name, a URL and a
 * token, not ended, the one started last first.
 *
 * @param runtimes - The runtimes, as Datalayer lists them.
 * @param now - The moment, in ms.
 *
 * @returns The runtimes kept.
 */
export function liveRuntimes<T extends ListedRuntime>(
  runtimes: readonly T[],
  now: number
): T[] {
  return runtimes
    .filter(runtime => {
      if (!cloudSourceOf(runtime)) {
        return false;
      }
      if (runtime.expiredAt) {
        const ends = timeOf(runtime.expiredAt);
        return Number.isFinite(ends) && ends > now;
      }
      return true;
    })
    .sort((a, b) => {
      const [first, second] = [timeOf(b.startedAt), timeOf(a.startedAt)];
      return (
        (Number.isFinite(first) ? first : Number.NEGATIVE_INFINITY) -
        (Number.isFinite(second) ? second : Number.NEGATIVE_INFINITY)
      );
    });
}

/**
 * The source a space notebook or document starts with: the live cloud
 * runtime started last.
 *
 * @param runtimes - The runtimes, as Datalayer lists them.
 * @param now - The moment, in ms.
 *
 * @returns The source; null when no cloud runtime is live.
 */
export function defaultCloudSource(
  runtimes: readonly ListedRuntime[],
  now: number
): KernelSource | null {
  const [newest] = liveRuntimes(runtimes, now);
  return newest ? cloudSourceOf(newest) : null;
}

/**
 * How long a cloud runtime still has, said short.
 *
 * @param expiredAt - When it ends, ISO 8601.
 * @param now - The moment, in ms.
 *
 * @returns `45m`, `2h`, `2h 5m`; empty when the end is not known.
 */
export function remainingSaid(
  expiredAt: string | undefined,
  now: number
): string {
  const ends = timeOf(expiredAt);
  if (!Number.isFinite(ends)) {
    return '';
  }
  const minutes = Math.floor(Math.max(0, ends - now) / 60_000);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
}

/**
 * A cloud runtime's entry in the picker.
 *
 * @param runtime - The runtime.
 * @param now - The moment, in ms.
 *
 * @returns `<name> - <environment> (<time left>)`.
 */
export function cloudRuntimeSaid(runtime: ListedRuntime, now: number): string {
  const name = runtime.givenName || runtime.runtimeName || '';
  const environment = runtime.environmentTitle
    ? ` - ${runtime.environmentTitle}`
    : '';
  const remaining = remainingSaid(runtime.expiredAt, now);
  return `${name}${environment}${remaining ? ` (${remaining})` : ''}`;
}

/**
 * The source the picker's `<select>` names.
 *
 * @param key - The value picked ({@link kernelSourceKey}).
 * @param runtimes - The cloud runtimes listed.
 *
 * @returns The source; null for a value that names none.
 */
export function kernelSourceOfKey(
  key: string,
  runtimes: readonly ListedRuntime[]
): KernelSource | null {
  if (key === 'pyodide' || key === 'local') {
    return { type: key };
  }
  if (!key.startsWith('cloud:')) {
    return null;
  }
  const runtime = runtimes.find(
    one => one.runtimeName === key.slice('cloud:'.length)
  );
  return runtime ? cloudSourceOf(runtime) : null;
}

// ---------------------------------------------------------------------------
// This machine
// ---------------------------------------------------------------------------

/** The Jupyter server the app runs on this machine for a folder. */
export interface LocalJupyterInfo {
  /** The folder its kernels start in. */
  folder: string;
  /** `http://127.0.0.1:<port>`. */
  url: string;
  /** The token it was started with: random, this launch's. */
  token: string;
  /** The Python it runs with. */
  python: string;
  /** Its `jupyter_server` version. */
  version: string;
}

/** What installs what a local kernel needs. */
export const LOCAL_JUPYTER_INSTALL = 'pip install jupyter_server ipykernel';

/** What is said when this machine cannot run a kernel. */
export const LOCAL_JUPYTER_WORDS = {
  noPython:
    'No Python was found on this machine. Install Python 3, then `' +
    LOCAL_JUPYTER_INSTALL +
    '`; or set "pythonPath" in the app’s settings.json to the Python to use.',
  noJupyter: (pythons: readonly string[]): string =>
    `No Jupyter is installed on this machine: ${pythons.join(', ')} ${
      pythons.length === 1 ? 'has' : 'have'
    } no jupyter_server with ipykernel. Run \`${LOCAL_JUPYTER_INSTALL}\` with the Python to use; or set "pythonPath" in the app’s settings.json to a Python that has them.`,
} as const;

// ---------------------------------------------------------------------------
// Pyodide
// ---------------------------------------------------------------------------

/** The folder of the renderer's static files that holds Pyodide. */
export const PYODIDE_FOLDER = 'pyodide';

/** The file that lists what the folder holds, written when the files are fetched. */
export const PYODIDE_MANIFEST = 'manifest.json';

/** What `scripts/fetch-pyodide.mjs` writes beside the files. */
export interface PyodideManifest {
  /** Pyodide's version. */
  version: string;
  /** Pyodide's entry, a module: `pyodide.mjs`. */
  entry: string;
  /** The piplite wheel, under the folder. */
  pipliteWheel: string;
  /** The index of the wheels shipped, under the folder. */
  index: string;
  /** The packages of Pyodide's lock loaded with it. */
  packages: string[];
}

/** The key of the lite kernel's settings in the page's `litePluginSettings`. */
export const PYODIDE_KERNEL_PLUGIN =
  '@datalayer/jupyter-react/pyodide-kernel-extension:kernel';

/**
 * A manifest read at the boundary.
 *
 * @param value - What `manifest.json` holds, parsed.
 *
 * @returns The manifest.
 */
export function readPyodideManifest(value: unknown): PyodideManifest {
  const read = (value ?? {}) as Record<string, unknown>;
  for (const name of ['version', 'entry', 'pipliteWheel', 'index']) {
    if (typeof read[name] !== 'string' || !read[name]) {
      throw new Error(`Pyodide's manifest.json has no ${name}.`);
    }
  }
  if (
    !Array.isArray(read.packages) ||
    !read.packages.every(name => typeof name === 'string')
  ) {
    throw new Error("Pyodide's manifest.json has no list of packages.");
  }
  return read as unknown as PyodideManifest;
}

/**
 * The lite kernel's settings for the Pyodide shipped with the app: every
 * URL under the app's own folder, the packages of the kernel loaded from
 * it, and no fallback to PyPI: the kernel starts with no other host.
 *
 * @param manifest - What the folder holds.
 * @param base - The folder's URL, with its trailing slash.
 *
 * @returns What `litePluginSettings` holds under {@link PYODIDE_KERNEL_PLUGIN}.
 */
export function pyodideKernelSettings(
  manifest: PyodideManifest,
  base: string
): {
  pyodideUrl: string;
  pipliteWheelUrl: string;
  pipliteUrls: string[];
  disablePyPIFallback: true;
  loadPyodideOptions: { packages: string[] };
} {
  return {
    pyodideUrl: `${base}${manifest.entry}`,
    pipliteWheelUrl: `${base}${manifest.pipliteWheel}`,
    pipliteUrls: [`${base}${manifest.index}`],
    disablePyPIFallback: true,
    loadPyodideOptions: { packages: [...manifest.packages] },
  };
}

/** What is said when the app's build holds no Pyodide. */
export const PYODIDE_MISSING =
  'Pyodide is not in this build of the app: `npm run pyodide:fetch` puts its files in resources/pyodide.';
