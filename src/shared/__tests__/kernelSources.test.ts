/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Where code runs: the three sources and how each is named, the cloud
 * runtime a space editor starts with, a source read from the picker, the
 * settings of the Pyodide shipped with the app, and the files the fetch
 * script ships.
 */

import { describe, expect, it } from 'vitest';
import {
  cloudRuntimeSaid,
  cloudSourceOf,
  defaultCloudSource,
  KERNEL_SOURCE_TYPES,
  KERNEL_SOURCE_WORDS,
  kernelSourceKey,
  kernelSourceOfKey,
  kernelSourceSaid,
  liveRuntimes,
  LOCAL_JUPYTER_WORDS,
  pyodideKernelSettings,
  readPyodideManifest,
  remainingSaid,
} from '../kernelSources';
import {
  closureOf,
  indexOf,
  LOCK_PACKAGES,
  manifestOf,
  WHEELS,
} from '../../../scripts/fetch-pyodide.mjs';

const NOW = Date.parse('2030-01-01T12:00:00Z');
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const runtime = (name: string, started: number, ends?: number) => ({
  uid: `uid-${name}`,
  runtimeName: name,
  ingress: `https://run.example/${name}`,
  token: `token-${name}`,
  givenName: `Given ${name}`,
  environmentTitle: 'Python CPU',
  startedAt: at(started),
  ...(ends === undefined ? {} : { expiredAt: at(ends) }),
});

describe('the sources', () => {
  it('are Pyodide, this machine and the cloud, said in three groups', () => {
    expect(KERNEL_SOURCE_TYPES).toEqual(['pyodide', 'local', 'cloud']);
    expect(KERNEL_SOURCE_WORDS.groups).toEqual({
      pyodide: 'In the app (Pyodide)',
      local: 'This machine',
      cloud: 'Cloud runtimes',
    });
  });

  it('names a source by a key, and says it', () => {
    expect(kernelSourceKey(null)).toBe('none');
    expect(kernelSourceKey({ type: 'pyodide' })).toBe('pyodide');
    expect(kernelSourceKey({ type: 'local' })).toBe('local');
    const cloud = cloudSourceOf(runtime('r1', 0));
    expect(kernelSourceKey(cloud)).toBe('cloud:r1');
    expect(kernelSourceSaid({ type: 'pyodide' })).toBe(
      'Python in the app (Pyodide)'
    );
    expect(kernelSourceSaid(cloud!)).toBe('the cloud runtime r1');
  });

  it('reads a source from what the picker holds', () => {
    const listed = [runtime('r1', 0)];
    expect(kernelSourceOfKey('pyodide', listed)).toEqual({ type: 'pyodide' });
    expect(kernelSourceOfKey('local', listed)).toEqual({ type: 'local' });
    expect(kernelSourceOfKey('cloud:r1', listed)).toEqual({
      type: 'cloud',
      uid: 'uid-r1',
      runtimeName: 'r1',
      ingress: 'https://run.example/r1',
      token: 'token-r1',
    });
    expect(kernelSourceOfKey('cloud:gone', listed)).toBeNull();
    expect(kernelSourceOfKey('none', listed)).toBeNull();
  });
});

describe('the cloud runtimes', () => {
  it('keeps the live ones with a name, a URL and a token, the newest first', () => {
    const listed = [
      runtime('old', -60, 30),
      runtime('ended', -10, -1),
      { ...runtime('no-token', -5), token: '' },
      runtime('new', -1, 30),
      runtime('endless', -30),
    ];
    expect(liveRuntimes(listed, NOW).map(one => one.runtimeName)).toEqual([
      'new',
      'endless',
      'old',
    ]);
    expect(defaultCloudSource(listed, NOW)).toMatchObject({
      type: 'cloud',
      runtimeName: 'new',
    });
    expect(defaultCloudSource([runtime('ended', -10, -1)], NOW)).toBeNull();
    expect(defaultCloudSource([], NOW)).toBeNull();
  });

  it('says a runtime with its environment and the time it has left', () => {
    expect(remainingSaid(at(45), NOW)).toBe('45m');
    expect(remainingSaid(at(120), NOW)).toBe('2h');
    expect(remainingSaid(at(125), NOW)).toBe('2h 5m');
    expect(remainingSaid(undefined, NOW)).toBe('');
    expect(cloudRuntimeSaid(runtime('r1', 0, 45), NOW)).toBe(
      'Given r1 - Python CPU (45m)'
    );
  });
});

describe('this machine', () => {
  it('says what to install when no Python has Jupyter', () => {
    expect(LOCAL_JUPYTER_WORDS.noPython).toContain(
      'pip install jupyter_server ipykernel'
    );
    expect(LOCAL_JUPYTER_WORDS.noJupyter(['/usr/bin/python3'])).toBe(
      'No Jupyter is installed on this machine: /usr/bin/python3 has no jupyter_server with ipykernel. Run `pip install jupyter_server ipykernel` with the Python to use; or set "pythonPath" in the app’s settings.json to a Python that has them.'
    );
  });
});

describe('Pyodide', () => {
  it('points the kernel at the app’s own files, and at no other host', () => {
    const manifest = readPyodideManifest(manifestOf());
    const settings = pyodideKernelSettings(
      manifest,
      'file:///app/dist/renderer/pyodide/'
    );
    expect(settings).toEqual({
      pyodideUrl: 'file:///app/dist/renderer/pyodide/pyodide.mjs',
      pipliteWheelUrl:
        'file:///app/dist/renderer/pyodide/pypi/piplite-0.5.1-py3-none-any.whl',
      pipliteUrls: ['file:///app/dist/renderer/pyodide/pypi/all.json'],
      disablePyPIFallback: true,
      loadPyodideOptions: {
        packages: ['micropip', 'ssl', 'sqlite3', 'ipython'],
      },
    });
    expect(JSON.stringify(settings)).not.toMatch(/https?:/);
  });

  it('refuses a manifest that does not say what the folder holds', () => {
    expect(() => readPyodideManifest({})).toThrow('no version');
    expect(() =>
      readPyodideManifest({ ...manifestOf(), packages: 'ipython' })
    ).toThrow('no list of packages');
  });

  it('ships every package the kernel loads, with what each depends on', () => {
    const lock = {
      packages: {
        ipython: {
          file_name: 'ipython.whl',
          depends: ['traitlets', 'Prompt_Toolkit'],
        },
        traitlets: { file_name: 'traitlets.whl', depends: [] },
        'prompt-toolkit': { file_name: 'pt.whl', depends: ['traitlets'] },
        numpy: { file_name: 'numpy.whl', depends: [] },
      },
    };
    expect(
      closureOf(lock, ['ipython']).map(
        (entry: { file_name: string }) => entry.file_name
      )
    ).toEqual(['ipython.whl', 'pt.whl', 'traitlets.whl']);
    expect(() => closureOf(lock, ['pandas'])).toThrow('no package pandas');
    expect(LOCK_PACKAGES).toEqual(['micropip', 'ssl', 'sqlite3', 'ipython']);
  });

  it('indexes the kernel’s wheels beside the index, each with its hash', () => {
    const index = indexOf(WHEELS);
    // What the kernel installs by name when it starts, and its widgets.
    expect(Object.keys(index).sort()).toEqual([
      'comm',
      'ipykernel',
      'piplite',
      'pyodide-kernel',
      'widgetsnbextension',
    ]);
    for (const wheel of WHEELS) {
      const [release] = index[wheel.name].releases[wheel.version];
      expect(release.url).toBe(`./${wheel.filename}`);
      expect(release.digests.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(Object.keys(index.widgetsnbextension.releases)).toEqual([
      '3.6.999',
      '4.0.999',
    ]);
  });
});
