import { db } from '../db';
import { videosTable } from '../db/schema';
import { type Video } from '../schema';
import { eq, and } from 'drizzle-orm';

/**
 * Retrieves a video record by ID with user authorization.
 * This handler provides access to video metadata for authorized users.
 */
export const getVideo = async (videoId: number, userId: string): Promise<Video | null> => {
  try {
    // Query for video with user authorization check
    const results = await db.select()
      .from(videosTable)
      .where(
        and(
          eq(videosTable.id, videoId),
          eq(videosTable.user_id, userId)
        )
      )
      .execute();

    if (results.length === 0) {
      return null;
    }

    const video = results[0];
    
    // Convert numeric fields back to numbers
    return {
      ...video,
      duration: parseFloat(video.duration)
    };
  } catch (error) {
    console.error('Video retrieval failed:', error);
    throw error;
  }
};