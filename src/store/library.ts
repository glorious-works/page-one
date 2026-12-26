import type { FileStyle } from "../lib/textFile";

/** The file a script was opened from or saved to. */
export interface ScriptFile {
  name: string;
  /** Missing where the browser can only download files, not keep saving to one. */
  handle?: FileSystemFileHandle;
  /**
   * What was in it when it was last read or written here, to notice if it changes elsewhere.
   * Missing for a file she has just chosen, which the computer has already asked about replacing.
   */
  text?: string;
  /** When that was, as the computer tells it, so an unchanged file needn't be read again. */
  stamp?: string;
}

export interface SavedScript {
  id: string;
  text: string;
  cursor: number;
  changedAt: number;
  style: FileStyle;
  file?: ScriptFile;
  /** Says why there are two, when a file and the copy here had both changed. */
  label?: string;
}

const NAME = "scripts";
let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    // The name is shared by every app at this address, so it says whose it is.
    const request = indexedDB.open(`screenplay-${NAME}`, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(NAME, { keyPath: "id" });
    request.onsuccess = () => {
      const db = request.result;
      // Lets a newer version of the app in another window change the database.
      db.onversionchange = () => db.close();
      db.onclose = () => (opening = undefined);
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    // "strict" waits until it's really on the disk, so a flat battery can't undo a save.
    const transaction = db.transaction(NAME, mode, { durability: "strict" });
    const request = act(transaction.objectStore(NAME));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

export const library = {
  all: () => run<SavedScript[]>("readonly", (store) => store.getAll()),
  get: (id: string) => run<SavedScript | undefined>("readonly", (store) => store.get(id)),
  put: (script: SavedScript) => run("readwrite", (store) => store.put(script)),
  remove: (id: string) => run("readwrite", (store) => store.delete(id)),
};

export function newScript(details: Partial<SavedScript> = {}): SavedScript {
  return {
    id: crypto.randomUUID(),
    text: "",
    cursor: 0,
    changedAt: Date.now(),
    style: { bom: false, newline: "\n" },
    ...details,
  };
}
