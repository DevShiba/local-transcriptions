import { tauriError } from "@/lib/utils";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { useSettingsStore } from "@/store/settings";
import { loadJobs, startTranscription } from "./actions";
import { fileName } from "./files";
import { useNewJobStore } from "./store";

/** Keeps the recording on screen in place when the list gets a newer one. */
function pinShown() {
  const { selectedJobId, show, view } = useAppStore.getState();
  const newest = useJobsStore.getState().jobs[0];
  if (!selectedJobId && newest) show(newest.id, view);
}

/** Makes the recording described on the form. It goes on whatever screen is shown. */
export async function runNewJob(canTellApart: boolean): Promise<void> {
  const form = useNewJobStore.getState();
  const file = form.inputMode === "file" ? form.filePath : null;
  const link = form.inputMode === "url" ? form.url : "";
  if (form.isRunning || !(file || link)) return;

  const stereo = !!file && form.twoChannel;
  const diarize = !stereo && form.diarize && canTellApart;
  const settings = useSettingsStore.getState();
  const app = useAppStore.getState();
  const place = form.placeKey;

  useNewJobStore.setState({
    isRunning: true,
    runError: null,
    progress: null,
    running: {
      title: form.title.trim() || (file ? fileName(file).replace(/\.[^.]+$/, "") : "YouTube video"),
      link: !file,
      place,
    },
  });
  app.go("job");

  try {
    const job = await startTranscription({
      title: form.title,
      language: form.language,
      diarize,
      twoChannel: stereo,
      numSpeakers: diarize && form.speakerMode === "manual" ? form.numSpeakers : null,
      modelPath: form.whisperModel,
      diarizationModel: diarize ? settings.diarizationModel : null,
      ...(file ? { inputPath: file } : { ytdlpUrl: link, audioQuality: form.audioQuality }),
    });
    pinShown();
    settings.setPlace(job.id, place);
    useJobsStore.getState().addJob(job);
    useNewJobStore.getState().reset();
    if (useAppStore.getState().view === "job") useAppStore.getState().show(job.id);
  } catch (e) {
    useNewJobStore.setState({
      runError: tauriError(e, "Operation failed. Check the logs."),
      isRunning: false,
      progress: null,
      running: null,
    });
    if (useAppStore.getState().view === "job") useAppStore.getState().go("new");
    pinShown();
    // A failed recording is kept, and only reloading the list brings it in.
    await loadJobs().then(useJobsStore.getState().initJobs).catch(console.error);
  }
}
