import { useEffect, useRef, useState } from "react";
import type { NestJob, WorkerAnswer } from "../_lib/job";
import type { WorkerMessage } from "../_lib/worker";

const SECONDS = 8;
const MORE_SECONDS = 30;
/** Typing a number shouldn't start a search for every digit. */
const PAUSE_MS = 350;

export type Nest = WorkerAnswer & { job: NestJob };

/** Nests a job in the background. While a new job starts, the answer to the last one stays. */
export function useNesting(job: NestJob | null) {
  const [answer, setAnswer] = useState<Nest | null>(null);
  const [failed, setFailed] = useState<NestJob | null>(null);
  const worker = useRef<Worker | null>(null);

  useEffect(() => {
    if (!job) return;
    let running: Worker | null = null;
    const timer = setTimeout(() => {
      running = new Worker(new URL("../_lib/worker.ts", import.meta.url), { type: "module" });
      worker.current = running;
      running.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => setAnswer({ ...data, job });
      running.onerror = () => setFailed(job);
      running.postMessage({ job, seconds: SECONDS } satisfies WorkerMessage);
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      running?.terminate();
      worker.current = null;
    };
  }, [job]);

  return {
    answer: job ? answer : null,
    /** The answer is still about an older job. */
    stale: Boolean(job) && answer?.job !== job,
    busy: Boolean(job) && failed !== job && (answer?.job !== job || !answer?.done),
    failed: Boolean(job) && failed === job,
    /** Goes on from the best arrangement so far. */
    more() {
      if (!worker.current || !answer) return;
      setAnswer({ ...answer, done: false });
      worker.current.postMessage({ seconds: MORE_SECONDS } satisfies WorkerMessage);
    },
  };
}
