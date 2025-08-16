import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable } from '../db/schema';
import { type CreateTranslationJobInput } from '../schema';
import { createTranslationJob } from '../handlers/create_translation_job';
import { eq } from 'drizzle-orm';

describe('createTranslationJob', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Helper function to create a test video
  const createTestVideo = async (userId: string = 'test-user') => {
    const result = await db.insert(videosTable)
      .values({
        filename: 'test-video.mp4',
        original_filename: 'my-video.mp4',
        file_path: '/uploads/test-video.mp4',
        file_size: 1024000,
        duration: '120.50', // 2 minutes 30.5 seconds
        mime_type: 'video/mp4',
        user_id: userId
      })
      .returning()
      .execute();

    return result[0];
  };

  it('should create a translation job successfully', async () => {
    // Create prerequisite video
    const video = await createTestVideo();

    const input: CreateTranslationJobInput = {
      video_id: video.id,
      target_language: 'es',
      user_id: 'test-user'
    };

    const result = await createTranslationJob(input);

    // Verify basic fields
    expect(result.id).toBeDefined();
    expect(result.video_id).toEqual(video.id);
    expect(result.target_language).toEqual('es');
    expect(result.status).toEqual('pending');
    expect(result.progress_percentage).toEqual(0);
    expect(result.original_language).toBeNull();
    expect(result.error_message).toBeNull();
    expect(result.translated_audio_path).toBeNull();
    expect(result.completed_at).toBeNull();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save translation job to database', async () => {
    // Create prerequisite video
    const video = await createTestVideo();

    const input: CreateTranslationJobInput = {
      video_id: video.id,
      target_language: 'fr',
      user_id: 'test-user'
    };

    const result = await createTranslationJob(input);

    // Query database to verify job was created
    const jobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.id, result.id))
      .execute();

    expect(jobs).toHaveLength(1);
    const savedJob = jobs[0];
    expect(savedJob.video_id).toEqual(video.id);
    expect(savedJob.target_language).toEqual('fr');
    expect(savedJob.status).toEqual('pending');
    expect(savedJob.progress_percentage).toEqual(0);
    expect(savedJob.created_at).toBeInstanceOf(Date);
  });

  it('should reject when video does not exist', async () => {
    const input: CreateTranslationJobInput = {
      video_id: 999, // Non-existent video ID
      target_language: 'de',
      user_id: 'test-user'
    };

    await expect(createTranslationJob(input)).rejects.toThrow(/video not found/i);
  });

  it('should reject when user does not own the video', async () => {
    // Create video owned by different user
    const video = await createTestVideo('other-user');

    const input: CreateTranslationJobInput = {
      video_id: video.id,
      target_language: 'it',
      user_id: 'test-user' // Different user trying to translate
    };

    await expect(createTranslationJob(input)).rejects.toThrow(/permission/i);
  });

  it('should create multiple translation jobs for different languages', async () => {
    // Create prerequisite video
    const video = await createTestVideo();

    // Create jobs for different target languages
    const input1: CreateTranslationJobInput = {
      video_id: video.id,
      target_language: 'es',
      user_id: 'test-user'
    };

    const input2: CreateTranslationJobInput = {
      video_id: video.id,
      target_language: 'fr',
      user_id: 'test-user'
    };

    const job1 = await createTranslationJob(input1);
    const job2 = await createTranslationJob(input2);

    // Verify both jobs were created with different IDs
    expect(job1.id).not.toEqual(job2.id);
    expect(job1.target_language).toEqual('es');
    expect(job2.target_language).toEqual('fr');
    expect(job1.video_id).toEqual(video.id);
    expect(job2.video_id).toEqual(video.id);

    // Verify both are in database
    const allJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.video_id, video.id))
      .execute();

    expect(allJobs).toHaveLength(2);
  });

  it('should handle different language codes correctly', async () => {
    // Create prerequisite video
    const video = await createTestVideo();

    const testCases = [
      { target_language: 'en' as const },
      { target_language: 'ja' as const },
      { target_language: 'zh' as const },
      { target_language: 'ar' as const }
    ];

    for (const testCase of testCases) {
      const input: CreateTranslationJobInput = {
        video_id: video.id,
        target_language: testCase.target_language,
        user_id: 'test-user'
      };

      const result = await createTranslationJob(input);
      expect(result.target_language).toEqual(testCase.target_language);
    }

    // Verify all jobs were created
    const allJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.video_id, video.id))
      .execute();

    expect(allJobs).toHaveLength(testCases.length);
  });

  it('should set correct default values for all fields', async () => {
    // Create prerequisite video
    const video = await createTestVideo();

    const input: CreateTranslationJobInput = {
      video_id: video.id,
      target_language: 'pt',
      user_id: 'test-user'
    };

    const result = await createTranslationJob(input);

    // Verify all default values are set correctly
    expect(result.status).toEqual('pending');
    expect(result.progress_percentage).toEqual(0);
    expect(result.original_language).toBeNull(); // Will be detected later
    expect(result.error_message).toBeNull();
    expect(result.translated_audio_path).toBeNull();
    expect(result.completed_at).toBeNull();
    expect(result.created_at).toBeInstanceOf(Date);

    // Verify created_at is recent (within last few seconds)
    const now = new Date();
    const timeDiff = now.getTime() - result.created_at.getTime();
    expect(timeDiff).toBeLessThan(5000); // Less than 5 seconds
  });
});