import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { loadJobs } from "@/features/transcription/actions";
import { dropFile } from "@/features/transcription/files";
import { player } from "@/features/transcription/hooks/use-audio-player";
import { useNewJobStore } from "@/features/transcription/store";
import { addSummaryToken } from "@/features/transcription/summaries";
import { loadTranscript } from "@/features/transcription/transcripts";
import { addTranslationToken } from "@/features/transcription/translations";
import { loadPersistedSettings } from "@/lib/native-settings";
import { Landscape } from "@/scenery/Landscape";
import { Gallery } from "@/screens/gallery";
import { Page } from "@/screens/page";
import { Say } from "@/screens/say";
import { Shelf } from "@/screens/shelf";
import { useKeys } from "@/screens/use-keys";
import { useScene } from "@/screens/use-scene";
import { useShownJob } from "@/screens/use-shown-job";
import { WindowControls } from "@/screens/window-controls";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";

/** Events from the app's own side, heard on every screen. */
function useNativeEvents() {
  useEffect(() => {
    const listening = [
      listen<string>("file:dropped", (e) => dropFile(e.payload)),
      listen<{ stage: string; pct: number }>("transcription:progress", (e) =>
        useNewJobStore.getState().setProgress(e.payload)
      ),
      listen<{ id: string; token: string }>("translation:token", (e) =>
        addTranslationToken(e.payload)
      ),
      listen<{ id: string; token: string }>("summary:token", (e) => addSummaryToken(e.payload)),
    ];
    return () => {
      for (const unlisten of listening) unlisten.then((stop) => stop()).catch(console.error);
    };
  }, []);
}

/** True once the settings and the recordings are read, or could not be. */
function useLoaded() {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    Promise.all([
      loadPersistedSettings().then(useSettingsStore.getState().hydrate).catch(console.error),
      loadJobs().then(useJobsStore.getState().initJobs).catch(console.error),
    ]).then(() => setLoaded(true));
  }, []);
  return loaded;
}

function Screens() {
  const view = useAppStore((s) => s.view);
  const job = useShownJob();
  const scene = useScene();
  const sound = job?.normalized_audio_path ?? null;
  const text = job?.transcript_json_path;
  useKeys();

  useEffect(() => player.load(sound), [sound]);

  useEffect(() => {
    if (text) loadTranscript(text);
  }, [text]);

  useEffect(() => {
    if (view !== "main" && view !== "text") player.pause();
    // app.css lays the window out from these two.
    document.body.dataset.view = view === "summaries" ? "sums" : view;
    document.body.classList.toggle(
      "paged",
      view === "text" || view === "summaries" || view === "settings"
    );
  }, [view]);

  return (
    <>
      <Landscape scene={scene} />
      <main id="room">
        <WindowControls />
        <Say />
        {view === "find" && <Gallery />}
        <div className="drag" data-tauri-drag-region />
        <Page />
      </main>
      <Shelf />
    </>
  );
}

function App() {
  const loaded = useLoaded();
  useNativeEvents();

  if (loaded) return <Screens />;
  return (
    <main id="room">
      <WindowControls />
      <div className="drag" data-tauri-drag-region />
    </main>
  );
}

export default App;
