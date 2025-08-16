import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { videosTable } from '../db/schema';
import { getVideo } from '../handlers/get_video';

describe('getVideo', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should retrieve a video by ID for authorized user', async () => {
    // Create a test video
    const testVideo = await db.insert(videosTable)
      .values({
        filename: 'test_video.mp4',
        original_filename: 'my_test_video.mp4',
        file_path: '/videos/test_video.mp4',
        file_size: 2048000,
        duration: '150.75', // Store as string in DB
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const createdVideo = testVideo[0];

    // Retrieve the video
    const result = await getVideo(createdVideo.id, 'user123');

    // Verify the result
    expect(result).not.toBeNull();
    expect(result!.id).toEqual(createdVideo.id);
    expect(result!.filename).toEqual('test_video.mp4');
    expect(result!.original_filename).toEqual('my_test_video.mp4');
    expect(result!.file_path).toEqual('/videos/test_video.mp4');
    expect(result!.file_size).toEqual(2048000);
    expect(result!.duration).toEqual(150.75); // Should be converted to number
    expect(typeof result!.duration).toEqual('number');
    expect(result!.mime_type).toEqual('video/mp4');
    expect(result!.user_id).toEqual('user123');
    expect(result!.uploaded_at).toBeInstanceOf(Date);
  });

  it('should return null when video does not exist', async () => {
    const result = await getVideo(999, 'user123');

    expect(result).toBeNull();
  });

  it('should return null when user does not own the video', async () => {
    // Create a video for user1
    const testVideo = await db.insert(videosTable)
      .values({
        filename: 'user1_video.mp4',
        original_filename: 'user1_original.mp4',
        file_path: '/videos/user1_video.mp4',
        file_size: 1024000,
        duration: '120.5',
        mime_type: 'video/mp4',
        user_id: 'user1'
      })
      .returning()
      .execute();

    const createdVideo = testVideo[0];

    // Try to retrieve as user2
    const result = await getVideo(createdVideo.id, 'user2');

    expect(result).toBeNull();
  });

  it('should handle different video file types', async () => {
    // Create videos with different MIME types
    const mp4Video = await db.insert(videosTable)
      .values({
        filename: 'video.mp4',
        original_filename: 'video.mp4',
        file_path: '/videos/video.mp4',
        file_size: 1000000,
        duration: '60.0',
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const aviVideo = await db.insert(videosTable)
      .values({
        filename: 'video.avi',
        original_filename: 'video.avi',
        file_path: '/videos/video.avi',
        file_size: 2000000,
        duration: '90.25',
        mime_type: 'video/x-msvideo',
        user_id: 'user123'
      })
      .returning()
      .execute();

    // Retrieve both videos
    const mp4Result = await getVideo(mp4Video[0].id, 'user123');
    const aviResult = await getVideo(aviVideo[0].id, 'user123');

    // Verify both videos are retrieved correctly
    expect(mp4Result).not.toBeNull();
    expect(mp4Result!.mime_type).toEqual('video/mp4');
    expect(mp4Result!.duration).toEqual(60.0);

    expect(aviResult).not.toBeNull();
    expect(aviResult!.mime_type).toEqual('video/x-msvideo');
    expect(aviResult!.duration).toEqual(90.25);
  });

  it('should handle videos with large file sizes', async () => {
    // Create a video with a large file size (within integer range)
    const largeVideo = await db.insert(videosTable)
      .values({
        filename: 'large_video.mp4',
        original_filename: 'large_original.mp4',
        file_path: '/videos/large_video.mp4',
        file_size: 2000000000, // ~2GB in bytes (within integer range)
        duration: '7200.12', // 2 hours with 2 decimal places
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const result = await getVideo(largeVideo[0].id, 'user123');

    expect(result).not.toBeNull();
    expect(result!.file_size).toEqual(2000000000);
    expect(result!.duration).toEqual(7200.12);
    expect(typeof result!.duration).toEqual('number');
  });

  it('should handle videos with decimal durations correctly', async () => {
    // Create videos with various duration formats (respecting numeric(10,2) precision)
    const preciseVideo = await db.insert(videosTable)
      .values({
        filename: 'precise_video.mp4',
        original_filename: 'precise.mp4',
        file_path: '/videos/precise_video.mp4',
        file_size: 1024000,
        duration: '123.45', // Duration with 2 decimal places (matching schema precision)
        mime_type: 'video/mp4',
        user_id: 'user123'
      })
      .returning()
      .execute();

    const result = await getVideo(preciseVideo[0].id, 'user123');

    expect(result).not.toBeNull();
    expect(result!.duration).toEqual(123.45);
    expect(typeof result!.duration).toEqual('number');
  });
});