import { type FileStore, loadIndex, loadList, OfflineError, type SavedFile } from '../explore';

const memory = (start: Record<string, SavedFile> = {}): FileStore & { all: typeof start } => ({
  all: start,
  read: async (name) => start[name] ?? null,
  write: async (name, file) => {
    start[name] = file;
  },
});
const INDEX = {
  format: 1,
  updated: '2027-01-02',
  source: 'x',
  areas: [['r12', 'Tagaytay', [], 'town', 'Cavite', 14.1, 120.9, 500, 1]],
};
const LIST = { format: 1, places: [['Sky Ranch', 'saya', 14.09, 120.93, 304, '', '']], near: [] };
const server = (files: Record<string, unknown>) => {
  const asked: string[] = [];
  const fetcher = (async (url: string) => {
    asked.push(url);
    const name = Object.keys(files).find((path) => url.endsWith(`${path}.json`));
    if (!name) throw new Error('offline');
    const body = files[name];
    return {
      ok: body !== 404,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  }) as unknown as typeof fetch;
  return { asked, fetcher };
};
const DAY = { today: '2027-01-05', refreshDays: 7 };

describe('names of areas', () => {
  it('downloads once, then uses the saved copy', async () => {
    const files = memory();
    const { asked, fetcher } = server({ index: INDEX });
    const index = await loadIndex(files, DAY, fetcher);
    expect(index.areas[0]).toMatchObject({ name: 'Tagaytay', inside: 'Cavite', count: 1 });
    await loadIndex(files, DAY, fetcher);
    expect(asked).toHaveLength(1);
  });

  it('checks again after a week, and keeps the old copy when offline', async () => {
    const files = memory();
    await loadIndex(files, DAY, server({ index: INDEX }).fetcher);
    const later = { ...DAY, today: '2027-01-12' };
    const { asked, fetcher } = server({});
    expect((await loadIndex(files, later, fetcher)).updated).toBe('2027-01-02');
    expect(asked.length).toBeGreaterThan(0);
  });

  it('checks again when the clock went back', async () => {
    const files = memory();
    await loadIndex(files, { ...DAY, today: '2030-01-01' }, server({ index: INDEX }).fetcher);
    const { asked, fetcher } = server({ index: INDEX });
    await loadIndex(files, DAY, fetcher);
    expect(asked).toHaveLength(1);
  });

  it('says it is offline when there is no copy at all', async () => {
    await expect(loadIndex(memory(), DAY, server({}).fetcher)).rejects.toThrow(OfflineError);
  });

  it('refuses damaged files and unsafe ids', async () => {
    for (const bad of [
      '<html>',
      { ...INDEX, areas: [['../x', 'A', [], '', '', 1, 1, 1, 1]] },
      404,
    ]) {
      const files = memory();
      await expect(loadIndex(files, DAY, server({ index: bad }).fetcher)).rejects.toThrow();
      expect(files.all).toEqual({});
    }
  });

  it('tries the second host when the first is down', async () => {
    const { fetcher, asked } = server({ index: INDEX });
    const flaky = ((url: string, init?: RequestInit) =>
      asked.length === 0 && asked.push(url)
        ? Promise.reject(new Error('down'))
        : fetcher(url, init)) as typeof fetch;
    await expect(loadIndex(memory(), DAY, flaky)).resolves.toBeTruthy();
    expect(new Set(asked.map((url) => new URL(url).host)).size).toBe(2);
  });
});

describe('places in one area', () => {
  const open = async () => {
    const files = memory();
    const index = await loadIndex(files, DAY, server({ index: INDEX }).fetcher);
    return { files, index, area: index.areas[0]! };
  };

  it('downloads only the chosen area, once per weekly list', async () => {
    const { files, index, area } = await open();
    const { asked, fetcher } = server({ 'areas/r12': LIST });
    const list = await loadList(area, index, files, fetcher);
    expect(list).toMatchObject({ updated: '2027-01-02', places: [{ name: 'Sky Ranch' }] });
    await loadList(area, index, files, fetcher);
    expect(asked).toHaveLength(1);
    await loadList(area, { ...index, updated: '2027-01-09' }, files, fetcher);
    expect(asked).toHaveLength(2);
  });

  it('shows last week’s list with its date when offline', async () => {
    const { files, index, area } = await open();
    await loadList(area, index, files, server({ 'areas/r12': LIST }).fetcher);
    const newer = { ...index, updated: '2027-01-09' };
    const list = await loadList(area, newer, files, server({}).fetcher);
    expect(list.updated).toBe('2027-01-02');
  });

  it('fails when offline the first time', async () => {
    const { files, index, area } = await open();
    await expect(loadList(area, index, files, server({}).fetcher)).rejects.toThrow(OfflineError);
  });
});
