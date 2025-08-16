import { db } from '../db';
import { videosTable, translationJobsTable } from '../db/schema';
import { type Video } from '../schema';
import { eq, and } from 'drizzle-orm';

/**
 * Deletes a video and all associated translation jobs, speakers, and transcripts.
 * This handler performs a cascading delete operation with proper authorization.
 */
export async function deleteVideo(videoId: number, userId: string): Promise<Video | null> {
  try {
    // First, find the video and verify ownership
    const videos = await db.select()
      .from(videosTable)
      .where(and(
        eq(videosTable.id, videoId),
        eq(videosTable.user_id, userId)
      ))
      .execute();

    if (videos.length === 0) {
      return null; // Video not found or user doesn't own it
    }

    const video = videos[0];

    // Get all associated translation jobs to clean up audio files
    const translationJobs = await db.select()
      .from(translationJobsTable)
      .where(eq(translationJobsTable.video_id, videoId))
      .execute();

    // TODO: In a real implementation, you would delete physical files here:
    // - Delete the video file at video.file_path
    // - Delete any translated audio files from translation jobs
    // - Cancel any running background processing jobs
    // Example:
    // await deleteFileFromStorage(video.file_path);
    // for (const job of translationJobs) {
    //   if (job.translated_audio_path) {
    //     await deleteFileFromStorage(job.translated_audio_path);
    //   }
    //   await cancelProcessingJob(job.id);
    // }

    // Delete the video record (cascading delete will handle related records)
    await db.delete(videosTable)
      .where(eq(videosTable.id, videoId))
      .execute();

    // Return the deleted video with numeric conversions
    return {
      ...video,
      duration: parseFloat(video.duration)
    };
  } catch (error) {
    console.error('Video deletion failed:', error);
    throw error;
  }
}