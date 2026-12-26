// Parts of Chrome that TypeScript's own types leave out, because not every browser has them.

interface FileSystemHandle {
  queryPermission?(options: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(options: { mode: "read" | "readwrite" }): Promise<PermissionState>;
}

interface PickerOptions {
  id?: string;
  suggestedName?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}

interface LaunchParams {
  files: readonly FileSystemHandle[];
}

interface Window {
  showSaveFilePicker?(options?: PickerOptions): Promise<FileSystemFileHandle>;
  showOpenFilePicker?(options?: PickerOptions): Promise<FileSystemFileHandle[]>;
  launchQueue?: { setConsumer(consumer: (params: LaunchParams) => void): void };
}
