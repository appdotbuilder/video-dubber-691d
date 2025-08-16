import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable } from '../db/schema';
import { type UpdateTranslationJobStatusInput, type UploadVideoInput, type CreateTranslationJobInput } from '../schema';
import { updateTranslationJobStatus } from '../handlers/update_translation_job_status';
import { eq } from 'drizzle-orm';

// Test data setup helpers
const createTestVideo = async (): Promise<number> => {
  const videoInput: UploadVideoInput = {
    filename: 'test-video.mp4',
    original_filename: 'original-video.mp4',
    file_path: '/uploads/test-video.mp4',
    file_size: 1024000,
    duration: 120.5,
    mime_type: 'video/mp4',
    user_id: 'test-user-1'
  };

  const result = await db.insert(videosTable)
    .values({
      ...videoInput,
      duration: videoInput.duration.toString()
    })
    .returning()
    .execute();

  return result[0].id;
};

const createTestTranslationJob = async (video_id: number, status = 'pending'): Promise<number> => {
  const jobInput: CreateTranslationJobInput = {
    video_id,
    target_language: 'es',
    user_id: 'test-user-1'
  };

  const result = await db.insert(translationJobsTable)
    .values({
      video_id: jobInput.video_id,
      target_language: jobInput.target_language,
      status: status as any
    })
    .returning()
    .execute();

  return result[0].id;
};

describe('updateTranslationJobStatus', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should update translation job status', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id);

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'processing',
      progress_percentage: 25
    };

    const result = await updateTranslationJobStatus(input);

    expect(result.id).toEqual(job_id);
    expect(result.status).toEqual('processing');
    expect(result.progress_percentage).toEqual(25);
    expect(result.completed_at).toBeNull();
  });

  it('should save updated status to database', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id);

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'transcribing',
      progress_percentage: 50,
      original_language: 'en'
    };

    await updateTranslationJobStatus(input);

    // Verify database was updated
    const jobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.id, job_id))
      .execute();

    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toEqual('transcribing');
    expect(jobs[0].progress_percentage).toEqual(50);
    expect(jobs[0].original_language).toEqual('en');
    expect(jobs[0].completed_at).toBeNull();
  });

  it('should set completed_at timestamp for completed status', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id);

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'completed',
      progress_percentage: 100,
      translated_audio_path: '/output/dubbed-audio.mp3'
    };

    const result = await updateTranslationJobStatus(input);

    expect(result.status).toEqual('completed');
    expect(result.progress_percentage).toEqual(100);
    expect(result.translated_audio_path).toEqual('/output/dubbed-audio.mp3');
    expect(result.completed_at).toBeInstanceOf(Date);
  });

  it('should set completed_at timestamp for failed status', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id);

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'failed',
      error_message: 'Audio processing failed'
    };

    const result = await updateTranslationJobStatus(input);

    expect(result.status).toEqual('failed');
    expect(result.error_message).toEqual('Audio processing failed');
    expect(result.completed_at).toBeInstanceOf(Date);
  });

  it('should update all optional fields when provided', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id);

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'dubbing',
      progress_percentage: 80,
      original_language: 'fr',
      translated_audio_path: '/temp/audio.mp3',
      error_message: null
    };

    const result = await updateTranslationJobStatus(input);

    expect(result.status).toEqual('dubbing');
    expect(result.progress_percentage).toEqual(80);
    expect(result.original_language).toEqual('fr');
    expect(result.translated_audio_path).toEqual('/temp/audio.mp3');
    expect(result.error_message).toBeNull();
  });

  it('should throw error for non-existent job', async () => {
    const input: UpdateTranslationJobStatusInput = {
      job_id: 99999,
      status: 'processing'
    };

    await expect(updateTranslationJobStatus(input))
      .rejects
      .toThrow(/translation job with id 99999 not found/i);
  });

  it('should prevent status regression from completed', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id, 'completed');

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'processing'
    };

    await expect(updateTranslationJobStatus(input))
      .rejects
      .toThrow(/cannot change status from 'completed' to 'processing'/i);
  });

  it('should prevent status regression from failed', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id, 'failed');

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'pending'
    };

    await expect(updateTranslationJobStatus(input))
      .rejects
      .toThrow(/cannot change status from 'failed' to 'pending'/i);
  });

  it('should allow updating completed job to failed', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id, 'completed');

    const input: UpdateTranslationJobStatusInput = {
      job_id,
      status: 'failed',
      error_message: 'Post-processing validation failed'
    };

    const result = await updateTranslationJobStatus(input);

    expect(result.status).toEqual('failed');
    expect(result.error_message).toEqual('Post-processing validation failed');
    expect(result.completed_at).toBeInstanceOf(Date);
  });

  it('should handle status progression through pipeline stages', async () => {
    const video_id = await createTestVideo();
    const job_id = await createTestTranslationJob(video_id);

    // Progress through typical pipeline stages
    const stages = [
      { status: 'language_detection' as const, progress: 10 },
      { status: 'transcribing' as const, progress: 30 },
      { status: 'translating' as const, progress: 60 },
      { status: 'dubbing' as const, progress: 90 },
      { status: 'completed' as const, progress: 100 }
    ];

    for (const stage of stages) {
      const input: UpdateTranslationJobStatusInput = {
        job_id,
        status: stage.status,
        progress_percentage: stage.progress
      };

      const result = await updateTranslationJobStatus(input);
      expect(result.status).toEqual(stage.status);
      expect(result.progress_percentage).toEqual(stage.progress);
    }

    // Verify final state has completion timestamp
    const finalJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.id, job_id))
      .execute();

    expect(finalJobs[0].completed_at).toBeInstanceOf(Date);
  });
});