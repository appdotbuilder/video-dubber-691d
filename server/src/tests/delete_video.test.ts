import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable, speakersTable, transcriptSegmentsTable } from '../db/schema';
import { deleteVideo } from '../handlers/delete_video';
import { eq } from 'drizzle-orm';

const testVideo = {
  filename: 'test_video.mp4',
  original_filename: 'original_test.mp4',
  file_path: '/videos/test_video.mp4',
  file_size: 1024000,
  duration: '120.5',
  mime_type: 'video/mp4',
  user_id: 'user123'
};

const testTranslationJob = {
  video_id: 0, // Will be set after video creation
  original_language: 'en' as const,
  target_language: 'es' as const,
  status: 'completed' as const,
  progress_percentage: 100,
  translated_audio_path: '/audio/translated_test.wav'
};

const testSpeaker = {
  translation_job_id: 0, // Will be set after job creation
  speaker_label: 'Speaker_0',
  speaker_name: 'Test Speaker',
  gender: 'male' as const,
  total_speaking_time: '45.5'
};

const testTranscriptSegment = {
  translation_job_id: 0, // Will be set after job creation
  speaker_id: 0, // Will be set after speaker creation
  start_time: '10.5',
  end_time: '15.2',
  original_text: 'Hello world',
  translated_text: 'Hola mundo',
  confidence_score: '0.95',
  segment_order: 0
};

describe('deleteVideo', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should delete a video owned by the user', async () => {
    // Create test video
    const videoResults = await db.insert(videosTable)
      .values(testVideo)
      .returning()
      .execute();
    const video = videoResults[0];

    // Delete the video
    const result = await deleteVideo(video.id, 'user123');

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(video.id);
    expect(result!.filename).toEqual('test_video.mp4');
    expect(result!.duration).toEqual(120.5); // Numeric conversion
    expect(typeof result!.duration).toBe('number');

    // Verify video is deleted from database
    const remainingVideos = await db.select()
      .from(videosTable)
      .where(eq(videosTable.id, video.id))
      .execute();

    expect(remainingVideos).toHaveLength(0);
  });

  it('should return null for non-existent video', async () => {
    const result = await deleteVideo(999, 'user123');
    expect(result).toBeNull();
  });

  it('should return null when user does not own the video', async () => {
    // Create video for user123
    const videoResults = await db.insert(videosTable)
      .values(testVideo)
      .returning()
      .execute();
    const video = videoResults[0];

    // Try to delete with different user
    const result = await deleteVideo(video.id, 'different_user');
    expect(result).toBeNull();

    // Verify video still exists
    const remainingVideos = await db.select()
      .from(videosTable)
      .where(eq(videosTable.id, video.id))
      .execute();

    expect(remainingVideos).toHaveLength(1);
  });

  it('should cascade delete all related records', async () => {
    // Create test video
    const videoResults = await db.insert(videosTable)
      .values(testVideo)
      .returning()
      .execute();
    const video = videoResults[0];

    // Create translation job
    const jobResults = await db.insert(translationJobsTable)
      .values({ ...testTranslationJob, video_id: video.id })
      .returning()
      .execute();
    const job = jobResults[0];

    // Create speaker
    const speakerResults = await db.insert(speakersTable)
      .values({ ...testSpeaker, translation_job_id: job.id })
      .returning()
      .execute();
    const speaker = speakerResults[0];

    // Create transcript segment
    await db.insert(transcriptSegmentsTable)
      .values({
        ...testTranscriptSegment,
        translation_job_id: job.id,
        speaker_id: speaker.id
      })
      .execute();

    // Delete the video
    const result = await deleteVideo(video.id, 'user123');
    expect(result).not.toBeNull();

    // Verify all related records are deleted due to cascading
    const remainingJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.video_id, video.id))
      .execute();

    const remainingSpeakers = await db.select()
      .from(speakersTable)
      .where(eq(speakersTable.translation_job_id, job.id))
      .execute();

    const remainingSegments = await db.select()
      .from(transcriptSegmentsTable)
      .where(eq(transcriptSegmentsTable.translation_job_id, job.id))
      .execute();

    expect(remainingJobs).toHaveLength(0);
    expect(remainingSpeakers).toHaveLength(0);
    expect(remainingSegments).toHaveLength(0);
  });

  it('should handle multiple translation jobs with different audio paths', async () => {
    // Create test video
    const videoResults = await db.insert(videosTable)
      .values(testVideo)
      .returning()
      .execute();
    const video = videoResults[0];

    // Create multiple translation jobs
    await db.insert(translationJobsTable)
      .values([
        { ...testTranslationJob, video_id: video.id, target_language: 'es', translated_audio_path: '/audio/spanish.wav' },
        { ...testTranslationJob, video_id: video.id, target_language: 'fr', translated_audio_path: '/audio/french.wav' },
        { ...testTranslationJob, video_id: video.id, target_language: 'de', translated_audio_path: null }
      ])
      .execute();

    // Delete the video
    const result = await deleteVideo(video.id, 'user123');
    expect(result).not.toBeNull();

    // Verify video and all jobs are deleted
    const remainingVideos = await db.select()
      .from(videosTable)
      .where(eq(videosTable.id, video.id))
      .execute();

    const remainingJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.video_id, video.id))
      .execute();

    expect(remainingVideos).toHaveLength(0);
    expect(remainingJobs).toHaveLength(0);
  });

  it('should preserve numeric field types correctly', async () => {
    // Create video with specific numeric values
    const videoWithPreciseValues = {
      ...testVideo,
      file_size: 2048576,
      duration: '150.75'
    };

    const videoResults = await db.insert(videosTable)
      .values(videoWithPreciseValues)
      .returning()
      .execute();
    const video = videoResults[0];

    const result = await deleteVideo(video.id, 'user123');

    expect(result).not.toBeNull();
    expect(result!.file_size).toEqual(2048576);
    expect(typeof result!.file_size).toBe('number');
    expect(result!.duration).toEqual(150.75);
    expect(typeof result!.duration).toBe('number');
  });
});