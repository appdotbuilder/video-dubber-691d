import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable, speakersTable, transcriptSegmentsTable } from '../db/schema';
import { type GetUserTranslationJobsInput } from '../schema';
import { getUserTranslationJobs } from '../handlers/get_user_translation_jobs';

describe('getUserTranslationJobs', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  const createTestVideo = async (userId: string, filename: string = 'test_video.mp4') => {
    const result = await db.insert(videosTable)
      .values({
        filename: filename,
        original_filename: `original_${filename}`,
        file_path: `/videos/${filename}`,
        file_size: 1024000,
        duration: '120.5', // Convert to string for numeric column
        mime_type: 'video/mp4',
        user_id: userId
      })
      .returning()
      .execute();
    return result[0];
  };

  const createTestTranslationJob = async (videoId: number, status: any = 'pending', targetLanguage: any = 'es') => {
    const result = await db.insert(translationJobsTable)
      .values({
        video_id: videoId,
        target_language: targetLanguage,
        status: status,
        progress_percentage: 0
      })
      .returning()
      .execute();
    return result[0];
  };

  const createTestSpeaker = async (jobId: number, label: string = 'Speaker_0') => {
    const result = await db.insert(speakersTable)
      .values({
        translation_job_id: jobId,
        speaker_label: label,
        gender: 'unknown',
        total_speaking_time: '30.5' // Convert to string for numeric column
      })
      .returning()
      .execute();
    return result[0];
  };

  const createTestSegment = async (jobId: number, speakerId?: number) => {
    const result = await db.insert(transcriptSegmentsTable)
      .values({
        translation_job_id: jobId,
        speaker_id: speakerId || null,
        start_time: '0.0', // Convert to string for numeric column
        end_time: '5.5', // Convert to string for numeric column
        original_text: 'Test segment',
        confidence_score: '0.95', // Convert to string for numeric column
        segment_order: 0
      })
      .returning()
      .execute();
    return result[0];
  };

  it('should return translation jobs for a user', async () => {
    const userId = 'user123';
    const video = await createTestVideo(userId);
    const job = await createTestTranslationJob(video.id, 'completed');
    
    // Create speakers and segments for counting
    const speaker = await createTestSpeaker(job.id);
    await createTestSegment(job.id, speaker.id);
    await createTestSegment(job.id, speaker.id);

    const input: GetUserTranslationJobsInput = {
      user_id: userId
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(1);
    
    const jobDetails = result[0];
    expect(jobDetails.job.id).toEqual(job.id);
    expect(jobDetails.job.status).toEqual('completed');
    expect(jobDetails.job.target_language).toEqual('es');
    
    expect(jobDetails.video.id).toEqual(video.id);
    expect(jobDetails.video.user_id).toEqual(userId);
    expect(typeof jobDetails.video.duration).toEqual('number');
    expect(jobDetails.video.duration).toEqual(120.5);
    
    expect(jobDetails.speakers_count).toEqual(1);
    expect(jobDetails.segments_count).toEqual(2);
  });

  it('should return empty array for user with no translation jobs', async () => {
    const input: GetUserTranslationJobsInput = {
      user_id: 'nonexistent_user'
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(0);
  });

  it('should filter by status when provided', async () => {
    const userId = 'user123';
    const video1 = await createTestVideo(userId, 'video1.mp4');
    const video2 = await createTestVideo(userId, 'video2.mp4');
    
    await createTestTranslationJob(video1.id, 'completed');
    await createTestTranslationJob(video2.id, 'pending');

    const input: GetUserTranslationJobsInput = {
      user_id: userId,
      status: 'completed'
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(1);
    expect(result[0].job.status).toEqual('completed');
  });

  it('should apply pagination with limit and offset', async () => {
    const userId = 'user123';
    
    // Create 5 translation jobs
    for (let i = 1; i <= 5; i++) {
      const video = await createTestVideo(userId, `video${i}.mp4`);
      await createTestTranslationJob(video.id);
    }

    // Test limit
    const limitInput: GetUserTranslationJobsInput = {
      user_id: userId,
      limit: 2
    };

    const limitResult = await getUserTranslationJobs(limitInput);
    expect(limitResult).toHaveLength(2);

    // Test offset
    const offsetInput: GetUserTranslationJobsInput = {
      user_id: userId,
      limit: 2,
      offset: 2
    };

    const offsetResult = await getUserTranslationJobs(offsetInput);
    expect(offsetResult).toHaveLength(2);
    
    // Results should be different due to offset
    expect(offsetResult[0].job.id).not.toEqual(limitResult[0].job.id);
  });

  it('should use default pagination values', async () => {
    const userId = 'user123';
    
    // Create 15 translation jobs (more than default limit of 10)
    for (let i = 1; i <= 15; i++) {
      const video = await createTestVideo(userId, `video${i}.mp4`);
      await createTestTranslationJob(video.id);
    }

    const input: GetUserTranslationJobsInput = {
      user_id: userId
    };

    const result = await getUserTranslationJobs(input);
    
    // Should return default limit of 10
    expect(result).toHaveLength(10);
  });

  it('should order results by creation date descending', async () => {
    const userId = 'user123';
    
    // Create jobs with slight delays to ensure different timestamps
    const video1 = await createTestVideo(userId, 'video1.mp4');
    const job1 = await createTestTranslationJob(video1.id);
    
    // Small delay to ensure different timestamps
    await new Promise(resolve => setTimeout(resolve, 10));
    
    const video2 = await createTestVideo(userId, 'video2.mp4');
    const job2 = await createTestTranslationJob(video2.id);

    const input: GetUserTranslationJobsInput = {
      user_id: userId
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(2);
    // Most recent job should be first
    expect(result[0].job.id).toEqual(job2.id);
    expect(result[1].job.id).toEqual(job1.id);
  });

  it('should return jobs with zero counts when no speakers or segments exist', async () => {
    const userId = 'user123';
    const video = await createTestVideo(userId);
    const job = await createTestTranslationJob(video.id);

    const input: GetUserTranslationJobsInput = {
      user_id: userId
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(1);
    expect(result[0].speakers_count).toEqual(0);
    expect(result[0].segments_count).toEqual(0);
  });

  it('should only return jobs for the specified user', async () => {
    const user1 = 'user1';
    const user2 = 'user2';
    
    const video1 = await createTestVideo(user1, 'user1_video.mp4');
    const video2 = await createTestVideo(user2, 'user2_video.mp4');
    
    await createTestTranslationJob(video1.id);
    await createTestTranslationJob(video2.id);

    const input: GetUserTranslationJobsInput = {
      user_id: user1
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(1);
    expect(result[0].video.user_id).toEqual(user1);
  });

  it('should handle multiple target languages', async () => {
    const userId = 'user123';
    const video1 = await createTestVideo(userId, 'video1.mp4');
    const video2 = await createTestVideo(userId, 'video2.mp4');
    
    await createTestTranslationJob(video1.id, 'completed', 'fr');
    await createTestTranslationJob(video2.id, 'completed', 'de');

    const input: GetUserTranslationJobsInput = {
      user_id: userId
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(2);
    const targetLanguages = result.map(r => r.job.target_language).sort();
    expect(targetLanguages).toEqual(['de', 'fr']);
  });

  it('should handle all translation status types', async () => {
    const userId = 'user123';
    const statuses = ['pending', 'processing', 'completed', 'failed'] as const;
    
    for (const status of statuses) {
      const video = await createTestVideo(userId, `${status}_video.mp4`);
      await createTestTranslationJob(video.id, status);
    }

    const input: GetUserTranslationJobsInput = {
      user_id: userId
    };

    const result = await getUserTranslationJobs(input);

    expect(result).toHaveLength(4);
    const resultStatuses = result.map(r => r.job.status).sort();
    expect(resultStatuses).toEqual([...statuses].sort());
  });
});