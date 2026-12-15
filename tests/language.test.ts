import { DateTime } from "luxon";
import { describe, expect, it, vi } from "vitest";
import { createLanguageService, redactHandles } from "../src/engine/language.ts";

const now = DateTime.fromISO("2026-12-25T09:00", { zone: "Africa/Lagos" });
const endpoint = { baseUrl: "https://llm.example.test/v1/", model: "test-model", apiKey: "test-key" };

function completion(content: unknown): Response {
  return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] });
}

describe("menu language service", () => {
  it("uses an OpenAI-compatible JSON endpoint and validates the menu", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(completion({
      items: [{
        dishKey: "custom", label: "Lentils", servings: null, notes: null,
        custom: { steps: [{ text: "Simmer the lentils", minutes: 25, kind: "passive" }], finishBeforeEatMin: 5 },
      }],
      eatTime: { hour: 18, minute: 30, dayHint: null }, defaultServings: null,
    }));
    const model = createLanguageService({ ...endpoint, fetch: request });
    expect((await model.parseMenu("lentils at 6:30pm", now)).items[0]?.dishKey).toBe("custom");
    expect(request).toHaveBeenCalledWith("https://llm.example.test/v1/chat/completions", expect.objectContaining({
      method: "POST", signal: expect.any(AbortSignal),
      headers: { "Content-Type": "application/json", Authorization: "Bearer test-key" },
    }));
  });

  it("falls back when the model invents steps for a library dish or a request fails", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(completion({
      items: [{ dishKey: "jollof_rice", label: "Jollof", servings: null, notes: null,
        custom: { steps: [{ text: "Invented step", minutes: 3, kind: "active" }], finishBeforeEatMin: 0 } }],
      eatTime: null, defaultServings: null,
    })).mockRejectedValueOnce(new Error("timed out"));
    const model = createLanguageService({ ...endpoint, fetch: request });
    for (let turn = 0; turn < 2; turn++) {
      const fallback = await model.parseMenu("jollof for 30, chicken, moi moi at 7", now);
      expect(fallback.defaultServings).toBe(30);
      expect(fallback.items.map((item) => item.dishKey)).toEqual(["jollof_rice", "chicken_nigerian", "moi_moi"]);
      expect(fallback.items[0]?.custom).toBeNull();
    }
  });

  it("uses a five-second cancellation signal and falls back when the signal aborts", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    try {
      const request = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
        init?.signal?.throwIfAborted();
        return Response.error();
      });
      const model = createLanguageService({ ...endpoint, fetch: request });
      expect((await model.parseMenu("jollof at 7", now)).items[0]?.dishKey).toBe("jollof_rice");
      expect(timeout).toHaveBeenCalledExactlyOnceWith(5000);
    } finally {
      timeout.mockRestore();
    }
  });

  it("preserves an explicit date and time when removing contact information", () => {
    expect(redactHandles("jollof on 2026-12-25 19:00, email cook@example.test"))
      .toBe("jollof on 2026-12-25 19:00, email");
  });
});
