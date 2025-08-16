import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable } from '../db/schema';
import { type UploadVideoInput } from '../schema';
import { uploadVideo } from '../handlers/upload_video';
import { eq } from 'drizzle-orm';

// Test input with all required fields
const testVideoInput: UploadVideoInput = {
  filename: 'test_video_123.mp4',
  original_filename: 'my_vacation_video.mp4',
  file_path: '/uploads/videos/test_video_123.mp4',
  file_size: 25600000, // 25.6 MB
  duration: 120.5, // 2 minutes 30.5 seconds
  mime_type: 'video/mp4',
  user_id: 'user123'
};

describe('uploadVideo', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should upload a video and return complete video record', async () => {
    const result = await uploadVideo(testVideoInput);

    // Basic field validation
    expect(result.id).toBeDefined();
    expect(typeof result.id).toBe('number');
    expect(result.filename).toEqual('test_video_123.mp4');
    expect(result.original_filename).toEqual('my_vacation_video.mp4');
    expect(result.file_path).toEqual('/uploads/videos/test_video_123.mp4');
    expect(result.file_size).toEqual(25600000);
    expect(result.duration).toEqual(120.5);
    expect(typeof result.duration).toBe('number'); // Test numeric conversion
    expect(result.mime_type).toEqual('video/mp4');
    expect(result.user_id).toEqual('user123');
    expect(result.uploaded_at).toBeInstanceOf(Date);
  });

  it('should save video record to database with correct data types', async () => {
    const result = await uploadVideo(testVideoInput);

    // Query the database to verify the record was saved correctly
    const videos = await db.select()
      .from(videosTable)
      .where(eq(videosTable.id, result.id))
      .execute();

    expect(videos).toHaveLength(1);
    const savedVideo = videos[0];
    
    expect(savedVideo.id).toEqual(result.id);
    expect(savedVideo.filename).toEqual('test_video_123.mp4');
    expect(savedVideo.original_filename).toEqual('my_vacation_video.mp4');
    expect(savedVideo.file_path).toEqual('/uploads/videos/test_video_123.mp4');
    expect(savedVideo.file_size).toEqual(25600000);
    expect(parseFloat(savedVideo.duration)).toEqual(120.5); // Duration stored as numeric in DB
    expect(savedVideo.mime_type).toEqual('video/mp4');
    expect(savedVideo.user_id).toEqual('user123');
    expect(savedVideo.uploaded_at).toBeInstanceOf(Date);
  });

  it('should handle different video formats and durations', async () => {
    const webmInput: UploadVideoInput = {
      filename: 'screen_recording.webm',
      original_filename: 'Screen Recording 2024-01-15.webm',
      file_path: '/uploads/videos/screen_recording.webm',
      file_size: 15000000, // 15 MB
      duration: 45.75, // 45.75 seconds
      mime_type: 'video/webm',
      user_id: 'user456'
    };

    const result = await uploadVideo(webmInput);

    expect(result.filename).toEqual('screen_recording.webm');
    expect(result.duration).toEqual(45.75);
    expect(typeof result.duration).toBe('number');
    expect(result.mime_type).toEqual('video/webm');
    expect(result.user_id).toEqual('user456');
  });

  it('should handle large file sizes correctly', async () => {
    const largeFileInput: UploadVideoInput = {
      filename: 'large_video.mov',
      original_filename: 'wedding_ceremony_full.mov',
      file_path: '/uploads/videos/large_video.mov',
      file_size: 2147483647, // Near max int value
      duration: 3600.0, // 1 hour
      mime_type: 'video/quicktime',
      user_id: 'user789'
    };

    const result = await uploadVideo(largeFileInput);

    expect(result.file_size).toEqual(2147483647);
    expect(result.duration).toEqual(3600.0);
    expect(result.mime_type).toEqual('video/quicktime');

    // Verify in database
    const videos = await db.select()
      .from(videosTable)
      .where(eq(videosTable.id, result.id))
      .execute();

    expect(videos[0].file_size).toEqual(2147483647);
    expect(parseFloat(videos[0].duration)).toEqual(3600.0);
  });

  it('should handle short duration videos with decimal precision', async () => {
    const shortVideoInput: UploadVideoInput = {
      filename: 'short_clip.mp4',
      original_filename: 'quick_moment.mp4',
      file_path: '/uploads/videos/short_clip.mp4',
      file_size: 500000, // 500 KB
      duration: 2.75, // 2.75 seconds (2 decimal places to match DB schema)
      mime_type: 'video/mp4',
      user_id: 'user999'
    };

    const result = await uploadVideo(shortVideoInput);

    expect(result.duration).toEqual(2.75);
    expect(typeof result.duration).toBe('number');
    
    // Verify precision is maintained in database
    const videos = await db.select()
      .from(videosTable)
      .where(eq(videosTable.id, result.id))
      .execute();

    expect(parseFloat(videos[0].duration)).toEqual(2.75);
  });

  it('should create multiple video records independently', async () => {
    const video1Input: UploadVideoInput = {
      ...testVideoInput,
      filename: 'video1.mp4',
      user_id: 'user1'
    };

    const video2Input: UploadVideoInput = {
      ...testVideoInput,
      filename: 'video2.mp4',
      duration: 200.0,
      user_id: 'user2'
    };

    const result1 = await uploadVideo(video1Input);
    const result2 = await uploadVideo(video2Input);

    // Should have different IDs
    expect(result1.id).not.toEqual(result2.id);
    expect(result1.filename).toEqual('video1.mp4');
    expect(result2.filename).toEqual('video2.mp4');
    expect(result1.user_id).toEqual('user1');
    expect(result2.user_id).toEqual('user2');

    // Verify both records exist in database
    const allVideos = await db.select()
      .from(videosTable)
      .execute();

    expect(allVideos).toHaveLength(2);
  });

  it('should set uploaded_at timestamp automatically', async () => {
    const beforeUpload = new Date();
    const result = await uploadVideo(testVideoInput);
    const afterUpload = new Date();

    expect(result.uploaded_at).toBeInstanceOf(Date);
    expect(result.uploaded_at.getTime()).toBeGreaterThanOrEqual(beforeUpload.getTime());
    expect(result.uploaded_at.getTime()).toBeLessThanOrEqual(afterUpload.getTime());
  });
});