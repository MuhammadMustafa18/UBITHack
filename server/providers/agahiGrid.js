import { readFile } from 'node:fs/promises';

const DATA_ROOT = new URL('../../public/data/agahi/', import.meta.url);
const DATA_PATH = '/data/agahi/';

/** Read only the bundled Agaahi data, independently of the process cwd. */
export async function readAgahiData(path, { signal } = {}) {
  if (!String(path).startsWith(DATA_PATH))
    return new Response(null, { status: 404 });
  const url = new URL(String(path).slice(DATA_PATH.length), DATA_ROOT);
  if (!url.href.startsWith(DATA_ROOT.href))
    return new Response(null, { status: 404 });
  try {
    const body = await readFile(url, { signal });
    return new Response(body, {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    return new Response(null, { status: 404 });
  }
}
