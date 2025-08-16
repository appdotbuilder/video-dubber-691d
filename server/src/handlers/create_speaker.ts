import { db } from '../db';
import { speakersTable, translationJobsTable } from '../db/schema';
import { type CreateSpeakerInput, type Speaker } from '../schema';
import { eq, and } from 'drizzle-orm';

/**
 * Creates a new speaker record for a translation job.
 * This handler is typically called during the speaker identification phase
 * of the translation pipeline to record detected speakers.
 */
export async function createSpeaker(input: CreateSpeakerInput): Promise<Speaker> {
  try {
    // 1. Verify the translation job exists
    const translationJob = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.id, input.translation_job_id))
      .execute();

    if (translationJob.length === 0) {
      throw new Error(`Translation job with ID ${input.translation_job_id} not found`);
    }

    // 2. Check if speaker_label already exists for this job
    const existingSpeaker = await db.select()
      .from(speakersTable)
      .where(and(
        eq(speakersTable.translation_job_id, input.translation_job_id),
        eq(speakersTable.speaker_label, input.speaker_label)
      ))
      .execute();

    if (existingSpeaker.length > 0) {
      throw new Error(`Speaker with label "${input.speaker_label}" already exists for translation job ${input.translation_job_id}`);
    }

    // 3. Create the speaker record
    const result = await db.insert(speakersTable)
      .values({
        translation_job_id: input.translation_job_id,
        speaker_label: input.speaker_label,
        speaker_name: input.speaker_name || null,
        gender: input.gender,
        total_speaking_time: input.total_speaking_time.toString() // Convert to string for numeric column
      })
      .returning()
      .execute();

    // 4. Convert numeric fields back to numbers before returning
    const speaker = result[0];
    return {
      ...speaker,
      total_speaking_time: parseFloat(speaker.total_speaking_time) // Convert string back to number
    };
  } catch (error) {
    console.error('Speaker creation failed:', error);
    throw error;
  }
}