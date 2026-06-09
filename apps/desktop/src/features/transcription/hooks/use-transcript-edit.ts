import { useReducer } from "react";
import type { TranscriptData } from "@/lib/types";
import { tauriError } from "@/lib/utils";
import { saveTranscript } from "../actions";

type EditState =
  | { phase: "idle" }
  | { phase: "editing"; editData: TranscriptData; saveError: string | null }
  | { phase: "saving"; editData: TranscriptData };

type EditAction =
  | { type: "enter"; data: TranscriptData }
  | { type: "cancel" }
  | { type: "save/start" }
  | { type: "save/done" }
  | { type: "save/error"; error: string }
  | { type: "segment/text"; index: number; text: string }
  | { type: "segment/speaker"; index: number; speaker: string | null };

function editReducer(state: EditState, action: EditAction): EditState {
  switch (action.type) {
    case "enter":
      return { phase: "editing", editData: action.data, saveError: null };
    case "cancel":
      return { phase: "idle" };
    case "save/start":
      if (state.phase !== "editing") return state;
      return { phase: "saving", editData: state.editData };
    case "save/done":
      return { phase: "idle" };
    case "save/error":
      if (state.phase !== "saving") return state;
      return { phase: "editing", editData: state.editData, saveError: action.error };
    case "segment/text": {
      if (state.phase === "idle") return state;
      const segments = [...state.editData.segments];
      segments[action.index] = { ...segments[action.index], text: action.text };
      return { ...state, editData: { ...state.editData, segments } };
    }
    case "segment/speaker": {
      if (state.phase === "idle") return state;
      const segments = [...state.editData.segments];
      segments[action.index] = { ...segments[action.index], speaker: action.speaker };
      return { ...state, editData: { ...state.editData, segments } };
    }
  }
}

interface UseTranscriptEditParams {
  transcriptPath: string | undefined;
  data: TranscriptData | null;
  setData: (d: TranscriptData) => void;
  speakerNames: Record<string, string>;
  setSpeakerNames: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

interface UseTranscriptEditResult {
  isEditing: boolean;
  editData: TranscriptData | null;
  isSaving: boolean;
  saveError: string | null;
  enter: () => void;
  cancel: () => void;
  save: () => Promise<void>;
  changeSegmentText: (index: number, text: string) => void;
  changeSegmentSpeaker: (index: number, speaker: string | null) => void;
}

export function useTranscriptEdit({
  transcriptPath,
  data,
  setData,
  speakerNames,
  setSpeakerNames,
}: UseTranscriptEditParams): UseTranscriptEditResult {
  const [state, dispatch] = useReducer(editReducer, { phase: "idle" });

  function enter() {
    if (!data) return;
    dispatch({ type: "enter", data: structuredClone(data) });
  }

  function cancel() {
    dispatch({ type: "cancel" });
    setSpeakerNames(data?.speaker_names ?? {});
  }

  async function save() {
    if (state.phase !== "editing" || !transcriptPath) return;
    const toSave: TranscriptData = {
      ...state.editData,
      speaker_names: Object.keys(speakerNames).length > 0 ? speakerNames : undefined,
    };
    dispatch({ type: "save/start" });
    try {
      await saveTranscript(transcriptPath, toSave);
      setData(toSave);
      setSpeakerNames(toSave.speaker_names ?? {});
      dispatch({ type: "save/done" });
    } catch (e) {
      dispatch({ type: "save/error", error: tauriError(e, "Failed to save. Try again.") });
    }
  }

  function changeSegmentText(index: number, text: string) {
    dispatch({ type: "segment/text", index, text });
  }

  function changeSegmentSpeaker(index: number, speaker: string | null) {
    dispatch({ type: "segment/speaker", index, speaker });
  }

  return {
    isEditing: state.phase !== "idle",
    editData: state.phase !== "idle" ? state.editData : null,
    isSaving: state.phase === "saving",
    saveError: state.phase === "editing" ? state.saveError : null,
    enter,
    cancel,
    save,
    changeSegmentText,
    changeSegmentSpeaker,
  };
}
