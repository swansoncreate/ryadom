import { AppError, isAppError } from "../errors";
import { stopQueuedGeneration } from "../generation/stop";
import { isFatalKind } from "../xai/errors";
import { claimNextJob, failJob, finishJob, recoverStaleJobs, type JobRecord } from "./store";

export type JobHandler = (job: JobRecord) => Promise<void>;

const handlers = new Map<string, JobHandler>();
const busy = new Set<string>();
let timer: ReturnType<typeof setInterval> | undefined;
let pumping = false;

export function registerJobHandler(kind: string, handler: JobHandler) {
  handlers.set(kind, handler);
}

export function clearJobHandlers() {
  handlers.clear();
}

export function startJobWorker() {
  if (timer) return;
  timer = setInterval(() => {
    void pumpJobs();
  }, 1000);
  timer.unref();
  void pumpJobs();
}

/** Claim and run at most one queued job. Safe to call again while a job is in flight. */
export async function pumpJobs(): Promise<void> {
  if (pumping) return;
  pumping = true;
  let claimed: JobRecord | null = null;
  try {
    await recoverStaleJobs(busy);
    claimed = await claimNextJob(busy);
    if (!claimed) return;
    busy.add(claimed.id);
    await runClaimed(claimed);
  } finally {
    if (claimed) busy.delete(claimed.id);
    pumping = false;
  }
}

async function runClaimed(job: JobRecord) {
  const handler = handlers.get(job.kind);
  try {
    if (!handler) {
      throw new AppError(`Нет обработчика для задания «${job.kind}».`, {
        status: 500,
        retryable: false,
        kind: "config",
      });
    }
    await handler(job);
    await finishJob(job.id);
  } catch (error) {
    await failJob(job, error);
    if (isAppError(error) && !error.retryable && isFatalKind(error.kind)) {
      await stopQueuedGeneration(error.message, error.kind);
    }
  }
}

export const __jobsForTests = { busy };
