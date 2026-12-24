import { useState } from "react";
import { useAppStore } from "@/store/app";
import { Settings } from "./settings";
import { CloseButton } from "./sheet";
import { Summaries } from "./summaries";
import { TextPage } from "./text";
import { useShownJob } from "./use-shown-job";

/** The sheet beside the picture, for everything that is read or filled in. */
export function Page() {
  const view = useAppStore((s) => s.view);
  const job = useShownJob();
  const [wide, setWide] = useState(false);
  if (view !== "text" && view !== "summaries" && view !== "settings") return null;

  return (
    <article
      id="page"
      data-view={view === "summaries" ? "sums" : view}
      className={view === "text" && wide ? "wide" : undefined}
    >
      {view === "text" &&
        (job ? (
          <TextPage key={job.id} job={job} onWide={setWide} />
        ) : (
          <>
            <header id="bar" data-tauri-drag-region />
            <div id="sheet">
              <p className="meta">Nothing here yet.</p>
            </div>
            <footer id="foot">
              <div className="do">
                <CloseButton />
              </div>
            </footer>
          </>
        ))}
      {view === "summaries" && <Summaries />}
      {view === "settings" && <Settings />}
    </article>
  );
}
