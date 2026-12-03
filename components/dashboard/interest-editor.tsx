import { ArrowUpRight, Check } from "lucide-react";
import { RADAR_INTERESTS, type RadarInterestId } from "@/hooks/use-personal-radar";

interface InterestEditorProps {
  interestDraft: RadarInterestId[];
  onToggleInterest: (id: RadarInterestId) => void;
  onCancel: () => void;
  onReset: () => void;
  onSave: () => void;
}

export function InterestEditor({
  interestDraft,
  onToggleInterest,
  onCancel,
  onReset,
  onSave,
}: InterestEditorProps) {
  return (
    <fieldset className="interest-editor">
      <legend className="sr-only">Select radar interests</legend>
      <div className="interest-editor-heading">
        <div>
          <strong>What do you want to keep up with?</strong>
          <p>Select topics to populate your For you view. Saved locally in this browser.</p>
        </div>
        <span>{interestDraft.length} selected</span>
      </div>
      <div className="interest-options">
        {RADAR_INTERESTS.map((interest) => {
          const selected = interestDraft.includes(interest.id);
          return (
            <label
              key={interest.id}
              className={`interest-option ${selected ? "is-selected" : ""}`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={selected}
                onChange={() => onToggleInterest(interest.id)}
              />
              <span className="interest-option-check" aria-hidden="true">
                {selected && <Check size={13} />}
              </span>
              <span className="interest-option-copy">
                <strong>{interest.label}</strong>
                <small>{interest.description}</small>
              </span>
            </label>
          );
        })}
      </div>
      <div className="interest-editor-footer">
        <span>No account required.</span>
        <div>
          <button type="button" className="interest-skip-button" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="interest-skip-button" onClick={onReset}>
            Reset
          </button>
          <button
            type="button"
            className="interest-save-button"
            onClick={onSave}
            disabled={interestDraft.length === 0}
          >
            Save interests <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </fieldset>
  );
}
