import type { AvailabilitySlot } from "./types";

export interface ParsedAvailability {
  slots: AvailabilitySlot[];
  /** Human-readable, one per slot, e.g. "Sun 17:00–23:00". */
  summary: string[];
}

// Placeholder so the contract compiles; the real parser replaces this body.
export function parseAvailability(_text: string): ParsedAvailability {
  return { slots: [], summary: [] };
}
