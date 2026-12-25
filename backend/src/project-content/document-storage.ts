// Implementations must use a private bucket and never expose credentials or
// public object URLs. The API downloads only after checking project access.
export abstract class DocumentStorage {
  abstract put(key: string, bytes: Buffer, mediaType: string): Promise<void>;
  abstract get(key: string, expectedBytes: number): Promise<Buffer>;
  abstract remove(key: string): Promise<void>;
}
