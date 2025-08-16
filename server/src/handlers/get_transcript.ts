import { db } from '../db';
import { translationJobsTable, videosTable, transcriptSegmentsTable, speakersTable } from '../db/schema';
import { type GetTranscriptInput, type TranscriptWithSpeakers } from '../schema';
import { eq, asc } from 'drizzle-orm';

/**
 * Retrieves the complete transcript for a translation job including all segments and speakers.
 * This handler provides the full transcript with speaker identification for display or export.
 */
export async function getTranscript(input: GetTranscriptInput): Promise<TranscriptWithSpeakers | null> {
  try {
    // First, verify the translation job exists and the user has permission to access it
    const jobResult = await db.select()
      .from(translationJobsTable)
      .innerJoin(videosTable, eq(translationJobsTable.video_id, videosTable.id))
      .where(eq(translationJobsTable.id, input.job_id))
      .execute();

    if (jobResult.length === 0) {
      return null; // Job not found
    }

    // Check if user has permission to access this job
    if (jobResult[0].videos.user_id !== input.user_id) {
      return null; // User doesn't have access to this job
    }

    // Retrieve all transcript segments ordered by segment_order
    const segmentsResult = await db.select()
      .from(transcriptSegmentsTable)
      .where(eq(transcriptSegmentsTable.translation_job_id, input.job_id))
      .orderBy(asc(transcriptSegmentsTable.segment_order))
      .execute();

    // Retrieve all speakers for the job
    const speakersResult = await db.select()
      .from(speakersTable)
      .where(eq(speakersTable.translation_job_id, input.job_id))
      .execute();

    // Convert numeric fields back to numbers for segments
    const segments = segmentsResult.map(segment => ({
      ...segment,
      start_time: parseFloat(segment.start_time),
      end_time: parseFloat(segment.end_time),
      confidence_score: parseFloat(segment.confidence_score)
    }));

    // Convert numeric fields back to numbers for speakers
    const speakers = speakersResult.map(speaker => ({
      ...speaker,
      total_speaking_time: parseFloat(speaker.total_speaking_time)
    }));

    return {
      segments,
      speakers
    };
  } catch (error) {
    console.error('Get transcript failed:', error);
    throw error;
  }
}