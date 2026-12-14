"use client";

import { useId, useState, type FormEvent } from "react";
import type { ToolkitStatus } from "@/types/radar";

const PURPOSE_MAX_LENGTH = 500;
const INTEGRATION_LOCATION_MAX_LENGTH = 200;

export interface ToolkitEntryDetails {
  status: ToolkitStatus;
  purpose?: string;
  integrationLocation?: string;
}

const DEFAULT_TOOLKIT_DETAILS: ToolkitEntryDetails = { status: "Considering" };

const STATUS_OPTIONS: Array<{ value: ToolkitStatus; label: string }> = [
  { value: "Considering", label: "Considering" },
  { value: "Testing", label: "Testing" },
  { value: "Using", label: "Using" },
  { value: "Integrated", label: "Integrated" },
];

function normalizeDraft(details: ToolkitEntryDetails): ToolkitEntryDetails {
  const purpose = details.purpose?.trim();
  const integrationLocation = details.integrationLocation?.trim();
  return {
    status: details.status,
    ...(purpose ? { purpose: purpose.slice(0, PURPOSE_MAX_LENGTH) } : {}),
    ...(integrationLocation
      ? { integrationLocation: integrationLocation.slice(0, INTEGRATION_LOCATION_MAX_LENGTH) }
      : {}),
  };
}

export function ToolkitEntryEditor({
  itemName,
  details = DEFAULT_TOOLKIT_DETAILS,
  onSave,
}: {
  itemName: string;
  details?: ToolkitEntryDetails;
  onSave: (details: ToolkitEntryDetails) => void;
}) {
  const id = useId();
  const detailsKey = `${details.status}|${details.purpose ?? ""}|${details.integrationLocation ?? ""}`;
  const [syncedKey, setSyncedKey] = useState(detailsKey);
  const [draft, setDraft] = useState<ToolkitEntryDetails>(() => normalizeDraft(details));
  const statusLabel = STATUS_OPTIONS.find((option) => option.value === details.status)?.label ?? "Considering";

  if (detailsKey !== syncedKey) {
    setSyncedKey(detailsKey);
    setDraft(normalizeDraft(details));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(normalizeDraft(draft));
  }

  return (
    <div className="toolkit-entry-details">
      <details>
        <summary>
          <span className="toolkit-status-badge">{statusLabel}</span>
          <span>Edit details for {itemName}</span>
        </summary>
        <form className="toolkit-entry-details-form" onSubmit={handleSubmit}>
          <label htmlFor={`${id}-status`}>Status</label>
          <select
            id={`${id}-status`}
            value={draft.status}
            onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as ToolkitStatus }))}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>

          <label htmlFor={`${id}-purpose`}>What do you use it for? (optional)</label>
          <textarea
            id={`${id}-purpose`}
            value={draft.purpose ?? ""}
            maxLength={PURPOSE_MAX_LENGTH}
            rows={2}
            onChange={(event) => setDraft((current) => ({ ...current, purpose: event.target.value }))}
          />

          <label htmlFor={`${id}-integration`}>Where have you integrated it? (optional)</label>
          <input
            id={`${id}-integration`}
            type="text"
            value={draft.integrationLocation ?? ""}
            maxLength={INTEGRATION_LOCATION_MAX_LENGTH}
            onChange={(event) => setDraft((current) => ({ ...current, integrationLocation: event.target.value }))}
          />

          <button className="toolkit-entry-details-save" type="submit">Save details</button>
        </form>
      </details>
      {details.purpose && (
        <p className="toolkit-entry-note"><strong>Purpose:</strong> {details.purpose}</p>
      )}
      {details.integrationLocation && (
        <p className="toolkit-entry-note"><strong>Integrated in:</strong> {details.integrationLocation}</p>
      )}
    </div>
  );
}
