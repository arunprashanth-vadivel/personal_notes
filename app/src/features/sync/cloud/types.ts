/**
 * The PERMANENT channel (PLAN.md §9.1): full encrypted copies of every document in the
 * hidden Google Drive appDataFolder. Each device writes only its own files
 * (`<kind>.<docId>.<deviceId>`) and never overwrites another device's file.
 */
export interface CloudFile {
  id: string;
  name: string;
  /** changes whenever the file content changes (Drive `version`) */
  version: string;
}

export interface CloudStore {
  list(prefix: string): Promise<CloudFile[]>;
  read(file: CloudFile): Promise<Uint8Array>;
  /** Creates or replaces the file with this exact name. */
  write(name: string, data: Uint8Array): Promise<CloudFile>;
  remove(file: CloudFile): Promise<void>;
}
