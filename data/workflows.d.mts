import type { TaskCategoryId } from "@/lib/taxonomy";

export interface WorkflowStep {
  stepNumber: number;
  title: string;
  action: string;
  recommendedToolTitle: string;
  recommendedToolSlug: string;
  freeAlternativeNote?: string;
  paidAlternativeNote?: string;
  examplePrompt?: string;
}

export interface CuratedWorkflow {
  slug: string;
  title: string;
  summary: string;
  taskId: TaskCategoryId;
  costProfile: string;
  estimatedCostNote: string;
  estimatedTime: string;
  intendedOutcome: string;
  inputs: string[];
  expectedOutputs: string[];
  steps: WorkflowStep[];
  dependencies: string[];
  limitations: string[];
}

export declare const CURATED_WORKFLOWS: readonly CuratedWorkflow[];
export declare function getWorkflowBySlug(slug: string): CuratedWorkflow | null;
export declare function findWorkflowsReferencingEntity(entitySlug: string): CuratedWorkflow[];
