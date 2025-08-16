import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable, translationJobsTable, speakersTable } from '../db/schema';
import { type CreateSpeakerInput } from '../schema';
import { createSpeaker } from '../handlers/create_speaker';
import { eq, and } from 'drizzle-orm';

// Test data for prerequisites
const testVideo = {
  filename: 'test-video.mp4',
  original_filename: 'original-video.mp4',
  file_path: '/uploads/test-video.mp4',
  file_size: 1024000,
  duration: '120.50',
  mime_type: 'video/mp4',
  user_id: 'user123'
};

const testTranslationJob = {
  video_id: 1, // Will be set after video creation
  target_language: 'es' as const,
  status: 'transcribing' as const,
  progress_percentage: 50
};

const testSpeakerInput: CreateSpeakerInput = {
  translation_job_id: 1, // Will be set after job creation
  speaker_label: 'Speaker_0',
  speaker_name: 'John Doe',
  gender: 'male',
  total_speaking_time: 45.75
};

describe('createSpeaker', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Helper to create prerequisite data
  const createPrerequisites = async () => {
    // Create video
    const videoResult = await db.insert(videosTable)
      .values(testVideo)
      .returning()
      .execute();

    // Create translation job
    const jobResult = await db.insert(translationJobsTable)
      .values({
        ...testTranslationJob,
        video_id: videoResult[0].id
      })
      .returning()
      .execute();

    return {
      video: videoResult[0],
      translationJob: jobResult[0]
    };
  };

  it('should create a speaker successfully', async () => {
    const { translationJob } = await createPrerequisites();

    const input: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id
    };

    const result = await createSpeaker(input);

    // Verify basic fields
    expect(result.translation_job_id).toEqual(translationJob.id);
    expect(result.speaker_label).toEqual('Speaker_0');
    expect(result.speaker_name).toEqual('John Doe');
    expect(result.gender).toEqual('male');
    expect(result.total_speaking_time).toEqual(45.75);
    expect(typeof result.total_speaking_time).toEqual('number');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save speaker to database correctly', async () => {
    const { translationJob } = await createPrerequisites();

    const input: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id
    };

    const result = await createSpeaker(input);

    // Query the database to verify
    const speakers = await db.select()
      .from(speakersTable)
      .where(eq(speakersTable.id, result.id))
      .execute();

    expect(speakers).toHaveLength(1);
    expect(speakers[0].translation_job_id).toEqual(translationJob.id);
    expect(speakers[0].speaker_label).toEqual('Speaker_0');
    expect(speakers[0].speaker_name).toEqual('John Doe');
    expect(speakers[0].gender).toEqual('male');
    expect(parseFloat(speakers[0].total_speaking_time)).toEqual(45.75);
    expect(speakers[0].created_at).toBeInstanceOf(Date);
  });

  it('should handle null speaker_name correctly', async () => {
    const { translationJob } = await createPrerequisites();

    const input: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id,
      speaker_name: null
    };

    const result = await createSpeaker(input);

    expect(result.speaker_name).toBeNull();

    // Verify in database
    const speakers = await db.select()
      .from(speakersTable)
      .where(eq(speakersTable.id, result.id))
      .execute();

    expect(speakers[0].speaker_name).toBeNull();
  });

  it('should handle different gender values', async () => {
    const { translationJob } = await createPrerequisites();

    // Test female gender
    const femaleInput: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id,
      speaker_label: 'Speaker_1',
      gender: 'female'
    };

    const femaleResult = await createSpeaker(femaleInput);
    expect(femaleResult.gender).toEqual('female');

    // Test unknown gender
    const unknownInput: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id,
      speaker_label: 'Speaker_2',
      gender: 'unknown'
    };

    const unknownResult = await createSpeaker(unknownInput);
    expect(unknownResult.gender).toEqual('unknown');
  });

  it('should handle zero total_speaking_time', async () => {
    const { translationJob } = await createPrerequisites();

    const input: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id,
      total_speaking_time: 0
    };

    const result = await createSpeaker(input);
    expect(result.total_speaking_time).toEqual(0);
    expect(typeof result.total_speaking_time).toEqual('number');
  });

  it('should throw error when translation job does not exist', async () => {
    const input: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: 99999 // Non-existent job ID
    };

    await expect(createSpeaker(input)).rejects.toThrow(/translation job.*not found/i);
  });

  it('should throw error when speaker_label already exists for the job', async () => {
    const { translationJob } = await createPrerequisites();

    const input: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id
    };

    // Create first speaker
    await createSpeaker(input);

    // Attempt to create duplicate speaker with same label
    const duplicateInput: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id,
      speaker_name: 'Different Name' // Different name but same label
    };

    await expect(createSpeaker(duplicateInput)).rejects.toThrow(/speaker.*already exists/i);
  });

  it('should allow same speaker_label for different translation jobs', async () => {
    // Create two translation jobs
    const { translationJob: job1 } = await createPrerequisites();
    
    // Create second video and job
    const video2 = await db.insert(videosTable)
      .values({
        ...testVideo,
        filename: 'test-video-2.mp4',
        original_filename: 'original-video-2.mp4'
      })
      .returning()
      .execute();

    const job2 = await db.insert(translationJobsTable)
      .values({
        ...testTranslationJob,
        video_id: video2[0].id
      })
      .returning()
      .execute();

    // Create speakers with same label for different jobs
    const input1: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: job1.id
    };

    const input2: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: job2[0].id
    };

    const result1 = await createSpeaker(input1);
    const result2 = await createSpeaker(input2);

    expect(result1.speaker_label).toEqual(result2.speaker_label);
    expect(result1.translation_job_id).not.toEqual(result2.translation_job_id);
  });

  it('should handle decimal total_speaking_time values correctly', async () => {
    const { translationJob } = await createPrerequisites();

    const input: CreateSpeakerInput = {
      ...testSpeakerInput,
      translation_job_id: translationJob.id,
      total_speaking_time: 123.46 // Use precision that matches database schema (2 decimal places)
    };

    const result = await createSpeaker(input);
    expect(result.total_speaking_time).toEqual(123.46);
    expect(typeof result.total_speaking_time).toEqual('number');

    // Verify precision is maintained in database
    const speakers = await db.select()
      .from(speakersTable)
      .where(eq(speakersTable.id, result.id))
      .execute();

    expect(parseFloat(speakers[0].total_speaking_time)).toEqual(123.46);
  });
});