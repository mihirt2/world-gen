import { describe, expect, it } from "vitest";
import {
  parseFeedbackRequest,
  parseFeedbackResponse,
} from "@/lib/validation";

describe("feedback contract validation", () => {
  it("parses a valid request", () => {
    expect(
      parseFeedbackRequest({
        target: "character",
        prompt: "A precise, suspicious quartermaster.",
      })
    ).toEqual({
      target: "character",
      prompt: "A precise, suspicious quartermaster.",
      context: undefined,
    });
  });

  it("rejects an invalid target", () => {
    expect(() =>
      parseFeedbackRequest({
        target: "bad-target",
        prompt: "test",
      })
    ).toThrow("Feedback request target is invalid.");
  });

  it("parses a valid response", () => {
    expect(
      parseFeedbackResponse({
        target: "scene-edit",
        status: "warn",
        summary: "This edit needs clearer spatial direction.",
        suggestions: ["State which wall should open."],
        issues: ["The prompt does not preserve the original lighting."],
      })
    ).toEqual({
      target: "scene-edit",
      status: "warn",
      summary: "This edit needs clearer spatial direction.",
      suggestions: ["State which wall should open."],
      issues: ["The prompt does not preserve the original lighting."],
      score: undefined,
      provider: undefined,
      model: undefined,
    });
  });
});
