import { GitCompareArrows, X } from "lucide-react";
import { stripDecorativeEmoji } from "@/lib/format";
import type { RadarItem } from "@/types/radar";
import { MAX_COMPARE_ITEMS } from "./dashboard-constants";

interface CompareTrayProps {
  items: RadarItem[];
  onRemove: (url: string) => void;
  onClear: () => void;
  onOpenComparison: () => void;
}

export function CompareTray({
  items,
  onRemove,
  onClear,
  onOpenComparison,
}: CompareTrayProps) {
  return (
    <aside className="compare-tray" aria-label="Selected projects for comparison">
      <div className="compare-tray-info">
        <span className="compare-tray-badge">
          <GitCompareArrows size={14} aria-hidden="true" />
          {items.length}/{MAX_COMPARE_ITEMS} selected
        </span>
        <div className="compare-tray-chips">
          {items.map((item) => {
            const displayTitle = stripDecorativeEmoji(item.title) || item.title;
            return (
              <span className="compare-chip" key={item.url}>
                <span>{displayTitle}</span>
                <button
                  type="button"
                  onClick={() => onRemove(item.url)}
                  aria-label={`Remove ${displayTitle} from comparison`}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      </div>

      <div className="compare-tray-actions">
        {items.length < 2 ? (
          <span className="compare-tray-hint">Pick 1 more project to compare</span>
        ) : (
          <button type="button" className="button-primary compare-tray-submit" onClick={onOpenComparison}>
            Compare {items.length} projects
          </button>
        )}
        <button type="button" className="compare-tray-clear" onClick={onClear}>
          Clear
        </button>
      </div>
    </aside>
  );
}
