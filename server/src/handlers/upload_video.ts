import { db } from '../db';
import { videosTable } from '../db/schema';
import { type UploadVideoInput, type Video } from '../schema';

/**
 * Uploads and stores a video file in the system.
 * This handler processes video file metadata and stores it in the database.
 * The actual file should be uploaded to storage (e.g., S3, local filesystem) before calling this.
 */
export async function uploadVideo(input: UploadVideoInput): Promise<Video> {
  try {
    // Insert video record into the database
    const result = await db.insert(videosTable)
      .values({
        filename: input.filename,
        original_filename: input.original_filename,
        file_path: input.file_path,
        file_size: input.file_size, // Integer column - no conversion needed
        duration: input.duration.toString(), // Convert number to string for numeric column
        mime_type: input.mime_type,
        user_id: input.user_id
        // uploaded_at will be set automatically by defaultNow()
      })
      .returning()
      .execute();

    // Convert numeric fields back to numbers before returning
    const video = result[0];
    return {
      ...video,
      duration: parseFloat(video.duration) // Convert string back to number
    };
  } catch (error) {
    console.error('Video upload failed:', error);
    throw error;
  }
}