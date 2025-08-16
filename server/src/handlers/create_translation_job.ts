import { db } from '../db';
import { videosTable, translationJobsTable } from '../db/schema';
import { type CreateTranslationJobInput, type TranslationJob } from '../schema';
import { eq } from 'drizzle-orm';

/**
 * Creates a new translation job for a video.
 * This handler initiates the translation pipeline by creating a job record
 * and potentially triggering the first processing step (language detection).
 */
export const createTranslationJob = async (input: CreateTranslationJobInput): Promise<TranslationJob> => {
  try {
    // 1. Verify the video exists and the user has permission to translate it
    const videos = await db.select()
      .from(videosTable)
      .where(eq(videosTable.id, input.video_id))
      .execute();

    if (videos.length === 0) {
      throw new Error('Video not found');
    }

    const video = videos[0];
    if (video.user_id !== input.user_id) {
      throw new Error('User does not have permission to translate this video');
    }

    // 2. Create a new translation job record in 'pending' status
    const result = await db.insert(translationJobsTable)
      .values({
        video_id: input.video_id,
        target_language: input.target_language,
        status: 'pending',
        progress_percentage: 0,
        original_language: null, // Will be detected during processing
        error_message: null,
        translated_audio_path: null,
        completed_at: null
      })
      .returning()
      .execute();

    const translationJob = result[0];

    // Convert numeric fields back to numbers before returning
    return {
      ...translationJob,
      // No numeric fields to convert in this table
    };
  } catch (error) {
    console.error('Translation job creation failed:', error);
    throw error;
  }
};