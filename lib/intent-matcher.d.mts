import type { CatalogEntity } from "./entities";
import type { TaskCategoryDefinition } from "./taxonomy";

export interface IntentEntityMatch<T extends CatalogEntity = CatalogEntity> {
  entity: T;
  score: number;
  reasons: string[];
}

export interface IntentMatchResult<T extends CatalogEntity = CatalogEntity> {
  query: string;
  preferFree: boolean;
  matchedTasks: TaskCategoryDefinition[];
  matchedEntities: IntentEntityMatch<T>[];
}

export declare function matchUserIntent<T extends CatalogEntity = CatalogEntity>(
  rawQuery: string,
  entities?: readonly T[],
): IntentMatchResult<T>;
