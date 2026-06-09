import { beforeEach, describe, expect, it } from "vitest";
import type { JobMetadata } from "@/lib/types";
import { useJobsStore } from "./jobs";

const proto: JobMetadata = {
  id: "job-1",
  status: "completed",
  language: "en",
  input_path: "/audio/a.mp3",
  whisper_cli_path: "/bin/whisper",
  model_path: "/models/base",
  ffmpeg_path: "/bin/ffmpeg",
  created_at: "2024-01-01T00:00:00Z",
  tags: ["work"],
};

function job(overrides: Partial<JobMetadata> = {}): JobMetadata {
  return { ...proto, ...overrides };
}

beforeEach(() => {
  useJobsStore.setState({ jobs: [] });
});

describe("initJobs", () => {
  it("replaces the jobs array entirely", () => {
    useJobsStore.getState().initJobs([job(), job({ id: "job-2" })]);
    expect(useJobsStore.getState().jobs).toHaveLength(2);
  });
  it("overwrites any previously existing jobs", () => {
    useJobsStore.getState().addJob(job({ id: "old" }));
    useJobsStore.getState().initJobs([job()]);
    expect(useJobsStore.getState().jobs).toHaveLength(1);
    expect(useJobsStore.getState().jobs[0].id).toBe("job-1");
  });
});

describe("addJob", () => {
  it("prepends the new job so it appears first", () => {
    useJobsStore.getState().addJob(job({ id: "first" }));
    useJobsStore.getState().addJob(job({ id: "second" }));
    expect(useJobsStore.getState().jobs[0].id).toBe("second");
  });
  it("increments the length by one", () => {
    useJobsStore.getState().addJob(job());
    expect(useJobsStore.getState().jobs).toHaveLength(1);
  });
});

describe("updateJobTitle", () => {
  it("updates the title of the matching job", () => {
    useJobsStore.getState().addJob(job());
    useJobsStore.getState().updateJobTitle("job-1", "New Title");
    expect(useJobsStore.getState().jobs[0].title).toBe("New Title");
  });
  it("sets title to undefined when given an empty string", () => {
    useJobsStore.getState().addJob(job({ title: "Old Title" }));
    useJobsStore.getState().updateJobTitle("job-1", "");
    expect(useJobsStore.getState().jobs[0].title).toBeUndefined();
  });
  it("does not affect other jobs", () => {
    useJobsStore.getState().initJobs([job({ id: "job-1" }), job({ id: "job-2", title: "Other" })]);
    useJobsStore.getState().updateJobTitle("job-1", "Changed");
    expect(useJobsStore.getState().jobs.find((j) => j.id === "job-2")?.title).toBe("Other");
  });
});

describe("updateJobTags", () => {
  it("replaces tags for the matching job", () => {
    useJobsStore.getState().addJob(job());
    useJobsStore.getState().updateJobTags("job-1", ["a", "b"]);
    expect(useJobsStore.getState().jobs[0].tags).toEqual(["a", "b"]);
  });
  it("does not affect other jobs' tags", () => {
    useJobsStore
      .getState()
      .initJobs([job({ id: "job-1", tags: ["x"] }), job({ id: "job-2", tags: ["y"] })]);
    useJobsStore.getState().updateJobTags("job-1", ["z"]);
    expect(useJobsStore.getState().jobs.find((j) => j.id === "job-2")?.tags).toEqual(["y"]);
  });
});

describe("clearJobAudio", () => {
  it("removes normalized_audio_path from the matching job", () => {
    useJobsStore.getState().addJob(job({ normalized_audio_path: "/audio/norm.wav" }));
    useJobsStore.getState().clearJobAudio("job-1");
    expect(useJobsStore.getState().jobs[0].normalized_audio_path).toBeUndefined();
  });
  it("does not affect other fields", () => {
    useJobsStore.getState().addJob(job({ normalized_audio_path: "/audio/norm.wav" }));
    useJobsStore.getState().clearJobAudio("job-1");
    expect(useJobsStore.getState().jobs[0].tags).toEqual(["work"]);
  });
});

describe("setJobTranslation", () => {
  it("creates a new translations entry for the given language", () => {
    useJobsStore.getState().addJob(job());
    useJobsStore.getState().setJobTranslation("job-1", "Spanish", "/t/es.json");
    expect(useJobsStore.getState().jobs[0].translations).toEqual({ Spanish: "/t/es.json" });
  });
  it("merges with existing translations rather than replacing them", () => {
    useJobsStore.getState().addJob(job({ translations: { French: "/t/fr.json" } }));
    useJobsStore.getState().setJobTranslation("job-1", "Spanish", "/t/es.json");
    expect(useJobsStore.getState().jobs[0].translations).toMatchObject({
      French: "/t/fr.json",
      Spanish: "/t/es.json",
    });
  });
});

describe("deleteJob", () => {
  it("removes the job with the given id", () => {
    useJobsStore.getState().initJobs([job({ id: "job-1" }), job({ id: "job-2" })]);
    useJobsStore.getState().deleteJob("job-1");
    expect(useJobsStore.getState().jobs.map((j) => j.id)).toEqual(["job-2"]);
  });
  it("is a no-op for an unknown id", () => {
    useJobsStore.getState().addJob(job());
    useJobsStore.getState().deleteJob("unknown");
    expect(useJobsStore.getState().jobs).toHaveLength(1);
  });
});

describe("deleteAllJobs", () => {
  it("empties the jobs array", () => {
    useJobsStore.getState().initJobs([job(), job({ id: "j2" })]);
    useJobsStore.getState().deleteAllJobs();
    expect(useJobsStore.getState().jobs).toHaveLength(0);
  });
});
