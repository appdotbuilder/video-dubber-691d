import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Search, 
  Download, 
  Play, 
  User, 
  Clock, 
  Globe, 
  Copy, 
  Check,
  Volume2
} from 'lucide-react';
import type { TranscriptWithSpeakers } from '../../../server/src/schema';

interface TranscriptViewerProps {
  transcript: TranscriptWithSpeakers;
  isLoading: boolean;
  originalLanguage: string | null;
  targetLanguage: string;
}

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

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 100);
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(2, '0')}`;
}

function getConfidenceColor(score: number): string {
  if (score >= 0.9) return 'text-green-600';
  if (score >= 0.7) return 'text-yellow-600';
  return 'text-red-600';
}

export function TranscriptViewer({ transcript, isLoading, originalLanguage, targetLanguage }: TranscriptViewerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedSegment, setCopiedSegment] = useState<number | null>(null);
  const [selectedView, setSelectedView] = useState<'original' | 'translated' | 'both'>('both');

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className="flex items-start gap-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const filteredSegments = transcript.segments.filter(segment => {
    if (!searchTerm) return true;
    const searchLower = searchTerm.toLowerCase();
    return (
      segment.original_text.toLowerCase().includes(searchLower) ||
      (segment.translated_text && segment.translated_text.toLowerCase().includes(searchLower))
    );
  });

  const getSpeakerInfo = (speakerId: number | null) => {
    if (!speakerId) return { label: 'Unknown Speaker', gender: 'unknown' };
    const speaker = transcript.speakers.find(s => s.id === speakerId);
    return speaker ? {
      label: speaker.speaker_name || speaker.speaker_label,
      gender: speaker.gender
    } : { label: 'Unknown Speaker', gender: 'unknown' };
  };

  const getSpeakerColor = (gender: string) => {
    switch (gender) {
      case 'male': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'female': return 'bg-pink-100 text-pink-800 border-pink-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const copyToClipboard = async (text: string, segmentId: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSegment(segmentId);
      setTimeout(() => setCopiedSegment(null), 2000);
    } catch (error) {
      console.error('Failed to copy text:', error);
    }
  };

  const exportTranscript = () => {
    const content = filteredSegments.map(segment => {
      const speaker = getSpeakerInfo(segment.speaker_id);
      const timestamp = `[${formatTime(segment.start_time)} - ${formatTime(segment.end_time)}]`;
      
      let text = `${timestamp} ${speaker.label}:\n`;
      if (selectedView === 'original' || selectedView === 'both') {
        text += `${originalLanguage ? languageNames[originalLanguage] || originalLanguage.toUpperCase() : 'Original'}: ${segment.original_text}\n`;
      }
      if ((selectedView === 'translated' || selectedView === 'both') && segment.translated_text) {
        text += `${languageNames[targetLanguage] || targetLanguage.toUpperCase()}: ${segment.translated_text}\n`;
      }
      return text;
    }).join('\n');

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcript_${selectedView}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between">
        <div className="flex-1 max-w-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search transcript..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        
        <div className="flex gap-2">
          <Tabs value={selectedView} onValueChange={(value) => setSelectedView(value as any)} className="flex-shrink-0">
            <TabsList>
              <TabsTrigger value="original" className="text-xs">Original</TabsTrigger>
              <TabsTrigger value="translated" className="text-xs">Translated</TabsTrigger>
              <TabsTrigger value="both" className="text-xs">Both</TabsTrigger>
            </TabsList>
          </Tabs>
          
          <Button onClick={exportTranscript} size="sm" variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
        </div>
      </div>

      {/* Transcript Segments */}
      <div className="space-y-3">
        {filteredSegments.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <Search className="h-8 w-8 text-gray-400 mx-auto mb-2" />
              <p className="text-gray-500">No segments match your search</p>
            </CardContent>
          </Card>
        ) : (
          filteredSegments.map((segment, index) => {
            const speaker = getSpeakerInfo(segment.speaker_id);
            return (
              <Card key={segment.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    {/* Speaker Avatar */}
                    <div className="flex-shrink-0">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${getSpeakerColor(speaker.gender)}`}>
                        <User className="h-4 w-4" />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* Header */}
                      <div className="flex items-center gap-2 mb-2 flex-wrap">
                        <Badge variant="outline" className={getSpeakerColor(speaker.gender)}>
                          {speaker.label}
                        </Badge>
                        <div className="flex items-center gap-1 text-xs text-gray-500">
                          <Clock className="h-3 w-3" />
                          {formatTime(segment.start_time)} - {formatTime(segment.end_time)}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-gray-500">
                          <Volume2 className="h-3 w-3" />
                          <span className={getConfidenceColor(segment.confidence_score)}>
                            {Math.round(segment.confidence_score * 100)}%
                          </span>
                        </div>
                      </div>

                      {/* Content */}
                      <div className="space-y-3">
                        {(selectedView === 'original' || selectedView === 'both') && (
                          <div className="group">
                            <div className="flex items-center gap-2 mb-1">
                              <Globe className="h-3 w-3 text-gray-400" />
                              <span className="text-xs font-medium text-gray-600">
                                {originalLanguage ? 
                                  languageNames[originalLanguage] || originalLanguage.toUpperCase() : 
                                  'Original'
                                }
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="opacity-0 group-hover:opacity-100 h-6 w-6 p-0 ml-auto"
                                onClick={() => copyToClipboard(segment.original_text, segment.id)}
                              >
                                {copiedSegment === segment.id ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </Button>
                            </div>
                            <p className="text-gray-900 leading-relaxed">{segment.original_text}</p>
                          </div>
                        )}

                        {(selectedView === 'translated' || selectedView === 'both') && segment.translated_text && (
                          <div className="group">
                            <div className="flex items-center gap-2 mb-1">
                              <Globe className="h-3 w-3 text-blue-500" />
                              <span className="text-xs font-medium text-blue-600">
                                {languageNames[targetLanguage] || targetLanguage.toUpperCase()}
                              </span>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="opacity-0 group-hover:opacity-100 h-6 w-6 p-0 ml-auto"
                                onClick={() => copyToClipboard(segment.translated_text!, segment.id + 1000)}
                              >
                                {copiedSegment === segment.id + 1000 ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </Button>
                            </div>
                            <p className="text-blue-900 leading-relaxed font-medium bg-blue-50 p-3 rounded">
                              {segment.translated_text}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Play Button */}
                    <Button size="sm" variant="ghost" className="flex-shrink-0">
                      <Play className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Summary */}
      <Card className="bg-gray-50">
        <CardContent className="p-4">
          <div className="flex justify-between text-sm text-gray-600">
            <span>Showing {filteredSegments.length} of {transcript.segments.length} segments</span>
            <span>Total duration: {formatTime(transcript.segments[transcript.segments.length - 1]?.end_time || 0)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}