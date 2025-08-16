import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { trpc } from '@/utils/trpc';
import { Upload, FileVideo, Languages, Loader2 } from 'lucide-react';
import type { CreateTranslationJobInput } from '../../../server/src/schema';

interface VideoUploadProps {
  userId: string;
  onUploadSuccess?: (jobId: number) => void;
}

const supportedLanguages = [
  { code: 'en', name: '🇺🇸 English' },
  { code: 'es', name: '🇪🇸 Spanish' },
  { code: 'fr', name: '🇫🇷 French' },
  { code: 'de', name: '🇩🇪 German' },
  { code: 'it', name: '🇮🇹 Italian' },
  { code: 'pt', name: '🇵🇹 Portuguese' },
  { code: 'ru', name: '🇷🇺 Russian' },
  { code: 'ja', name: '🇯🇵 Japanese' },
  { code: 'ko', name: '🇰🇷 Korean' },
  { code: 'zh', name: '🇨🇳 Chinese' },
  { code: 'ar', name: '🇸🇦 Arabic' },
  { code: 'hi', name: '🇮🇳 Hindi' },
  { code: 'nl', name: '🇳🇱 Dutch' },
  { code: 'sv', name: '🇸🇪 Swedish' },
  { code: 'da', name: '🇩🇰 Danish' },
  { code: 'no', name: '🇳🇴 Norwegian' },
  { code: 'fi', name: '🇫🇮 Finnish' },
];

export function VideoUpload({ userId, onUploadSuccess }: VideoUploadProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetLanguage, setTargetLanguage] = useState<string>('');
  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setSelectedFile(null);
    setTargetLanguage('');
    setUploadProgress(0);
    setError(null);
    setSuccess(null);
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('video/')) {
        setError('Please select a video file');
        return;
      }
      
      // Validate file size (100MB limit for demo)
      const maxSize = 100 * 1024 * 1024; // 100MB
      if (file.size > maxSize) {
        setError('File size must be less than 100MB');
        return;
      }

      setSelectedFile(file);
      setError(null);
    }
  }, []);

  const simulateUploadProgress = useCallback(() => {
    setUploadProgress(0);
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if (prev >= 90) {
          clearInterval(interval);
          return 90; // Stop at 90%, complete when API call finishes
        }
        return prev + Math.random() * 10;
      });
    }, 200);
    return interval;
  }, []);

  const handleUpload = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !targetLanguage) {
      setError('Please select a video file and target language');
      return;
    }

    setIsUploading(true);
    setError(null);
    setSuccess(null);

    const progressInterval = simulateUploadProgress();

    try {
      // Step 1: Upload video (simulated - in real app would upload to storage)
      const uploadInput = {
        filename: `video_${Date.now()}.${selectedFile.name.split('.').pop()}`,
        original_filename: selectedFile.name,
        file_path: `/videos/video_${Date.now()}.${selectedFile.name.split('.').pop()}`,
        file_size: selectedFile.size,
        duration: 120.5, // In real app, would extract from video metadata
        mime_type: selectedFile.type,
        user_id: userId
      };

      const video = await trpc.uploadVideo.mutate(uploadInput);
      clearInterval(progressInterval);
      setUploadProgress(100);

      // Step 2: Create translation job
      setIsProcessing(true);
      const jobInput: CreateTranslationJobInput = {
        video_id: video.id,
        target_language: targetLanguage as any,
        user_id: userId
      };

      const job = await trpc.createTranslationJob.mutate(jobInput);

      // Step 3: Start processing pipeline
      await trpc.processTranslationPipeline.mutate({ jobId: job.id });

      setSuccess(`🎉 Video uploaded successfully! Translation job #${job.id} has been started.`);
      
      // Call success callback after a short delay to show success message
      setTimeout(() => {
        onUploadSuccess?.(job.id);
        resetForm();
      }, 2000);

    } catch (error) {
      console.error('Upload failed:', error);
      setError(error instanceof Error ? error.message : 'Upload failed. Please try again.');
      clearInterval(progressInterval);
      setUploadProgress(0);
    } finally {
      setIsUploading(false);
      setIsProcessing(false);
    }
  }, [selectedFile, targetLanguage, userId, simulateUploadProgress, onUploadSuccess, resetForm]);

  return (
    <div className="space-y-6">
      {error && (
        <Alert className="border-red-200 bg-red-50">
          <AlertDescription className="text-red-800">{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert className="border-green-200 bg-green-50">
          <AlertDescription className="text-green-800">{success}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleUpload} className="space-y-6">
        {/* File Upload */}
        <div className="space-y-3">
          <Label htmlFor="video-file" className="text-sm font-medium">
            Select Video File
          </Label>
          <div className="relative">
            <Input
              id="video-file"
              type="file"
              accept="video/*"
              onChange={handleFileSelect}
              disabled={isUploading || isProcessing}
              className="file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>
          
          {selectedFile && (
            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="p-3">
                <div className="flex items-center gap-3">
                  <FileVideo className="h-5 w-5 text-blue-600" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-blue-900 truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-blue-700">
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • {selectedFile.type}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Target Language Selection */}
        <div className="space-y-3">
          <Label htmlFor="target-language" className="text-sm font-medium">
            Target Language for Translation
          </Label>
          <Select value={targetLanguage} onValueChange={setTargetLanguage}>
            <SelectTrigger id="target-language" disabled={isUploading || isProcessing}>
              <SelectValue placeholder="Select target language..." />
            </SelectTrigger>
            <SelectContent>
              {supportedLanguages.map((lang) => (
                <SelectItem key={lang.code} value={lang.code}>
                  {lang.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Upload Progress */}
        {(isUploading || isProcessing) && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span className="text-sm font-medium">
                {isUploading ? 'Uploading video...' : 'Starting translation pipeline...'}
              </span>
            </div>
            {isUploading && (
              <Progress value={uploadProgress} className="h-2" />
            )}
          </div>
        )}

        {/* Upload Button */}
        <Button 
          type="submit" 
          disabled={!selectedFile || !targetLanguage || isUploading || isProcessing}
          className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
          size="lg"
        >
          {isUploading || isProcessing ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {isUploading ? 'Uploading...' : 'Processing...'}
            </>
          ) : (
            <>
              <Upload className="mr-2 h-4 w-4" />
              Upload & Start Translation
            </>
          )}
        </Button>
      </form>

      {/* Processing Info */}
      <Card className="bg-gray-50 border-gray-200">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Languages className="h-5 w-5 text-gray-600 mt-0.5" />
            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-1">
                🚀 What happens next?
              </h4>
              <ul className="text-xs text-gray-600 space-y-1">
                <li>• <strong>Language Detection:</strong> AI identifies the original language</li>
                <li>• <strong>Transcription:</strong> Audio is converted to text with speaker identification</li>
                <li>• <strong>Translation:</strong> Text is translated to your target language</li>
                <li>• <strong>Dubbing:</strong> New audio track is generated in target language</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}