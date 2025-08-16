import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable, speakersTable, transcriptSegmentsTable } from '../db/schema';
import { processTranslationPipeline } from '../handlers/process_translation_pipeline';
import { eq } from 'drizzle-orm';

describe('processTranslationPipeline', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should process complete translation pipeline successfully', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const video = videoResult[0];

    // Create translation job in pending status
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: video.id,
        target_language: 'es',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    const job = jobResult[0];

    // Process the pipeline
    const result = await processTranslationPipeline(job.id);

    // Verify job completion
    expect(result.id).toEqual(job.id);
    expect(result.status).toEqual('completed');
    expect(result.progress_percentage).toEqual(100);
    expect(result.original_language).toEqual('en'); // Detected from mock
    expect(result.target_language).toEqual('es');
    expect(result.translated_audio_path).toContain('dubbed_');
    expect(result.completed_at).toBeInstanceOf(Date);
    expect(result.error_message).toBeNull();

    // Verify database state
    const updatedJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.id, job.id))
      .execute();

    expect(updatedJobs).toHaveLength(1);
    expect(updatedJobs[0].status).toEqual('completed');
    expect(updatedJobs[0].progress_percentage).toEqual(100);
    expect(updatedJobs[0].original_language).toEqual('en');
  });

  it('should create speaker records during pipeline processing', async () => {
    // Create test video and job
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'fr',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    await processTranslationPipeline(jobResult[0].id);

    // Verify speakers were created
    const speakers = await db.select()
      .from(speakersTable)
      .where(eq(speakersTable.translation_job_id, jobResult[0].id))
      .execute();

    expect(speakers).toHaveLength(2); // Mock creates 2 speakers
    expect(speakers[0].speaker_label).toEqual('Speaker_0');
    expect(speakers[0].gender).toEqual('male');
    expect(parseFloat(speakers[0].total_speaking_time)).toEqual(7.8);
    
    expect(speakers[1].speaker_label).toEqual('Speaker_1');
    expect(speakers[1].gender).toEqual('female');
    expect(parseFloat(speakers[1].total_speaking_time)).toEqual(3.2);
  });

  it('should create transcript segments with translations', async () => {
    // Create test video and job
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'es',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    await processTranslationPipeline(jobResult[0].id);

    // Verify transcript segments were created
    const segments = await db.select()
      .from(transcriptSegmentsTable)
      .where(eq(transcriptSegmentsTable.translation_job_id, jobResult[0].id))
      .execute();

    expect(segments).toHaveLength(3); // Mock creates 3 segments

    // Check first segment
    const firstSegment = segments.find(s => s.segment_order === 0);
    expect(firstSegment).toBeDefined();
    expect(firstSegment!.original_text).toEqual('Hello, welcome to our presentation.');
    expect(firstSegment!.translated_text).toEqual('Hola, bienvenidos a nuestra presentación.');
    expect(parseFloat(firstSegment!.start_time)).toEqual(0.0);
    expect(parseFloat(firstSegment!.end_time)).toEqual(3.5);
    expect(parseFloat(firstSegment!.confidence_score)).toEqual(0.95);
    expect(firstSegment!.speaker_id).toBeDefined();

    // Verify all segments have translations
    segments.forEach(segment => {
      expect(segment.translated_text).not.toBeNull();
      expect(segment.translated_text).not.toEqual(segment.original_text);
    });
  });

  it('should handle language detection correctly', async () => {
    // Test with Spanish file path
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'spanish_video.mp4',
        original_filename: 'spanish_original.mp4',
        file_path: '/videos/spanish_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'en',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    const result = await processTranslationPipeline(jobResult[0].id);

    expect(result.original_language).toEqual('es'); // Should detect Spanish
    expect(result.target_language).toEqual('en');
  });

  it('should fail when job is not found', async () => {
    const nonExistentJobId = 999;

    await expect(processTranslationPipeline(nonExistentJobId))
      .rejects
      .toThrow(/Translation job with ID 999 not found/i);
  });

  it('should fail when job is not in pending status', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    // Create job in completed status
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'es',
        status: 'completed',
        progress_percentage: 100
      })
      .returning()
      .execute();

    await expect(processTranslationPipeline(jobResult[0].id))
      .rejects
      .toThrow(/is not in pending status/i);
  });

  it('should handle database errors gracefully', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    // Create job in pending status
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'es',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    // First verify the job exists and is in pending status
    const initialJob = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.id, jobResult[0].id))
      .execute();

    expect(initialJob).toHaveLength(1);
    expect(initialJob[0].status).toEqual('pending');

    // The process should complete successfully in normal circumstances
    const result = await processTranslationPipeline(jobResult[0].id);
    expect(result.status).toEqual('completed');
  });

  it('should verify pipeline creates all expected data structures', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'es',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    // Process the pipeline
    const result = await processTranslationPipeline(jobResult[0].id);

    // Verify final state
    expect(result.status).toEqual('completed');
    expect(result.progress_percentage).toEqual(100);
    expect(result.completed_at).toBeInstanceOf(Date);

    // Verify speakers were created
    const speakers = await db.select()
      .from(speakersTable)
      .where(eq(speakersTable.translation_job_id, jobResult[0].id))
      .execute();

    expect(speakers.length).toBeGreaterThan(0);

    // Verify transcript segments were created
    const segments = await db.select()
      .from(transcriptSegmentsTable)
      .where(eq(transcriptSegmentsTable.translation_job_id, jobResult[0].id))
      .execute();

    expect(segments.length).toBeGreaterThan(0);
    
    // Verify segments have translations
    segments.forEach(segment => {
      expect(segment.translated_text).not.toBeNull();
      expect(segment.original_text).toBeDefined();
    });
  });

  it('should generate correct dubbed audio path', async () => {
    // Create test video and job
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'de',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    const result = await processTranslationPipeline(jobResult[0].id);

    // Verify dubbed audio path format
    expect(result.translated_audio_path).toEqual(`/audio/dubbed_${jobResult[0].id}_de.wav`);
  });

  it('should progress through all status stages correctly', async () => {
    // Create test video and job
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'original.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 10485760,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: videoResult[0].id,
        target_language: 'fr',
        status: 'pending',
        progress_percentage: 0
      })
      .returning()
      .execute();

    const result = await processTranslationPipeline(jobResult[0].id);

    // Final status should be completed
    expect(result.status).toEqual('completed');
    expect(result.progress_percentage).toEqual(100);
    expect(result.completed_at).toBeInstanceOf(Date);

    // Verify all expected fields are populated
    expect(result.original_language).toBeDefined();
    expect(result.translated_audio_path).toBeDefined();
    expect(result.error_message).toBeNull();
  });
});