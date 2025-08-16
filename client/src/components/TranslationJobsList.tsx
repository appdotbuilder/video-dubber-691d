import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Clock, 
  CheckCircle, 
  AlertCircle, 
  Loader2, 
  FileVideo, 
  Users, 
  MessageSquare,
  Calendar,
  Globe
} from 'lucide-react';
import type { TranslationJobWithDetails } from '../../../server/src/schema';

interface TranslationJobsListProps {
  jobs: TranslationJobWithDetails[];
  isLoading: boolean;
  onJobSelect: (jobId: number) => void;
  onRefresh: () => void;
}

const statusConfig = {
  pending: { 
    icon: Clock, 
    label: 'Pending', 
    color: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    description: 'Waiting to start'
  },
  processing: { 
    icon: Loader2, 
    label: 'Processing', 
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    description: 'Processing video'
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
    description: 'Translating content'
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
    description: 'Translation complete'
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

export function TranslationJobsList({ jobs, isLoading, onJobSelect, onRefresh }: TranslationJobsListProps) {
  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-6 w-20" />
              </div>
              <Skeleton className="h-4 w-full" />
              <div className="flex gap-4">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-16" />
              </div>
            </div>
          </Card>
        ))}
      </div>
    );
  }

  if (jobs.length === 0) {
    return (
      <div className="text-center py-12">
        <FileVideo className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <h3 className="text-lg font-medium text-gray-600 mb-2">No translation jobs yet</h3>
        <p className="text-gray-500 mb-4">Upload a video to get started with translation</p>
        <Button onClick={onRefresh} variant="outline">
          Refresh
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {jobs.map((jobDetails: TranslationJobWithDetails) => {
        const { job, video, speakers_count, segments_count } = jobDetails;
        const statusInfo = statusConfig[job.status];
        const StatusIcon = statusInfo.icon;
        const isProcessing = ['processing', 'language_detection', 'transcribing', 'translating', 'dubbing'].includes(job.status);

        return (
          <Card key={job.id} className="hover:shadow-lg transition-shadow cursor-pointer" onClick={() => onJobSelect(job.id)}>
            <CardContent className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div className="flex-1 min-w-0 mr-4">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="font-medium text-lg truncate">
                      {video.original_filename}
                    </h3>
                    <span className="text-sm text-gray-500">#{job.id}</span>
                  </div>
                  
                  <div className="flex items-center gap-4 text-sm text-gray-600 mb-3">
                    <div className="flex items-center gap-1">
                      <FileVideo className="h-4 w-4" />
                      {formatFileSize(video.file_size)}
                    </div>
                    <div className="flex items-center gap-1">
                      <Clock className="h-4 w-4" />
                      {formatDuration(video.duration)}
                    </div>
                    <div className="flex items-center gap-1">
                      <Calendar className="h-4 w-4" />
                      {job.created_at.toLocaleDateString()}
                    </div>
                  </div>

                  {/* Language Info */}
                  <div className="flex items-center gap-3 mb-3 text-sm">
                    {job.original_language ? (
                      <span className="text-gray-600">
                        From: {languageNames[job.original_language] || job.original_language.toUpperCase()}
                      </span>
                    ) : (
                      <span className="text-gray-400">Original: Detecting...</span>
                    )}
                    <span className="text-gray-400">→</span>
                    <span className="text-gray-600">
                      To: {languageNames[job.target_language] || job.target_language.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <Badge className={statusInfo.color}>
                    <StatusIcon className={`h-3 w-3 mr-1 ${isProcessing ? 'animate-spin' : ''}`} />
                    {statusInfo.label}
                  </Badge>
                  
                  {job.status === 'completed' && (
                    <div className="flex gap-3 text-xs text-gray-500">
                      <div className="flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {speakers_count} speakers
                      </div>
                      <div className="flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {segments_count} segments
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Progress Bar */}
              {job.status !== 'completed' && job.status !== 'failed' && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-gray-500">{statusInfo.description}</span>
                    <span className="text-xs text-gray-500">{job.progress_percentage}%</span>
                  </div>
                  <Progress value={job.progress_percentage} className="h-2" />
                </div>
              )}

              {/* Error Message */}
              {job.status === 'failed' && job.error_message && (
                <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-md">
                  <p className="text-sm text-red-800">{job.error_message}</p>
                </div>
              )}

              {/* Completion Info */}
              {job.status === 'completed' && job.completed_at && (
                <div className="mt-2 text-xs text-gray-500">
                  ✅ Completed on {job.completed_at.toLocaleString()}
                  {job.translated_audio_path && (
                    <span className="ml-2">• Dubbed audio available</span>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}