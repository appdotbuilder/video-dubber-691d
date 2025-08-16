import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { TranscriptViewer } from '@/components/TranscriptViewer';
import { SpeakersList } from '@/components/SpeakersList';
import { trpc } from '@/utils/trpc';
import { 
  ArrowLeft, 
  Download, 
  FileVideo, 
  Clock, 
  Globe, 
  Users, 
  MessageSquare,
  Calendar,
  Loader2,
  CheckCircle,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import type { TranslationJobWithDetails, TranscriptWithSpeakers } from '../../../server/src/schema';

interface TranslationJobDetailsProps {
  jobId: number;
  userId: string;
  onBack: () => void;
}

const statusConfig = {
  pending: { 
    icon: Clock, 
    label: 'Pending', 
    color: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    description: 'Waiting to start processing'
  },
  processing: { 
    icon: Loader2, 
    label: 'Processing', 
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    description: 'Processing video file'
  },
  language_detection: { 
    icon: Globe, 
    label: 'Language Detection', 
    color: 'bg-purple-100 text-purple-800 border-purple-200',
    description: 'Detecting original language'
  },
  transcribing: { 
    icon: MessageSquare, 
    label: 'Transcribing', 
    color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    description: 'Converting speech to text'
  },
  translating: { 
    icon: Globe, 
    label: 'Translating', 
    color: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    description: 'Translating to target language'
  },
  dubbing: { 
    icon: FileVideo, 
    label: 'Dubbing', 
    color: 'bg-green-100 text-green-800 border-green-200',
    description: 'Generating dubbed audio'
  },
  completed: { 
    icon: CheckCircle, 
    label: 'Completed', 
    color: 'bg-green-100 text-green-800 border-green-200',
    description: 'Translation completed successfully'
  },
  failed: { 
    icon: AlertCircle, 
    label: 'Failed', 
    color: 'bg-red-100 text-red-800 border-red-200',
    description: 'Processing failed'
  }
};

const languageNames: Record<string, string> = {
  'en': '🇺🇸 English',
  'es': '🇪🇸 Spanish', 
  'fr': '🇫🇷 French',
  'de': '🇩🇪 German',
  'it': '🇮🇹 Italian',
  'pt': '🇵🇹 Portuguese',
  'ru': '🇷🇺 Russian',
  'ja': '🇯🇵 Japanese',
  'ko': '🇰🇷 Korean',
  'zh': '🇨🇳 Chinese',
  'ar': '🇸🇦 Arabic',
  'hi': '🇮🇳 Hindi',
  'nl': '🇳🇱 Dutch',
  'sv': '🇸🇪 Swedish',
  'da': '🇩🇰 Danish',
  'no': '🇳🇴 Norwegian',
  'fi': '🇫🇮 Finnish'
};

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

export function TranslationJobDetails({ jobId, userId, onBack }: TranslationJobDetailsProps) {
  const [jobDetails, setJobDetails] = useState<TranslationJobWithDetails | null>(null);
  const [transcript, setTranscript] = useState<TranscriptWithSpeakers | null>(null);
  const [isLoadingJob, setIsLoadingJob] = useState(false);
  const [isLoadingTranscript, setIsLoadingTranscript] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJobDetails = useCallback(async () => {
    setIsLoadingJob(true);
    setError(null);
    try {
      const result = await trpc.getTranslationJob.query({ 
        job_id: jobId, 
        user_id: userId 
      });
      if (result) {
        setJobDetails(result);
      } else {
        setError('Translation job not found or you do not have permission to view it');
      }
    } catch (error) {
      console.error('Failed to load job details:', error);
      setError('Failed to load job details. Please try again.');
    } finally {
      setIsLoadingJob(false);
    }
  }, [jobId, userId]);

  const loadTranscript = useCallback(async () => {
    setIsLoadingTranscript(true);
    try {
      const result = await trpc.getTranscript.query({ 
        job_id: jobId, 
        user_id: userId 
      });
      setTranscript(result);
    } catch (error) {
      console.error('Failed to load transcript:', error);
      // Don't show error for transcript if job isn't completed yet
      if (jobDetails?.job.status === 'completed') {
        setError('Failed to load transcript');
      }
    } finally {
      setIsLoadingTranscript(false);
    }
  }, [jobId, userId, jobDetails?.job.status]);

  useEffect(() => {
    loadJobDetails();
  }, [loadJobDetails]);

  useEffect(() => {
    if (jobDetails?.job.status === 'completed') {
      loadTranscript();
    }
  }, [loadTranscript, jobDetails?.job.status]);

  // Auto-refresh for in-progress jobs
  useEffect(() => {
    if (jobDetails && !['completed', 'failed'].includes(jobDetails.job.status)) {
      const interval = setInterval(loadJobDetails, 5000); // Refresh every 5 seconds
      return () => clearInterval(interval);
    }
  }, [jobDetails, loadJobDetails]);

  if (isLoadingJob) {
    return (
      <Card className="bg-white/80 backdrop-blur-sm border-0 shadow-xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <Skeleton className="h-6 w-48" />
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (error || !jobDetails) {
    return (
      <Card className="bg-white/80 backdrop-blur-sm border-0 shadow-xl">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <CardTitle>Translation Job Details</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <Alert className="border-red-200 bg-red-50">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
          <div className="mt-4">
            <Button onClick={loadJobDetails} variant="outline">
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const { job, video, speakers_count, segments_count } = jobDetails;
  const statusInfo = statusConfig[job.status];
  const StatusIcon = statusInfo.icon;
  const isProcessing = ['processing', 'language_detection', 'transcribing', 'translating', 'dubbing'].includes(job.status);
  const isCompleted = job.status === 'completed';

  return (
    <Card className="bg-white/80 backdrop-blur-sm border-0 shadow-xl">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <CardTitle className="text-xl">{video.original_filename}</CardTitle>
              <p className="text-sm text-gray-500 mt-1">Translation Job #{job.id}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {isCompleted && job.translated_audio_path && (
              <Button size="sm" variant="outline">
                <Download className="h-4 w-4 mr-2" />
                Download Audio
              </Button>
            )}
            <Badge className={statusInfo.color}>
              <StatusIcon className={`h-3 w-3 mr-1 ${isProcessing ? 'animate-spin' : ''}`} />
              {statusInfo.label}
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Job Status and Progress */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <FileVideo className="h-5 w-5 mx-auto text-gray-600 mb-1" />
              <div className="text-sm font-medium">{formatFileSize(video.file_size)}</div>
              <div className="text-xs text-gray-500">File Size</div>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <Clock className="h-5 w-5 mx-auto text-gray-600 mb-1" />
              <div className="text-sm font-medium">{formatDuration(video.duration)}</div>
              <div className="text-xs text-gray-500">Duration</div>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <Users className="h-5 w-5 mx-auto text-gray-600 mb-1" />
              <div className="text-sm font-medium">{speakers_count}</div>
              <div className="text-xs text-gray-500">Speakers</div>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <MessageSquare className="h-5 w-5 mx-auto text-gray-600 mb-1" />
              <div className="text-sm font-medium">{segments_count}</div>
              <div className="text-xs text-gray-500">Segments</div>
            </div>
          </div>

          {/* Language Info */}
          <div className="flex items-center justify-center gap-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg">
            <div className="text-center">
              <div className="font-medium text-gray-900 mb-1">Original Language</div>
              <div className="text-sm text-gray-600">
                {job.original_language ? 
                  languageNames[job.original_language] || job.original_language.toUpperCase() : 
                  '🔍 Detecting...'
                }
              </div>
            </div>
            <div className="text-2xl text-blue-600">→</div>
            <div className="text-center">
              <div className="font-medium text-gray-900 mb-1">Target Language</div>
              <div className="text-sm text-gray-600">
                {languageNames[job.target_language] || job.target_language.toUpperCase()}
              </div>
            </div>
          </div>

          {/* Progress */}
          {!isCompleted && job.status !== 'failed' && (
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-700">{statusInfo.description}</span>
                <span className="text-sm text-gray-500">{job.progress_percentage}%</span>
              </div>
              <Progress value={job.progress_percentage} className="h-3" />
            </div>
          )}

          {/* Error Message */}
          {job.status === 'failed' && job.error_message && (
            <Alert className="border-red-200 bg-red-50">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-red-800">
                <strong>Error:</strong> {job.error_message}
              </AlertDescription>
            </Alert>
          )}

          {/* Timeline */}
          <div className="flex items-center gap-4 text-sm text-gray-600">
            <div className="flex items-center gap-1">
              <Calendar className="h-4 w-4" />
              Created: {job.created_at.toLocaleString()}
            </div>
            {job.completed_at && (
              <div className="flex items-center gap-1">
                <CheckCircle className="h-4 w-4 text-green-600" />
                Completed: {job.completed_at.toLocaleString()}
              </div>
            )}
          </div>
        </div>

        <Separator />

        {/* Content Tabs */}
        {isCompleted && transcript ? (
          <Tabs defaultValue="transcript" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="transcript" className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                Transcript ({transcript.segments.length})
              </TabsTrigger>
              <TabsTrigger value="speakers" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Speakers ({transcript.speakers.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="transcript" className="mt-6">
              <TranscriptViewer
                transcript={transcript}
                isLoading={isLoadingTranscript}
                originalLanguage={job.original_language}
                targetLanguage={job.target_language}
              />
            </TabsContent>

            <TabsContent value="speakers" className="mt-6">
              <SpeakersList 
                speakers={transcript.speakers}
                isLoading={isLoadingTranscript}
              />
            </TabsContent>
          </Tabs>
        ) : isCompleted && isLoadingTranscript ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : isCompleted ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Transcript data is not available for this job. It may have been processed with an older version of the system.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="text-center py-12 text-gray-500">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
            <p>Transcript and speakers will be available once processing is complete</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}