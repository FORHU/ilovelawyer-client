// Compare only colliding filenames and sizes. A picker and a drop can expose separate File
// objects for the same disk file. Read in chunks because uploads have no file-size limit.
async function sameBytes(a: File, b: File): Promise<boolean> {
  if (a === b) return true;
  const chunkSize = 256 * 1024;
  try {
    for (let offset = 0; offset < a.size; offset += chunkSize) {
      const [left, right] = await Promise.all([
        a.slice(offset, offset + chunkSize).arrayBuffer(),
        b.slice(offset, offset + chunkSize).arrayBuffer(),
      ]);
      const bytes = new Uint8Array(right);
      if (!new Uint8Array(left).every((byte, i) => byte === bytes[i])) return false;
    }
    return true;
  } catch {
    // If the browser can't read either file, let the normal upload report its result.
    return false;
  }
}

async function unclaimed(files: File[], previous: Promise<File[]>[], completed: File[]) {
  if (!previous.length && !completed.length) return files;
  const byName = new Map<string, File[]>();
  for (const candidate of completed.concat(...await Promise.all(previous))) {
    const bucket = byName.get(candidate.name);
    if (bucket) bucket.push(candidate);
    else byName.set(candidate.name, [candidate]);
  }
  const fresh: File[] = [];
  for (const file of files) {
    const candidates = byName.get(file.name) ?? [];
    let match = -1;
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i]!;
      if (candidate.size === file.size && candidate.lastModified === file.lastModified && await sameBytes(file, candidate)) {
        match = i;
        break;
      }
    }
    // Match occurrences one-to-one, preserving multiple entries in an original selection.
    if (match === -1) fresh.push(file);
    else candidates.splice(match, 1);
  }
  return fresh;
}

/** Scoped to one Documents destination. Opening the picker starts a new user intent. Drops
 * during that dialog still belong to its selection even if their uploads finish before Open. */
export class DocumentUploadSelection {
  private pending = new Set<Promise<File[]>>();
  private completedDrops?: File[];

  openPicker = () => {
    this.pending = new Set();
    this.completedDrops = [];
  };

  closePicker = () => {
    this.completedDrops = undefined;
  };

  async add(files: File[], source: "picker" | "drop", upload: (files: File[]) => Promise<File[]>) {
    const pending = this.pending;
    const completed = this.completedDrops;
    const claim = unclaimed(files, [...pending], completed?.slice() ?? []);
    pending.add(claim);
    if (source === "picker") this.closePicker();
    try {
      const fresh = await claim;
      if (!fresh.length) return;
      const failed = await upload(fresh);
      if (completed && completed === this.completedDrops) {
        const retryable = new Set(failed);
        for (const file of fresh) {
          if (!retryable.has(file)) completed.push(file);
        }
      }
    } finally {
      pending.delete(claim);
    }
  }
}
