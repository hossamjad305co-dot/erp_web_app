// src/services/storage/storage-interface.ts

export interface StorageProvider {
  /**
   * Generates upload credentials or path parameters.
   * For S3/Supabase, returns a signed upload URL or token.
   * For local filesystem, returns a relative path or token.
   */
  createUploadAuthorization(objectKey: string, sizeBytes: number, mimeType: string): Promise<{
    uploadUrl: string;
    token?: string;
    fields?: Record<string, string>;
    headers?: Record<string, string>;
  }>;

  /**
   * Finalizes the upload by verifying the file size, existence, and format.
   * Returns metadata.
   */
  finalizeUpload(objectKey: string): Promise<{
    sizeBytes: number;
    sha256Hash: string;
    mimeType: string;
  }>;

  /**
   * Generates a short-lived signed URL for authenticated downloading.
   */
  createSignedDownload(objectKey: string, expiresSeconds: number): Promise<string>;

  /**
   * Deletes the target file from storage.
   */
  deleteObject(objectKey: string): Promise<void>;

  /**
   * Verifies if the object exists in the storage bucket.
   */
  verifyObjectExists(objectKey: string): Promise<boolean>;

  /**
   * Reads raw file content (e.g. for backup export packages or local parsing).
   */
  readObject(objectKey: string): Promise<Buffer>;

  /**
   * Writes raw file content (e.g. for restoring or programmatic uploads).
   */
  writeObject(objectKey: string, content: Buffer, mimeType: string): Promise<void>;
}
