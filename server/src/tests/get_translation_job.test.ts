import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable, speakersTable, transcriptSegmentsTable } from '../db/schema';
import { type GetTranslationJobInput } from '../schema';
import { getTranslationJob } from '../handlers/get_translation_job';

describe('getTranslationJob', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return translation job with all details', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'user_video.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 2048000,
        duration: '150.75', // Numeric field as string
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const video = videoResult[0];

    // Create test translation job
    const completedAt = new Date();
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: video.id,
        original_language: 'en',
        target_language: 'es',
        status: 'completed',
        progress_percentage: 100,
        error_message: null,
        translated_audio_path: '/audio/translated.mp3',
        completed_at: completedAt
      })
      .returning()
      .execute();

    const job = jobResult[0];

    // Create test speakers
    await db.insert(speakersTable)
      .values([
        {
          translation_job_id: job.id,
          speaker_label: 'Speaker_0',
          speaker_name: 'John',
          gender: 'male',
          total_speaking_time: '45.5'
        },
        {
          translation_job_id: job.id,
          speaker_label: 'Speaker_1',
          speaker_name: 'Jane',
          gender: 'female',
          total_speaking_time: '52.25'
        }
      ])
      .execute();

    // Create test transcript segments
    await db.insert(transcriptSegmentsTable)
      .values([
        {
          translation_job_id: job.id,
          speaker_id: null,
          start_time: '0.000',
          end_time: '2.500',
          original_text: 'Hello world',
          translated_text: 'Hola mundo',
          confidence_score: '0.95',
          segment_order: 1
        },
        {
          translation_job_id: job.id,
          speaker_id: null,
          start_time: '2.500',
          end_time: '5.000',
          original_text: 'How are you?',
          translated_text: '¿Cómo estás?',
          confidence_score: '0.88',
          segment_order: 2
        },
        {
          translation_job_id: job.id,
          speaker_id: null,
          start_time: '5.000',
          end_time: '8.250',
          original_text: 'Nice to meet you',
          translated_text: 'Mucho gusto',
          confidence_score: '0.92',
          segment_order: 3
        }
      ])
      .execute();

    const input: GetTranslationJobInput = {
      job_id: job.id,
      user_id: 'user123'
    };

    const result = await getTranslationJob(input);

    // Verify complete result structure
    expect(result).not.toBeNull();
    expect(result!.job.id).toEqual(job.id);
    expect(result!.job.video_id).toEqual(video.id);
    expect(result!.job.original_language).toEqual('en');
    expect(result!.job.target_language).toEqual('es');
    expect(result!.job.status).toEqual('completed');
    expect(result!.job.progress_percentage).toEqual(100);
    expect(result!.job.error_message).toBeNull();
    expect(result!.job.translated_audio_path).toEqual('/audio/translated.mp3');
    expect(result!.job.created_at).toBeInstanceOf(Date);
    expect(result!.job.completed_at).toBeInstanceOf(Date);

    // Verify video details
    expect(result!.video.id).toEqual(video.id);
    expect(result!.video.filename).toEqual('test_video.mp4');
    expect(result!.video.original_filename).toEqual('user_video.mp4');
    expect(result!.video.file_path).toEqual('/videos/test_video.mp4');
    expect(result!.video.file_size).toEqual(2048000);
    expect(result!.video.duration).toEqual(150.75); // Converted to number
    expect(typeof result!.video.duration).toEqual('number');
    expect(result!.video.mime_type).toEqual('video/mp4');
    expect(result!.video.uploaded_at).toBeInstanceOf(Date);
    expect(result!.video.user_id).toEqual('user123');

    // Verify counts
    expect(result!.speakers_count).toEqual(2);
    expect(result!.segments_count).toEqual(3);
  });

  it('should return null for non-existent job', async () => {
    const input: GetTranslationJobInput = {
      job_id: 99999,
      user_id: 'user123'
    };

    const result = await getTranslationJob(input);

    expect(result).toBeNull();
  });

  it('should return null when user does not own the video', async () => {
    // Create video owned by different user
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'other_video.mp4',
        original_filename: 'other_user_video.mp4',
        file_path: '/videos/other_video.mp4',
        file_size: 1024000,
        duration: '90.0',
        mime_type: 'video/mp4',
        user_id: 'other_user'
      })
      .returning()
      .execute();

    // Create translation job for that video
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        original_language: 'fr',
        target_language: 'de',
        status: 'processing',
        progress_percentage: 50
      })
      .returning()
      .execute();

    // Try to access with different user
    const input: GetTranslationJobInput = {
      job_id: jobResult[0].id,
      user_id: 'user123' // Different from owner
    };

    const result = await getTranslationJob(input);

    expect(result).toBeNull();
  });

  it('should return correct counts when no speakers or segments exist', async () => {
    // Create video and translation job without speakers/segments
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'minimal_video.mp4',
        original_filename: 'minimal.mp4',
        file_path: '/videos/minimal_video.mp4',
        file_size: 512000,
        duration: '30.0',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'ja',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    const input: GetTranslationJobInput = {
      job_id: jobResult[0].id,
      user_id: 'user123'
    };

    const result = await getTranslationJob(input);

    expect(result).not.toBeNull();
    expect(result!.speakers_count).toEqual(0);
    expect(result!.segments_count).toEqual(0);
    expect(result!.job.status).toEqual('pending');
    expect(result!.job.progress_percentage).toEqual(0);
    expect(result!.job.original_language).toBeNull();
  });

  it('should handle job with null optional fields correctly', async () => {
    // Create video and minimal job with null fields
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'null_fields_video.mp4',
        original_filename: 'null_fields.mp4',
        file_path: '/videos/null_fields_video.mp4',
        file_size: 1500000,
        duration: '75.5',
        mime_type: 'video/mp4',
        user_id: 'user456'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        original_language: null, // Not detected yet
        target_language: 'pt',
        status: 'language_detection',
        progress_percentage: 10,
        error_message: null,
        translated_audio_path: null, // Not created yet
        completed_at: null // Not completed
      })
      .returning()
      .execute();

    const input: GetTranslationJobInput = {
      job_id: jobResult[0].id,
      user_id: 'user456'
    };

    const result = await getTranslationJob(input);

    expect(result).not.toBeNull();
    expect(result!.job.original_language).toBeNull();
    expect(result!.job.error_message).toBeNull();
    expect(result!.job.translated_audio_path).toBeNull();
    expect(result!.job.completed_at).toBeNull();
    expect(result!.job.status).toEqual('language_detection');
    expect(result!.job.progress_percentage).toEqual(10);
  });

  it('should handle failed job with error message', async () => {
    // Create video and failed job
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'failed_video.mp4',
        original_filename: 'failed.mp4',
        file_path: '/videos/failed_video.mp4',
        file_size: 3000000,
        duration: '200.0',
        mime_type: 'video/mp4',
        user_id: 'user789'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        original_language: 'de',
        target_language: 'zh',
        status: 'failed',
        progress_percentage: 25,
        error_message: 'Language not supported for translation',
        translated_audio_path: null
      })
      .returning()
      .execute();

    const input: GetTranslationJobInput = {
      job_id: jobResult[0].id,
      user_id: 'user789'
    };

    const result = await getTranslationJob(input);

    expect(result).not.toBeNull();
    expect(result!.job.status).toEqual('failed');
    expect(result!.job.error_message).toEqual('Language not supported for translation');
    expect(result!.job.progress_percentage).toEqual(25);
    expect(result!.job.translated_audio_path).toBeNull();
  });
});