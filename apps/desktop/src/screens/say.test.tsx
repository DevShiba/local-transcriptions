import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { usePlayer } from "@/features/transcription/hooks/use-audio-player";
import { useTranscripts } from "@/features/transcription/transcripts";
import { useAppStore } from "@/store/app";
import { useJobsStore } from "@/store/jobs";
import { job } from "@/test/fixtures/job";
import { sampleTranscript } from "@/test/fixtures/transcript";
import { Say } from "./say";

vi.mock("@/features/transcription/actions", () => ({}));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const talk = job({ title: "Talk" });

it("keeps the open dialog and what was typed in it when speaking starts and stops", async () => {
  useJobsStore.setState({ jobs: [talk] });
  useAppStore.setState({ view: "main", selectedJobId: talk.id });
  useTranscripts.setState({
    byPath: { [talk.transcript_json_path as string]: sampleTranscript },
  });
  usePlayer.setState({ path: talk.normalized_audio_path, isPlaying: false, currentTime: 0 });
  const user = userEvent.setup();
  render(<Say />);
  await user.click(screen.getByRole("button", { name: "More for this recording" }));
  await user.click(screen.getByRole("menuitem", { name: "Rename" }));
  await user.type(screen.getByRole("textbox", { name: "Name" }), "Half a name");
  const field = screen.getByRole("textbox", { name: "Name" });
  const read = screen.getByRole("button", { name: "Read the text" });

  for (const isPlaying of [true, false]) {
    act(() => usePlayer.setState({ isPlaying }));
    expect(screen.getByRole("textbox", { name: "Name" })).toBe(field);
    expect(screen.getByRole("button", { name: "Read the text" })).toBe(read);
  }
});
