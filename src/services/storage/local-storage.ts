// src/services/storage/local-storage.ts
import { StorageProvider } from './storage-interface';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export class LocalStorageProvider implements StorageProvider {
  private baseDir: string;

  constructor() {
    // Private directory outside the public folder to prevent direct web serving
    this.baseDir = path.join(process.cwd(), 'private_storage');
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  private getFullPath(objectKey: string): string {
    const safeKey = objectKey.replace(/\\/g, '/');
    const fullPath = path.join(this.baseDir, safeKey);
    // Path traversal check
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error('Directory traversal block: Path is outside base storage directory.');
    }
    return fullPath;
  }

  async createUploadAuthorization(objectKey: string, sizeBytes: number, mimeType: string): Promise<{
    uploadUrl: string;
    headers?: Record<string, string>;
  }> {
    const fullPath = this.getFullPath(objectKey);
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // For local storage, the client can use the server-proxied api or we return a token path
    return {
      uploadUrl: `/api/documents/upload-local-proxy?key=${encodeURIComponent(objectKey)}`,
      headers: { 'Content-Type': mimeType }
    };
  }

  async finalizeUpload(objectKey: string): Promise<{
    sizeBytes: number;
    sha256Hash: string;
    mimeType: string;
  }> {
    const fullPath = this.getFullPath(objectKey);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Object not found in local storage: ${objectKey}`);
    }

    const content = fs.readFileSync(fullPath);
    const hash = crypto.createHash('sha256').update(content).digest('hex');
    const stats = fs.statSync(fullPath);

    return {
      sizeBytes: stats.size,
      sha256Hash: hash,
      mimeType: 'application/octet-stream' // fallback, verified programmatically on server
    };
  }

  async createSignedDownload(objectKey: string, expiresSeconds: number): Promise<string> {
    const fullPath = this.getFullPath(objectKey);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Object not found in local storage: ${objectKey}`);
    }

    // We return a signed download proxy endpoint
    const expiration = Math.floor(Date.now() / 1000) + expiresSeconds;
    const signPayload = `${objectKey}:${expiration}`;
    const secret = process.env.JWT_SECRET || 'secret';
    const signature = crypto.createHmac('sha256', secret).update(signPayload).digest('hex');

    return `/api/documents/download-proxy?key=${encodeURIComponent(objectKey)}&expires=${expiration}&sig=${signature}`;
  }

  async deleteObject(objectKey: string): Promise<void> {
    const fullPath = this.getFullPath(objectKey);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  async verifyObjectExists(objectKey: string): Promise<boolean> {
    const fullPath = this.getFullPath(objectKey);
    return fs.existsSync(fullPath);
  }

  async readObject(objectKey: string): Promise<Buffer> {
    const fullPath = this.getFullPath(objectKey);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Object not found: ${objectKey}`);
    }
    return fs.readFileSync(fullPath);
  }

  async writeObject(objectKey: string, content: Buffer, mimeType: string): Promise<void> {
    const fullPath = this.getFullPath(objectKey);
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(fullPath, content);
  }
}
