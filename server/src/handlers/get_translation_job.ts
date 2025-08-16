import { db } from '../db';
import { translationJobsTable, videosTable, speakersTable, transcriptSegmentsTable } from '../db/schema';
import { type GetTranslationJobInput, type TranslationJobWithDetails } from '../schema';
import { eq, and, count } from 'drizzle-orm';

/**
 * Retrieves a translation job with associated video details and summary statistics.
 * This handler provides comprehensive information about a translation job including
 * video metadata, speaker count, and transcript segment count.
 */
export async function getTranslationJob(input: GetTranslationJobInput): Promise<TranslationJobWithDetails | null> {
  try {
    // Query translation job with video details, ensuring user authorization
    const jobWithVideoResult = await db.select({
      // Translation job fields
      job_id: translationJobsTable.id,
      job_video_id: translationJobsTable.video_id,
      job_original_language: translationJobsTable.original_language,
      job_target_language: translationJobsTable.target_language,
      job_status: translationJobsTable.status,
      job_progress_percentage: translationJobsTable.progress_percentage,
      job_error_message: translationJobsTable.error_message,
      job_translated_audio_path: translationJobsTable.translated_audio_path,
      job_created_at: translationJobsTable.created_at,
      job_completed_at: translationJobsTable.completed_at,
      // Video fields
      video_id: videosTable.id,
      video_filename: videosTable.filename,
      video_original_filename: videosTable.original_filename,
      video_file_path: videosTable.file_path,
      video_file_size: videosTable.file_size,
      video_duration: videosTable.duration,
      video_mime_type: videosTable.mime_type,
      video_uploaded_at: videosTable.uploaded_at,
      video_user_id: videosTable.user_id
    })
    .from(translationJobsTable)
    .innerJoin(videosTable, eq(translationJobsTable.video_id, videosTable.id))
    .where(and(
      eq(translationJobsTable.id, input.job_id),
      eq(videosTable.user_id, input.user_id) // Authorization check
    ))
    .execute();

    if (jobWithVideoResult.length === 0) {
      return null; // Job not found or user doesn't have access
    }

    const jobData = jobWithVideoResult[0];

    // Get speaker count for this translation job
    const speakerCountResult = await db.select({ count: count() })
      .from(speakersTable)
      .where(eq(speakersTable.translation_job_id, input.job_id))
      .execute();

    // Get transcript segment count for this translation job
    const segmentCountResult = await db.select({ count: count() })
      .from(transcriptSegmentsTable)
      .where(eq(transcriptSegmentsTable.translation_job_id, input.job_id))
      .execute();

    // Construct the response with proper numeric conversions
    const response: TranslationJobWithDetails = {
      job: {
        id: jobData.job_id,
        video_id: jobData.job_video_id,
        original_language: jobData.job_original_language,
        target_language: jobData.job_target_language,
        status: jobData.job_status,
        progress_percentage: jobData.job_progress_percentage,
        error_message: jobData.job_error_message,
        translated_audio_path: jobData.job_translated_audio_path,
        created_at: jobData.job_created_at,
        completed_at: jobData.job_completed_at
      },
      video: {
        id: jobData.video_id,
        filename: jobData.video_filename,
        original_filename: jobData.video_original_filename,
        file_path: jobData.video_file_path,
        file_size: jobData.video_file_size,
        duration: parseFloat(jobData.video_duration), // Convert numeric to number
        mime_type: jobData.video_mime_type,
        uploaded_at: jobData.video_uploaded_at,
        user_id: jobData.video_user_id
      },
      speakers_count: speakerCountResult[0].count,
      segments_count: segmentCountResult[0].count
    };

    return response;
  } catch (error) {
    console.error('Get translation job failed:', error);
    throw error;
  }
}