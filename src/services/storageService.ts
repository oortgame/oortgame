import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config';
import { v4 as uuidv4 } from 'uuid';

class StorageService {
    private supabase: SupabaseClient;
    private readonly VIDEO_BUCKET = 'videos';
    private readonly VOICE_BUCKET = 'voices';

    constructor() {
        this.supabase = createClient(
            config.supabase.url,
            config.supabase.serviceKey
        );
    }

    async uploadVideo(
        fileBuffer: Buffer,
        userId: number,
        fileExtension: string = 'mp4'
    ): Promise<{ url: string; key: string }> {
        const fileName = `${userId}_${Date.now()}_${uuidv4()}.${fileExtension}`;
        const filePath = `${userId}/${fileName}`;

        try {
            const { error } = await this.supabase.storage
                .from(this.VIDEO_BUCKET)
                .upload(filePath, fileBuffer, {
                    contentType: `video/${fileExtension}`,
                    upsert: false,
                });

            if (error) {
                console.error('Error uploading video to Supabase:', error);
                throw new Error('Failed to upload video');
            }

            // Get public URL
            const { data: urlData } = this.supabase.storage
                .from(this.VIDEO_BUCKET)
                .getPublicUrl(filePath);

            return {
                url: urlData.publicUrl,
                key: filePath,
            };
        } catch (error) {
            console.error('Error uploading video:', error);
            throw new Error('Failed to upload video');
        }
    }

    async uploadVoice(
        fileBuffer: Buffer,
        userId: number,
        fileExtension: string = 'ogg'
    ): Promise<{ url: string; key: string }> {
        const fileName = `${userId}_${Date.now()}_${uuidv4()}.${fileExtension}`;
        const filePath = `${userId}/${fileName}`;

        try {
            const { error } = await this.supabase.storage
                .from(this.VOICE_BUCKET)
                .upload(filePath, fileBuffer, {
                    contentType: `audio/${fileExtension}`,
                    upsert: false,
                });

            if (error) {
                console.error('Error uploading voice to Supabase:', error);
                throw new Error('Failed to upload voice');
            }

            // Get public URL
            const { data: urlData } = this.supabase.storage
                .from(this.VOICE_BUCKET)
                .getPublicUrl(filePath);

            return {
                url: urlData.publicUrl,
                key: filePath,
            };
        } catch (error) {
            console.error('Error uploading voice:', error);
            throw new Error('Failed to upload voice');
        }
    }

    async getSignedUrl(bucket: string, key: string, expiresIn: number = 3600): Promise<string> {
        try {
            const { data, error } = await this.supabase.storage
                .from(bucket)
                .createSignedUrl(key, expiresIn);

            if (error) {
                throw error;
            }

            return data.signedUrl;
        } catch (error) {
            console.error('Error creating signed URL:', error);
            throw new Error('Failed to create signed URL');
        }
    }

    async deleteFile(bucket: string, key: string): Promise<void> {
        try {
            const { error } = await this.supabase.storage
                .from(bucket)
                .remove([key]);

            if (error) {
                throw error;
            }
        } catch (error) {
            console.error('Error deleting file from Supabase:', error);
            throw new Error('Failed to delete file');
        }
    }

    async getFileMetadata(bucket: string, key: string): Promise<any> {
        try {
            const { data, error } = await this.supabase.storage
                .from(bucket)
                .list(key.split('/')[0], {
                    search: key.split('/')[1],
                });

            if (error) {
                throw error;
            }

            return data && data.length > 0 ? data[0] : null;
        } catch (error) {
            console.error('Error getting file metadata:', error);
            throw new Error('Failed to get file metadata');
        }
    }
}

export const storageService = new StorageService();
