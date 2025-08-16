import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { VideoUpload } from '@/components/VideoUpload';
import { TranslationJobsList } from '@/components/TranslationJobsList';
import { TranslationJobDetails } from '@/components/TranslationJobDetails';
import { trpc } from '@/utils/trpc';
import { Upload, FileVideo, Languages, History } from 'lucide-react';
import type { TranslationJobWithDetails } from '../../server/src/schema';

function App() {
  const [userId] = useState('demo-user-123'); // In a real app, this would come from auth
  const [jobs, setJobs] = useState<TranslationJobWithDetails[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [isLoadingJobs, setIsLoadingJobs] = useState(false);
  const [activeTab, setActiveTab] = useState('upload');

  const loadJobs = useCallback(async () => {
    setIsLoadingJobs(true);
    try {
      const result = await trpc.getUserTranslationJobs.query({
        user_id: userId,
        limit: 50
      });
      setJobs(result);
    } catch (error) {
      console.error('Failed to load translation jobs:', error);
    } finally {
      setIsLoadingJobs(false);
    }
  }, [userId]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleUploadSuccess = (jobId: number) => {
    loadJobs(); // Refresh the jobs list
    setSelectedJobId(jobId);
    setActiveTab('jobs'); // Switch to jobs tab
  };

  const handleJobSelect = (jobId: number) => {
    setSelectedJobId(jobId);
    setActiveTab('details');
  };

  const handleBackToJobs = () => {
    setSelectedJobId(null);
    setActiveTab('jobs');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="p-3 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full">
              <Languages className="h-8 w-8 text-white" />
            </div>
            <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              🎬 Video Translator
            </h1>
          </div>
          <p className="text-gray-600 text-lg max-w-2xl mx-auto">
            Upload your videos and get automatic language detection, translation, and dubbing with speaker identification
          </p>
        </div>

        {/* Main Content */}
        <div className="max-w-6xl mx-auto">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-3 mb-8 bg-white/80 backdrop-blur-sm">
              <TabsTrigger value="upload" className="flex items-center gap-2">
                <Upload className="h-4 w-4" />
                Upload Video
              </TabsTrigger>
              <TabsTrigger value="jobs" className="flex items-center gap-2">
                <History className="h-4 w-4" />
                Translation Jobs ({jobs.length})
              </TabsTrigger>
              <TabsTrigger value="details" className="flex items-center gap-2" disabled={!selectedJobId}>
                <FileVideo className="h-4 w-4" />
                Job Details
              </TabsTrigger>
            </TabsList>

            {/* Upload Tab */}
            <TabsContent value="upload" className="space-y-6">
              <Card className="bg-white/80 backdrop-blur-sm border-0 shadow-xl">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl">
                    <Upload className="h-5 w-5 text-blue-600" />
                    Upload & Translate Video
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <VideoUpload 
                    userId={userId} 
                    onUploadSuccess={handleUploadSuccess}
                  />
                </CardContent>
              </Card>

              {/* Feature Overview */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
                <Card className="bg-white/60 backdrop-blur-sm border-0 shadow-lg">
                  <CardContent className="p-6 text-center">
                    <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      🎯
                    </div>
                    <h3 className="font-semibold mb-2">Automatic Detection</h3>
                    <p className="text-sm text-gray-600">AI-powered language detection and speaker identification</p>
                  </CardContent>
                </Card>
                <Card className="bg-white/60 backdrop-blur-sm border-0 shadow-lg">
                  <CardContent className="p-6 text-center">
                    <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      🌍
                    </div>
                    <h3 className="font-semibold mb-2">Multi-Language</h3>
                    <p className="text-sm text-gray-600">Support for 17+ languages with high-quality translation</p>
                  </CardContent>
                </Card>
                <Card className="bg-white/60 backdrop-blur-sm border-0 shadow-lg">
                  <CardContent className="p-6 text-center">
                    <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      🎵
                    </div>
                    <h3 className="font-semibold mb-2">Voice Dubbing</h3>
                    <p className="text-sm text-gray-600">Generate natural-sounding dubbed audio in target language</p>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* Jobs Tab */}
            <TabsContent value="jobs" className="space-y-6">
              <Card className="bg-white/80 backdrop-blur-sm border-0 shadow-xl">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-xl">
                    <History className="h-5 w-5 text-blue-600" />
                    Your Translation Jobs
                  </CardTitle>
                  <Button 
                    onClick={loadJobs}
                    disabled={isLoadingJobs}
                    variant="outline"
                    size="sm"
                  >
                    {isLoadingJobs ? 'Refreshing...' : 'Refresh'}
                  </Button>
                </CardHeader>
                <CardContent>
                  <TranslationJobsList
                    jobs={jobs}
                    isLoading={isLoadingJobs}
                    onJobSelect={handleJobSelect}
                    onRefresh={loadJobs}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            {/* Job Details Tab */}
            <TabsContent value="details" className="space-y-6">
              {selectedJobId ? (
                <TranslationJobDetails
                  jobId={selectedJobId}
                  userId={userId}
                  onBack={handleBackToJobs}
                />
              ) : (
                <Card className="bg-white/80 backdrop-blur-sm border-0 shadow-xl">
                  <CardContent className="p-12 text-center">
                    <FileVideo className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-600 mb-2">No Job Selected</h3>
                    <p className="text-gray-500">Select a translation job to view its details</p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

export default App;