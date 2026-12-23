/** Reading what a person chose or dropped. The text stays in this browser tab. */
export type Chosen = { path: string; file: File };

type Entry = {
  isFile: boolean;
  isDirectory: boolean;
  fullPath: string;
  file(done: (file: File) => void, failed: () => void): void;
  createReader(): { readEntries(done: (entries: Entry[]) => void, failed: () => void): void };
};

export const fromInput = (list: FileList | null): Chosen[] =>
  [...(list ?? [])].map((file) => ({ path: file.webkitRelativePath || file.name, file }));

/** Files and folders dropped on the page, folders included with everything inside them. */
export async function fromDrop(
  data: DataTransfer,
  wanted: (path: string) => boolean,
): Promise<Chosen[]> {
  const entries = [...data.items].flatMap((item) => {
    const entry = item.webkitGetAsEntry?.() as unknown as Entry | null | undefined;
    return entry ? [entry] : [];
  });
  if (entries.length === 0) return fromInput(data.files);
  const found: Chosen[] = [];
  const visit = async (entry: Entry): Promise<void> => {
    const path = entry.fullPath.replace(/^\//, '');
    if (entry.isFile) {
      if (!wanted(path)) return;
      const file = await new Promise<File | null>((done) => entry.file(done, () => done(null)));
      if (file) found.push({ path, file });
      return;
    }
    // A folder nobody writes code in (node_modules and the like) is not opened at all.
    if (!wanted(`${path}/x.py`)) return;
    const reader = entry.createReader();
    for (;;) {
      // Browsers hand out a folder in pieces of about a hundred.
      const piece = await new Promise<Entry[]>((done) => reader.readEntries(done, () => done([])));
      if (piece.length === 0) return;
      for (const child of piece) await visit(child);
    }
  };
  for (const entry of entries) await visit(entry);
  return found;
}

/** Gives the person a file. */
export function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
