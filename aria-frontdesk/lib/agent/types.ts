export type Role = "assistant" | "user";

export type Scenario = "patient" | "cancellation" | "revive";

export interface ChatMessage {
  id: string;
  role: Role;
  text: string;
  ts?: number;
}

export type BookingStage =
  | "open"
  | "collecting"
  | "confirm"
  | "booked"
  | "handoff";

export interface BookingDraft {
  treatment?: string;
  treatmentLabel?: string;
  date?: string;
  time?: string;
  name?: string;
  contact?: string;
  provider?: string;
  price?: number;
  offer?: string;
}

export interface AgentState {
  scenario: Scenario;
  stage: BookingStage;
  booking: BookingDraft;
  /** prevents repeating the same nudge */
  lastIntent?: string;
}

export interface AgentEvent {
  type: "booking_confirmed" | "handoff" | "offer_made";
  payload?: Record<string, unknown>;
}

export interface AgentResponse {
  messages: string[];
  state: AgentState;
  quickReplies?: string[];
  event?: AgentEvent;
}

export function initialState(scenario: Scenario): AgentState {
  return {
    scenario,
    stage: scenario === "patient" ? "open" : "collecting",
    booking: {},
  };
}
