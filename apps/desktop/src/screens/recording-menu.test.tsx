import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteJob, loadSummaries, updateJobTitle } from "@/features/transcription/actions";
import { useJobsStore } from "@/store/jobs";
import { job } from "@/test/fixtures/job";
import { RecordingMenu } from "./recording-menu";

vi.mock("@/features/transcription/actions", () => ({
  deleteJob: vi.fn(),
  loadSummaries: vi.fn(),
  updateJobTitle: vi.fn(),
}));
vi.mock("@/lib/native-settings", () => ({ persistSetting: vi.fn() }));

const talk = job({ title: "Talk" });

beforeEach(() => {
  vi.mocked(deleteJob).mockReset().mockResolvedValue(undefined);
  vi.mocked(loadSummaries).mockReset().mockResolvedValue([]);
  useJobsStore.setState({ jobs: [talk] });
});

async function askToDelete() {
  const user = userEvent.setup();
  render(<RecordingMenu job={talk} />);
  await user.click(screen.getByRole("button", { name: "More for this recording" }));
  await user.click(screen.getByRole("menuitem", { name: "Delete" }));
  return user;
}

describe("deleting from the menu", () => {
  it("deletes nothing until the question is answered with Delete", async () => {
    const user = await askToDelete();
    expect(deleteJob).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(deleteJob).not.toHaveBeenCalled();
    expect(useJobsStore.getState().jobs).toEqual([talk]);
  });

  it("deletes the recording on Delete", async () => {
    const user = await askToDelete();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteJob).toHaveBeenCalledWith("job-1");
    expect(useJobsStore.getState().jobs).toEqual([]);
  });
});

it("goes back to the file's name when the name is emptied", async () => {
  vi.mocked(updateJobTitle).mockReset().mockResolvedValue(undefined);
  const user = userEvent.setup();
  render(<RecordingMenu job={talk} />);
  await user.click(screen.getByRole("button", { name: "More for this recording" }));
  await user.click(screen.getByRole("menuitem", { name: "Rename" }));
  await user.clear(screen.getByRole("textbox", { name: "Name" }));
  await user.click(screen.getByRole("button", { name: "Rename" }));
  expect(updateJobTitle).toHaveBeenCalledWith("job-1", null);
  expect(useJobsStore.getState().jobs[0].title).toBeUndefined();
});
