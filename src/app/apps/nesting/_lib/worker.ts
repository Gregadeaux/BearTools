import type { NestJob, WorkerAnswer } from "./job";
import { Nester } from "./nest";

/**
 * Runs the search away from the page, so the page stays responsive. The first
 * message starts a job. Later ones only give it more time.
 */
export type WorkerMessage = { job?: NestJob; seconds: number };

let nester: Nester | null = null;
let search: Generator<boolean, void> | null = null;

self.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
  if (data.job) {
    nester = new Nester(data.job);
    search = nester.search();
  }
  if (!nester || !search) return;
  const working = nester;
  const end = performance.now() + data.seconds * 1000;
  let told = -Infinity;
  let news = false;
  let finished = false;
  const tell = (done: boolean) => {
    const answer: WorkerAnswer = { result: working.result(), tried: working.tried, done, finished };
    self.postMessage(answer);
    told = performance.now();
    news = false;
  };
  for (;;) {
    const step = search.next();
    if (step.done) {
      finished = true;
      break;
    }
    news ||= step.value;
    const now = performance.now();
    if (now > end) break;
    // Often enough to watch it work, not so often that drawing slows it down.
    if (news && now - told > 200) tell(false);
  }
  tell(true);
};
