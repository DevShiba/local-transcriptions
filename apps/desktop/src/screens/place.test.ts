import { FOG, placeFor } from "@/scenery/places";
import { NIGHT } from "@/scenery/scenery";
import { job } from "@/test/fixtures/job";
import { dayFor, placeOf } from "./place";

describe("placeOf", () => {
  it("shows the place the recording was made in", () => {
    expect(placeOf(job(), { "job-1": "key-1" })).toBe(placeFor("key-1"));
  });

  it("makes one from the job id when none was stored", () => {
    expect(placeOf(job(), {})).toBe(placeFor("job-1"));
  });

  it("loses a failed or unfinished recording in fog", () => {
    expect(placeOf(job({ status: "failed" }), {})).toBe(FOG);
    expect(placeOf(job({ status: "transcribing" }), {})).toBe(FOG);
  });
});

describe("dayFor", () => {
  it("is night on the form and day on a finished recording", () => {
    expect(dayFor("new", null, true)).toBe(NIGHT);
    expect(dayFor("main", null, true)).toBe(1);
  });

  it("is night while there is nothing to show", () => {
    expect(dayFor("main", null, false)).toBe(NIGHT);
  });

  it("turns toward day only as the writing down advances", () => {
    expect(dayFor("job", null, true)).toBe(NIGHT);
    expect(dayFor("job", { stage: "downloading", pct: 60 }, true)).toBe(NIGHT);
    expect(dayFor("job", { stage: "normalizing", pct: 0 }, true)).toBe(NIGHT);
    expect(dayFor("job", { stage: "transcribing", pct: 50 }, true)).toBeCloseTo(
      NIGHT + (1 - NIGHT) / 2
    );
    expect(dayFor("job", { stage: "diarizing", pct: 0 }, true)).toBe(1);
  });

  it("leaves other recordings in daylight while one is being made", () => {
    expect(dayFor("main", { stage: "transcribing", pct: 10 }, true)).toBe(1);
  });
});
