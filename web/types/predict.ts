/** Types for API v1 predict — mirrors frozen contract. */

export type JobStage = {
  stage: string;
  label: string;
  started_at: number;
  ended_at: number | null;
  seconds: number;
};

export type JobResponse = {
  job_id: string;
  model_id: string;
  scan_name: string;
  status: "queued" | "running" | "complete" | "failed";
  stage: string;
  stage_label: string;
  stages: JobStage[];
  created_at: number;
  started_at: number | null;
  finished_at: number | null;
  elapsed_sec: number;
  queue_position: number;
  error: string | null;
  result: PredictResponse | null;
};

export type PredictResponse = {
  prediction_id: string;
  model_id: string;
  framework: string;
  category: string | null;
  scan_name: string;
  artifact_dir: string;
  volumes: {
    total_volume_ml?: number;
    per_class_volume_ml?: Record<string, number>;
    classes_present?: number[];
    spacing?: number[];
  };
  confidence: {
    probabilities_available?: boolean;
    study_confidence?: number | null;
    per_class_confidence?: Record<string, number>;
    mean_softmax_confidence?: number;
  };
  clinical: {
    severity_status: string;
    severity_tier: string | null;
    hemorrhage_detected: boolean;
    recommendations: string[];
    limitations: string[];
    disclaimer: string;
    summary: {
      subtypes?: string[];
      total_volume_ml?: number;
      study_confidence?: number | null;
      narrative?: string;
      hemorrhage_detected?: boolean;
    };
    clinical_report_path: string | null;
  };
  artifacts: Record<string, string>;
  download_urls: Record<string, string>;
  report_url: string;
  artifacts_url: string;
  metadata: {
    experiment_id?: string;
    device?: string;
    processing_time_sec?: number;
    cache_hit?: boolean;
    capabilities?: Record<string, boolean>;
  };
};
