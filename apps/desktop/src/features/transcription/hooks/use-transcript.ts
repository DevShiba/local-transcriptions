import { useEffect, useState } from "react";
import type { TranscriptData } from "@/lib/types";
import { tauriError } from "@/lib/utils";
import { readTranscript } from "../actions";

interface UseTranscriptResult {
  data: TranscriptData | null;
  setData: React.Dispatch<React.SetStateAction<TranscriptData | null>>;
  speakerNames: Record<string, string>;
  setSpeakerNames: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  loading: boolean;
  error: string | null;
}

export function useTranscript(transcriptPath: string | undefined): UseTranscriptResult {
  const [data, setData] = useState<TranscriptData | null>(null);
  const [speakerNames, setSpeakerNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transcriptPath) {
      setData(null);
      setSpeakerNames({});
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    readTranscript(transcriptPath)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setSpeakerNames(d.speaker_names ?? {});
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(tauriError(e, "Failed to load transcript."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [transcriptPath]);

  return { data, setData, speakerNames, setSpeakerNames, loading, error };
}
