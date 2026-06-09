import { useEffect } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { SettingsView } from "@/features/settings/components/settings-view";
import { loadJobs } from "@/features/transcription/actions";
import { JobDetailView } from "@/features/transcription/components/job-detail-view";
import { NewJobView } from "@/features/transcription/components/new-job-view";
import { SummariesView } from "@/features/transcription/components/summaries-view";
import { useTheme } from "@/hooks/use-theme";
import { loadPersistedSettings } from "@/lib/native-settings";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";

function App() {
  const { view, selectedJobId } = useAppStore();
  const initJobs = useJobsStore((s) => s.initJobs);
  const hydrate = useSettingsStore((s) => s.hydrate);
  useTheme();

  useEffect(() => {
    loadPersistedSettings().then(hydrate).catch(console.error);
  }, [hydrate]);

  useEffect(() => {
    loadJobs().then(initJobs).catch(console.error);
  }, [initJobs]);

  return (
    <div className="flex h-screen overflow-hidden bg-background text-foreground">
      <AppSidebar />
      <main className="flex-1 overflow-hidden">
        {view === "new-job" && <NewJobView />}
        {view === "job-detail" && selectedJobId && <JobDetailView jobId={selectedJobId} />}
        {view === "summaries" && <SummariesView />}
        {view === "settings" && <SettingsView />}
      </main>
    </div>
  );
}

export default App;
