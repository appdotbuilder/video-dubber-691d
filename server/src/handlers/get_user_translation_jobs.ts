import { db } from '../db';
import { videosTable, translationJobsTable, speakersTable, transcriptSegmentsTable } from '../db/schema';
import { type GetUserTranslationJobsInput, type TranslationJobWithDetails } from '../schema';
import { eq, desc, count, and, inArray, type SQL } from 'drizzle-orm';

/**
 * Retrieves all translation jobs for a specific user with optional filtering and pagination.
 * This handler provides a list of jobs with associated video details for dashboard/listing views.
 */
export async function getUserTranslationJobs(input: GetUserTranslationJobsInput): Promise<TranslationJobWithDetails[]> {
  try {
    // Set defaults for pagination
    const limit = input.limit ?? 10;
    const offset = input.offset ?? 0;

    // Build base query with joins
    let baseQuery = db.select({
      // Translation job fields
      jobId: translationJobsTable.id,
      videoId: translationJobsTable.video_id,
      originalLanguage: translationJobsTable.original_language,
      targetLanguage: translationJobsTable.target_language,
      status: translationJobsTable.status,
      progressPercentage: translationJobsTable.progress_percentage,
      errorMessage: translationJobsTable.error_message,
      translatedAudioPath: translationJobsTable.translated_audio_path,
      jobCreatedAt: translationJobsTable.created_at,
      completedAt: translationJobsTable.completed_at,
      
      // Video fields
      videoFilename: videosTable.filename,
      originalFilename: videosTable.original_filename,
      filePath: videosTable.file_path,
      fileSize: videosTable.file_size,
      duration: videosTable.duration,
      mimeType: videosTable.mime_type,
      uploadedAt: videosTable.uploaded_at,
      userId: videosTable.user_id
    })
    .from(translationJobsTable)
    .innerJoin(videosTable, eq(translationJobsTable.video_id, videosTable.id));

    // Build conditions array
    const conditions: SQL<unknown>[] = [
      eq(videosTable.user_id, input.user_id)
    ];

    if (input.status) {
      conditions.push(eq(translationJobsTable.status, input.status));
    }

    // Apply where clause
    const query = baseQuery
      .where(and(...conditions))
      .orderBy(desc(translationJobsTable.created_at))
      .limit(limit)
      .offset(offset);

    const results = await query.execute();

    // Get job IDs for counting speakers and segments
    const jobIds = results.map(r => r.jobId);

    if (jobIds.length === 0) {
      return [];
    }

    // Count speakers for each job
    const allSpeakerCounts = await db.select({
      translationJobId: speakersTable.translation_job_id,
      count: count()
    })
    .from(speakersTable)
    .where(inArray(speakersTable.translation_job_id, jobIds))
    .groupBy(speakersTable.translation_job_id)
    .execute();

    // Count segments for each job  
    const allSegmentCounts = await db.select({
      translationJobId: transcriptSegmentsTable.translation_job_id,
      count: count()
    })
    .from(transcriptSegmentsTable)
    .where(inArray(transcriptSegmentsTable.translation_job_id, jobIds))
    .groupBy(transcriptSegmentsTable.translation_job_id)
    .execute();

    // Create lookup maps for counts
    const speakerCountMap = new Map(
      allSpeakerCounts.map(sc => [sc.translationJobId, sc.count])
    );
    const segmentCountMap = new Map(
      allSegmentCounts.map(sc => [sc.translationJobId, sc.count])
    );

    // Transform results to match expected schema
    return results.map(result => ({
      job: {
        id: result.jobId,
        video_id: result.videoId,
        original_language: result.originalLanguage,
        target_language: result.targetLanguage,
        status: result.status,
        progress_percentage: result.progressPercentage,
        error_message: result.errorMessage,
        translated_audio_path: result.translatedAudioPath,
        created_at: result.jobCreatedAt,
        completed_at: result.completedAt
      },
      video: {
        id: result.videoId,
        filename: result.videoFilename,
        original_filename: result.originalFilename,
        file_path: result.filePath,
        file_size: result.fileSize,
        duration: parseFloat(result.duration), // Convert numeric to number
        mime_type: result.mimeType,
        uploaded_at: result.uploadedAt,
        user_id: result.userId
      },
      speakers_count: speakerCountMap.get(result.jobId) || 0,
      segments_count: segmentCountMap.get(result.jobId) || 0
    }));
  } catch (error) {
    console.error('Failed to get user translation jobs:', error);
    throw error;
  }
}