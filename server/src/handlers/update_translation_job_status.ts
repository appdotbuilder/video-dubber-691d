import { db } from '../db';
import { translationJobsTable } from '../db/schema';
import { type UpdateTranslationJobStatusInput, type TranslationJob } from '../schema';
import { eq } from 'drizzle-orm';

/**
 * Updates the status and progress of a translation job.
 * This handler is typically called by the translation processing pipeline
 * to update job status as it progresses through different stages.
 */
export async function updateTranslationJobStatus(input: UpdateTranslationJobStatusInput): Promise<TranslationJob> {
  try {
    // First, get the current job to validate it exists and check status transitions
    const existingJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.id, input.job_id))
      .execute();

    if (existingJobs.length === 0) {
      throw new Error(`Translation job with ID ${input.job_id} not found`);
    }

    const existingJob = existingJobs[0];

    // Validate status transitions - can't go backwards from completed/failed
    if ((existingJob.status === 'completed' || existingJob.status === 'failed') &&
        (input.status !== 'completed' && input.status !== 'failed')) {
      throw new Error(`Cannot change status from '${existingJob.status}' to '${input.status}'`);
    }

    // Prepare update values
    const updateValues: any = {
      status: input.status
    };

    // Set completion timestamp for terminal states
    if (input.status === 'completed' || input.status === 'failed') {
      updateValues.completed_at = new Date();
    }

    // Update optional fields if provided
    if (input.progress_percentage !== undefined) {
      updateValues.progress_percentage = input.progress_percentage;
    }

    if (input.error_message !== undefined) {
      updateValues.error_message = input.error_message;
    }

    if (input.original_language !== undefined) {
      updateValues.original_language = input.original_language;
    }

    if (input.translated_audio_path !== undefined) {
      updateValues.translated_audio_path = input.translated_audio_path;
    }

    // Update the job record
    const result = await db.update(translationJobsTable)
      .set(updateValues)
      .where(eq(translationJobsTable.id, input.job_id))
      .returning()
      .execute();

    // Return the updated job record
    const updatedJob = result[0];
    return updatedJob;
  } catch (error) {
    console.error('Translation job status update failed:', error);
    throw error;
  }
}