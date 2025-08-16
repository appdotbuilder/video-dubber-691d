import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable, speakersTable, transcriptSegmentsTable } from '../db/schema';
import { type GetTranscriptInput } from '../schema';
import { getTranscript } from '../handlers/get_transcript';

// Test input
const testInput: GetTranscriptInput = {
  job_id: 1,
  user_id: 'test-user-123'
};

describe('getTranscript', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return transcript with segments and speakers for authorized user', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'test-video.mp4',
        original_filename: 'original-video.mp4',
        file_path: '/uploads/test-video.mp4',
        file_size: 1000000,
        duration: '120.50',
        mime_type: 'video/mp4',
        user_id: 'test-user-123'
      })
      .returning()
      .execute();

    const video = videoResult[0];

    // Create translation job
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: video.id,
        original_language: 'en',
        target_language: 'es',
        status: 'completed',
        progress_percentage: 100
      })
      .returning()
      .execute();

    const job = jobResult[0];

    // Create speakers
    const speaker1Result = await db.insert(speakersTable)
      .values({
        translation_job_id: job.id,
        speaker_label: 'Speaker_0',
        speaker_name: 'John Doe',
        gender: 'male',
        total_speaking_time: '45.30'
      })
      .returning()
      .execute();

    const speaker2Result = await db.insert(speakersTable)
      .values({
        translation_job_id: job.id,
        speaker_label: 'Speaker_1',
        gender: 'female',
        total_speaking_time: '38.70'
      })
      .returning()
      .execute();

    const speaker1 = speaker1Result[0];
    const speaker2 = speaker2Result[0];

    // Create transcript segments
    await db.insert(transcriptSegmentsTable)
      .values([
        {
          translation_job_id: job.id,
          speaker_id: speaker1.id,
          start_time: '0.000',
          end_time: '5.200',
          original_text: 'Hello, welcome to our presentation.',
          translated_text: 'Hola, bienvenidos a nuestra presentación.',
          confidence_score: '0.95',
          segment_order: 0
        },
        {
          translation_job_id: job.id,
          speaker_id: speaker2.id,
          start_time: '5.500',
          end_time: '10.800',
          original_text: 'Thank you for joining us today.',
          translated_text: 'Gracias por acompañarnos hoy.',
          confidence_score: '0.92',
          segment_order: 1
        },
        {
          translation_job_id: job.id,
          speaker_id: speaker1.id,
          start_time: '11.000',
          end_time: '15.300',
          original_text: 'Let us begin the demonstration.',
          translated_text: 'Comencemos la demostración.',
          confidence_score: '0.88',
          segment_order: 2
        }
      ])
      .execute();

    const result = await getTranscript({ job_id: job.id, user_id: 'test-user-123' });

    // Verify result structure
    expect(result).not.toBeNull();
    expect(result!.segments).toHaveLength(3);
    expect(result!.speakers).toHaveLength(2);

    // Verify segments are ordered correctly
    expect(result!.segments[0].segment_order).toBe(0);
    expect(result!.segments[1].segment_order).toBe(1);
    expect(result!.segments[2].segment_order).toBe(2);

    // Verify first segment data
    const firstSegment = result!.segments[0];
    expect(firstSegment.speaker_id).toBe(speaker1.id);
    expect(firstSegment.start_time).toBe(0);
    expect(firstSegment.end_time).toBe(5.2);
    expect(firstSegment.original_text).toBe('Hello, welcome to our presentation.');
    expect(firstSegment.translated_text).toBe('Hola, bienvenidos a nuestra presentación.');
    expect(firstSegment.confidence_score).toBe(0.95);
    expect(typeof firstSegment.confidence_score).toBe('number');

    // Verify numeric conversions for times
    expect(typeof firstSegment.start_time).toBe('number');
    expect(typeof firstSegment.end_time).toBe('number');

    // Verify speakers data
    const firstSpeaker = result!.speakers.find(s => s.id === speaker1.id);
    expect(firstSpeaker).toBeDefined();
    expect(firstSpeaker!.speaker_label).toBe('Speaker_0');
    expect(firstSpeaker!.speaker_name).toBe('John Doe');
    expect(firstSpeaker!.gender).toBe('male');
    expect(firstSpeaker!.total_speaking_time).toBe(45.3);
    expect(typeof firstSpeaker!.total_speaking_time).toBe('number');

    const secondSpeaker = result!.speakers.find(s => s.id === speaker2.id);
    expect(secondSpeaker).toBeDefined();
    expect(secondSpeaker!.speaker_label).toBe('Speaker_1');
    expect(secondSpeaker!.speaker_name).toBeNull();
    expect(secondSpeaker!.gender).toBe('female');
    expect(secondSpeaker!.total_speaking_time).toBe(38.7);
  });

  it('should return null for non-existent translation job', async () => {
    const result = await getTranscript({ job_id: 999, user_id: 'test-user-123' });
    expect(result).toBeNull();
  });

  it('should return null when user does not have access to the job', async () => {
    // Create test video for different user
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'other-user-video.mp4',
        original_filename: 'original-video.mp4',
        file_path: '/uploads/other-user-video.mp4',
        file_size: 500000,
        duration: '60.00',
        mime_type: 'video/mp4',
        user_id: 'other-user-456'
      })
      .returning()
      .execute();

    const video = videoResult[0];

    // Create translation job
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: video.id,
        target_language: 'fr',
        status: 'completed'
      })
      .returning()
      .execute();

    const job = jobResult[0];

    // Try to access with different user
    const result = await getTranscript({ job_id: job.id, user_id: 'test-user-123' });
    expect(result).toBeNull();
  });

  it('should return empty arrays when job has no segments or speakers', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'empty-transcript.mp4',
        original_filename: 'empty.mp4',
        file_path: '/uploads/empty-transcript.mp4',
        file_size: 100000,
        duration: '30.00',
        mime_type: 'video/mp4',
        user_id: 'test-user-123'
      })
      .returning()
      .execute();

    const video = videoResult[0];

    // Create translation job without segments/speakers
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: video.id,
        target_language: 'es',
        status: 'pending'
      })
      .returning()
      .execute();

    const job = jobResult[0];

    const result = await getTranscript({ job_id: job.id, user_id: 'test-user-123' });

    expect(result).not.toBeNull();
    expect(result!.segments).toHaveLength(0);
    expect(result!.speakers).toHaveLength(0);
  });

  it('should handle segments without speaker assignment', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'no-speaker.mp4',
        original_filename: 'no-speaker.mp4',
        file_path: '/uploads/no-speaker.mp4',
        file_size: 200000,
        duration: '45.00',
        mime_type: 'video/mp4',
        user_id: 'test-user-123'
      })
      .returning()
      .execute();

    const video = videoResult[0];

    // Create translation job
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: video.id,
        target_language: 'de',
        status: 'transcribing'
      })
      .returning()
      .execute();

    const job = jobResult[0];

    // Create segment without speaker
    await db.insert(transcriptSegmentsTable)
      .values({
        translation_job_id: job.id,
        speaker_id: null,
        start_time: '0.000',
        end_time: '3.500',
        original_text: 'Unidentified speaker text.',
        confidence_score: '0.75',
        segment_order: 0
      })
      .execute();

    const result = await getTranscript({ job_id: job.id, user_id: 'test-user-123' });

    expect(result).not.toBeNull();
    expect(result!.segments).toHaveLength(1);
    expect(result!.speakers).toHaveLength(0);
    expect(result!.segments[0].speaker_id).toBeNull();
    expect(result!.segments[0].original_text).toBe('Unidentified speaker text.');
  });

  it('should handle precision in numeric conversions', async () => {
    // Create test video
    const videoResult = await db.insert(videosTable)
      .values({
        filename: 'precision-test.mp4',
        original_filename: 'precision.mp4',
        file_path: '/uploads/precision-test.mp4',
        file_size: 150000,
        duration: '25.12', // 2 decimal places to match schema precision
        mime_type: 'video/mp4',
        user_id: 'test-user-123'
      })
      .returning()
      .execute();

    const video = videoResult[0];

    // Create translation job
    const jobResult = await db.insert(translationJobsTable)
      .values({
        video_id: video.id,
        target_language: 'ja',
        status: 'completed'
      })
      .returning()
      .execute();

    const job = jobResult[0];

    // Create speaker with precise timing (2 decimal places - matches schema scale 2)
    const speakerResult = await db.insert(speakersTable)
      .values({
        translation_job_id: job.id,
        speaker_label: 'Speaker_Precision',
        gender: 'unknown',
        total_speaking_time: '12.45' // 2 decimal places
      })
      .returning()
      .execute();

    const speaker = speakerResult[0];

    // Create segment with millisecond precision (3 decimal places - matches schema scale 3)
    await db.insert(transcriptSegmentsTable)
      .values({
        translation_job_id: job.id,
        speaker_id: speaker.id,
        start_time: '1.234', // 3 decimal places
        end_time: '5.678',   // 3 decimal places
        original_text: 'Precision test text.',
        confidence_score: '0.89', // 2 decimal places (matches schema scale 2)
        segment_order: 0
      })
      .execute();

    const result = await getTranscript({ job_id: job.id, user_id: 'test-user-123' });

    expect(result).not.toBeNull();
    expect(result!.segments[0].start_time).toBe(1.234); // 3 decimal precision maintained
    expect(result!.segments[0].end_time).toBe(5.678);   // 3 decimal precision maintained
    expect(result!.segments[0].confidence_score).toBe(0.89); // 2 decimal precision maintained
    expect(result!.speakers[0].total_speaking_time).toBe(12.45); // 2 decimal precision maintained
    
    // Verify types are numbers
    expect(typeof result!.segments[0].start_time).toBe('number');
    expect(typeof result!.segments[0].end_time).toBe('number');
    expect(typeof result!.segments[0].confidence_score).toBe('number');
    expect(typeof result!.speakers[0].total_speaking_time).toBe('number');
  });
});