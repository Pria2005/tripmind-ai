import type { DestinationProfile } from "./data/destinations";
import type { RetrievedChunk } from "./rag";
import type { DestinationInfo, PlaceCandidate, TripRequest } from "@/types/trip";
import type { LlmItinerary } from "./schemas";

export interface PlanContext {
  request: TripRequest;
  destination: DestinationInfo;
  profile: DestinationProfile | null;
  candidates: PlaceCandidate[];
  knowledge: RetrievedChunk[];
  /** 1-based day numbers to (re)plan. */
  dayNumbers: number[];
  /** Candidate ids / normalised names that must not be reused (already in untouched days). */
  exclude?: Set<string>;
  /** Free-text steer, e.g. "calmer", "more food". */
  focus?: string;
}

export type PlanResult = LlmItinerary;
