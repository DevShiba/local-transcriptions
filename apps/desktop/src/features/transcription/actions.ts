import { invoke } from "@tauri-apps/api/core";
import type { AudioQuality, JobMetadata, Summary, TranscriptData } from "@/lib/types";

export interface WhisperModel {
  name: string;
  path: string;
  sizeMb: number;
  active: boolean;
  recommended: boolean;
}

export interface HfTokenStatus {
  ok: boolean;
  detail: string;
  savedInApp: boolean;
  storeName: string;
}

export interface PipelineStatus {
  whisperCliPath: string;
  whisperCliOk: boolean;
  activeModelPath: string;
  activeModelOk: boolean;
  ytdlpPath: string;
  ytdlpOk: boolean;
  ffmpegPath: string;
  ffmpegOk: boolean;
  diarizationPythonPath: string;
  diarizationPythonOk: boolean;
  hfToken: HfTokenStatus;
  ollamaOk: boolean;
  ollamaUrl: string;
  hardwareLabel: string;
  hardwareDetail: string;
  recommendations: string[];
}

export async function pickAudioFile(): Promise<string | null> {
  return invoke<string | null>("pick_audio_file");
}

export async function startTranscription(params: {
  inputPath?: string;
  ytdlpUrl?: string;
  audioQuality?: AudioQuality;
  title: string;
  language: string;
  diarize: boolean;
  twoChannel: boolean;
  numSpeakers: number | null;
  modelPath?: string | null;
  diarizationModel?: string | null;
}): Promise<JobMetadata> {
  return invoke<JobMetadata>("start_transcription", {
    inputPath: params.inputPath ?? null,
    ytdlpUrl: params.ytdlpUrl ?? null,
    audioQuality: params.audioQuality ?? null,
    title: params.title,
    language: params.language,
    diarize: params.diarize,
    twoChannel: params.twoChannel,
    numSpeakers: params.numSpeakers,
    modelPath: params.modelPath ?? null,
    diarizationModel: params.diarizationModel ?? null,
  });
}

export async function listWhisperModels(): Promise<WhisperModel[]> {
  return invoke<WhisperModel[]>("list_whisper_models");
}

export async function getPipelineStatus(ollamaBaseUrl?: string): Promise<PipelineStatus> {
  return invoke<PipelineStatus>("get_pipeline_status", { ollamaBaseUrl: ollamaBaseUrl ?? null });
}

/** Write-only: the token goes to the OS credential store and is never returned. */
export async function saveHfToken(token: string): Promise<void> {
  return invoke("save_hf_token", { token });
}

export async function removeHfToken(): Promise<void> {
  return invoke("remove_hf_token");
}

export async function readTranscript(path: string): Promise<TranscriptData> {
  return invoke<TranscriptData>("read_transcript", { path });
}

export async function saveTranscript(path: string, data: TranscriptData): Promise<void> {
  return invoke("save_transcript", { path, data });
}

export async function loadJobs(): Promise<JobMetadata[]> {
  return invoke<JobMetadata[]>("load_jobs");
}

export async function updateJobTags(jobId: string, tags: string[]): Promise<void> {
  return invoke("update_job_tags", { jobId, tags });
}

export async function saveTextFile(params: {
  content: string;
  suggestedName: string;
  filterName: string;
  filterExt: string;
}): Promise<boolean> {
  return invoke<boolean>("save_text_file", {
    content: params.content,
    suggestedName: params.suggestedName,
    filterName: params.filterName,
    filterExt: params.filterExt,
  });
}

export async function exportSummary(jobId: string, summaryId: string): Promise<boolean> {
  return invoke<boolean>("export_summary", { jobId, summaryId });
}

export async function deleteJob(jobId: string): Promise<void> {
  return invoke("delete_job", { jobId });
}

export async function deleteAllJobs(): Promise<void> {
  return invoke("delete_all_jobs");
}

export async function deleteJobAudio(jobId: string): Promise<void> {
  return invoke("delete_job_audio", { jobId });
}

export async function updateJobTitle(jobId: string, title: string | null): Promise<void> {
  return invoke("update_job_title", { jobId, title });
}

export async function listOllamaModels(ollamaBaseUrl?: string): Promise<string[]> {
  return invoke<string[]>("list_ollama_models", { ollamaBaseUrl: ollamaBaseUrl ?? null });
}

export async function generateSummary(params: {
  id: string;
  jobIds: string[];
  transcriptJsonPaths: string[];
  prompt: string;
  language: string;
  model: string;
  ollamaBaseUrl?: string | null;
}): Promise<Summary> {
  return invoke<Summary>("generate_summary", {
    id: params.id,
    jobIds: params.jobIds,
    transcriptJsonPaths: params.transcriptJsonPaths,
    prompt: params.prompt,
    language: params.language,
    model: params.model,
    ollamaBaseUrl: params.ollamaBaseUrl ?? null,
  });
}

export async function loadSummaries(jobId: string): Promise<Summary[]> {
  return invoke<Summary[]>("load_summaries", { jobId });
}

export async function loadAllSummaries(): Promise<Summary[]> {
  return invoke<Summary[]>("load_all_summaries");
}

export async function deleteSummary(jobId: string, summaryId: string): Promise<void> {
  return invoke("delete_summary", { jobId, summaryId });
}

export interface TranslationResult {
  language: string;
  path: string;
}

export async function translateTranscript(params: {
  jobId: string;
  targetLanguage: string;
  model: string;
  ollamaBaseUrl?: string | null;
}): Promise<TranslationResult> {
  return invoke<TranslationResult>("translate_transcript", {
    jobId: params.jobId,
    targetLanguage: params.targetLanguage,
    model: params.model,
    ollamaBaseUrl: params.ollamaBaseUrl ?? null,
  });
}

/** Whether the Ollama the app would ask is this computer, not another one on the network. */
export async function ollamaIsHere(ollamaBaseUrl?: string): Promise<boolean> {
  return invoke<boolean>("ollama_is_here", { ollamaBaseUrl: ollamaBaseUrl ?? null });
}
