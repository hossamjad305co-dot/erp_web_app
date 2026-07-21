// src/services/storage/supabase-storage.ts
import { StorageProvider } from './storage-interface';
import crypto from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

export class SupabaseStorageProvider implements StorageProvider {
  private url: string;
  private serviceKey: string;
  private bucket: string;
  private supabase: SupabaseClient;

  constructor() {
    // Parse project ID from DATABASE_URL if available
    const dbUrl = process.env.DATABASE_URL || '';
    const projectIdMatch = dbUrl.match(/postgres\.([a-z]+)/);
    const projectId = projectIdMatch ? projectIdMatch[1] : 'virecinrnuhpbadrswjj';

    this.url = process.env.SUPABASE_URL || `https://${projectId}.supabase.co`;
    this.serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET || 'private-documents';

    this.supabase = createClient(this.url, this.serviceKey, {
      auth: {
        persistSession: false
      }
    });
  }

  async createUploadAuthorization(objectKey: string, sizeBytes: number, mimeType: string): Promise<{
    uploadUrl: string;
    headers?: Record<string, string>;
    token?: string;
  }> {
    // Official Supabase SDK signed upload URL generation with upsert: false
    const { data, error } = await this.supabase.storage
      .from(this.bucket)
      .createSignedUploadUrl(objectKey, { upsert: false });

    if (error || !data) {
      throw new Error(`Failed to create signed upload URL from Supabase: ${error?.message || 'Unknown error'}`);
    }

    // Return the signed upload URL, token, and headers. Under no circumstances should serviceKey, Bearer administrative token, or apikey enter this response!
    return {
      uploadUrl: data.signedUrl,
      token: data.token,
      headers: {
        'Content-Type': mimeType
      }
    };
  }

  async finalizeUpload(objectKey: string): Promise<{
    sizeBytes: number;
    sha256Hash: string;
    mimeType: string;
  }> {
    // Verify object exists and retrieve its info metadata
    // We use a REST call to info endpoint as getMetadata is not exposed directly in standard storage client
    const infoUrl = `${this.url}/storage/v1/object/info/${this.bucket}/${objectKey}`;
    const infoRes = await fetch(infoUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.serviceKey}`,
        'apikey': this.serviceKey
      }
    });

    if (!infoRes.ok) {
      throw new Error(`Failed to verify object info on Supabase: ${infoRes.statusText}`);
    }

    const info = await infoRes.json();

    // Fetch content to compute hash
    const content = await this.readObject(objectKey);
    const hash = crypto.createHash('sha256').update(content).digest('hex');

    return {
      sizeBytes: info.metadata?.size || content.length,
      sha256Hash: hash,
      mimeType: info.metadata?.mimetype || 'application/octet-stream'
    };
  }

  async createSignedDownload(objectKey: string, expiresSeconds: number): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(this.bucket)
      .createSignedUrl(objectKey, expiresSeconds);

    if (error || !data) {
      throw new Error(`Failed to create signed URL from Supabase: ${error?.message || 'Unknown error'}`);
    }

    return data.signedUrl;
  }

  async deleteObject(objectKey: string): Promise<void> {
    const { error } = await this.supabase.storage
      .from(this.bucket)
      .remove([objectKey]);

    if (error) {
      throw new Error(`Failed to delete object from Supabase: ${error.message}`);
    }
  }

  async verifyObjectExists(objectKey: string): Promise<boolean> {
    const infoUrl = `${this.url}/storage/v1/object/info/${this.bucket}/${objectKey}`;
    const res = await fetch(infoUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.serviceKey}`,
        'apikey': this.serviceKey
      }
    });
    return res.ok;
  }

  async readObject(objectKey: string): Promise<Buffer> {
    const { data, error } = await this.supabase.storage
      .from(this.bucket)
      .download(objectKey);

    if (error || !data) {
      throw new Error(`Failed to read object from Supabase: ${error?.message || 'Unknown error'}`);
    }

    const arrayBuf = await data.arrayBuffer();
    return Buffer.from(arrayBuf);
  }

  async writeObject(objectKey: string, content: Buffer, mimeType: string): Promise<void> {
    const { error } = await this.supabase.storage
      .from(this.bucket)
      .upload(objectKey, content, {
        contentType: mimeType,
        upsert: false // Fail if object already exists to prevent overwriting
      });

    if (error && (error as any).status !== 409) { // 409 Conflict if already exists, handle gracefully
      throw new Error(`Failed to write object to Supabase: ${error.message}`);
    }
  }
}
