import { API_BASE_URL } from "@/lib/constants";
import { ApiError } from "@/lib/api/client";
import { postPredict } from "@/lib/api/predict";
import type { JobResponse, PredictResponse } from "@/types/predict";

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (body.detail) return JSON.stringify(body.detail);
  } catch {
    /* body was not JSON */
  }
  return response.statusText || `Request failed (${response.status})`;
}

/** Returns null when the API predates the job endpoint (404 / 405). */
export async function createJob(file: File, modelId: string): Promise<JobResponse | null> {
  const form = new FormData();
  form.append("file", file);
  form.append("model_id", modelId);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/predict/jobs`, { method: "POST", body: form, cache: "no-store" });
  } catch {
    throw new ApiError(`Cannot reach the API at ${API_BASE_URL}. Start it and try again.`, 0);
  }
  if (response.status === 404 || response.status === 405) return null;
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as JobResponse;
}

export async function getJob(jobId: string): Promise<JobResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/jobs/${encodeURIComponent(jobId)}`, { cache: "no-store" });
  } catch {
    throw new ApiError(`Lost contact with the API at ${API_BASE_URL} while the model was running.`, 0);
  }
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  return (await response.json()) as JobResponse;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type RunCallbacks = {
  onJob: (job: JobResponse) => void;
  onFallback?: () => void;
  isCancelled: () => boolean;
  pollMs: number;
};

/**
 * Run one model: queue a job and poll its stage until it finishes.
 * Falls back to the synchronous endpoint when the job route is missing.
 */
export async function runModel(
  file: File,
  modelId: string,
  callbacks: RunCallbacks,
): Promise<{ response: PredictResponse; stagesReported: boolean } | null> {
  const job = await createJob(file, modelId);
  if (job === null) {
    callbacks.onFallback?.();
    const response = await postPredict(file, modelId);
    return { response, stagesReported: false };
  }
  callbacks.onJob(job);
  let current = job;
  while (current.status === "queued" || current.status === "running") {
    await sleep(callbacks.pollMs);
    if (callbacks.isCancelled()) return null;
    current = await getJob(current.job_id);
    callbacks.onJob(current);
  }
  if (current.status === "failed" || !current.result) {
    throw new ApiError(current.error ?? "The model run failed without an error message.", 500);
  }
  return { response: current.result, stagesReported: true };
}
