import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { User, Clock, Mic, Volume2 } from 'lucide-react';
import type { Speaker } from '../../../server/src/schema';

interface SpeakersListProps {
  speakers: Speaker[];
  isLoading: boolean;
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function getSpeakerIcon(gender: string) {
  switch (gender) {
    case 'male': return '👨';
    case 'female': return '👩';
    default: return '👤';
  }
}

function getSpeakerColor(gender: string) {
  switch (gender) {
    case 'male': return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'female': return 'bg-pink-100 text-pink-800 border-pink-200';
    default: return 'bg-gray-100 text-gray-800 border-gray-200';
  }
}

export function SpeakersList({ speakers, isLoading }: SpeakersListProps) {
  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-2 w-full" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (speakers.length === 0) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <Mic className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-600 mb-2">No Speakers Identified</h3>
          <p className="text-gray-500">Speaker identification data is not available for this transcript</p>
        </CardContent>
      </Card>
    );
  }

  // Calculate total speaking time for percentage calculation
  const totalSpeakingTime = speakers.reduce((sum, speaker) => sum + speaker.total_speaking_time, 0);

  // Sort speakers by speaking time (descending)
  const sortedSpeakers = [...speakers].sort((a, b) => b.total_speaking_time - a.total_speaking_time);

  return (
    <div className="space-y-4">
      {/* Summary Card */}
      <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Mic className="h-5 w-5 text-blue-600" />
            Speaker Analysis
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">{speakers.length}</div>
              <div className="text-sm text-gray-600">Total Speakers</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">
                {speakers.filter(s => s.gender === 'male').length}
              </div>
              <div className="text-sm text-gray-600">Male Voices</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-pink-600">
                {speakers.filter(s => s.gender === 'female').length}
              </div>
              <div className="text-sm text-gray-600">Female Voices</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">
                {formatTime(totalSpeakingTime)}
              </div>
              <div className="text-sm text-gray-600">Total Speech</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Individual Speakers */}
      <div className="space-y-4">
        {sortedSpeakers.map((speaker, index) => {
          const speakingPercentage = totalSpeakingTime > 0 
            ? (speaker.total_speaking_time / totalSpeakingTime) * 100 
            : 0;
          
          return (
            <Card key={speaker.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-start gap-4">
                  {/* Speaker Avatar */}
                  <div className="flex-shrink-0">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg ${getSpeakerColor(speaker.gender)}`}>
                      {getSpeakerIcon(speaker.gender)}
                    </div>
                  </div>

                  {/* Speaker Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-3">
                      <h3 className="text-lg font-semibold text-gray-900">
                        {speaker.speaker_name || speaker.speaker_label}
                      </h3>
                      <Badge variant="outline" className={getSpeakerColor(speaker.gender)}>
                        {speaker.gender === 'male' ? '♂️ Male' : 
                         speaker.gender === 'female' ? '♀️ Female' : '❓ Unknown'}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        Rank #{index + 1}
                      </Badge>
                    </div>

                    {/* Speaking Time Stats */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-gray-500" />
                          <span className="font-medium">Speaking Time:</span>
                          <span>{formatTime(speaker.total_speaking_time)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Volume2 className="h-4 w-4 text-gray-500" />
                          <span className="font-medium">{speakingPercentage.toFixed(1)}%</span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1">
                        <Progress 
                          value={speakingPercentage} 
                          className="h-2"
                        />
                        <div className="text-xs text-gray-500">
                          Contribution to total conversation
                        </div>
                      </div>
                    </div>

                    {/* Additional Info */}
                    <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center gap-4 text-sm text-gray-600">
                        <div>
                          <span className="font-medium">Speaker ID:</span> {speaker.speaker_label}
                        </div>
                        <div>
                          <span className="font-medium">Detected:</span> {speaker.created_at.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Distribution Chart (Visual representation) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Speaking Time Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {sortedSpeakers.map((speaker) => {
              const percentage = totalSpeakingTime > 0 
                ? (speaker.total_speaking_time / totalSpeakingTime) * 100 
                : 0;
              
              return (
                <div key={speaker.id} className="flex items-center gap-3">
                  <div className="w-20 text-sm font-medium truncate">
                    {speaker.speaker_name || speaker.speaker_label}
                  </div>
                  <div className="flex-1">
                    <Progress value={percentage} className="h-3" />
                  </div>
                  <div className="w-12 text-sm text-gray-600">
                    {percentage.toFixed(1)}%
                  </div>
                  <div className="w-16 text-sm text-gray-600">
                    {formatTime(speaker.total_speaking_time)}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}