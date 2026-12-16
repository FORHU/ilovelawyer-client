import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { useDevice } from "@/components/device/device-provider";
import { QuestionsScreen } from "../questions-screen";

vi.mock("@/components/device/device-provider", () => ({ useDevice: vi.fn() }));

vi.mock("../use-questions", () => ({
  useQuestions: () => ({
    query: {}, text: "", online: true, recorder: { phase: "idle" },
    state: {
      status: "DONE", total: 0, history: [], messages: [
        { id: "client", role: "user", text: "I wrote **as shown**." },
        { id: "assistant", role: "assistant", text: "**River Ltd** kept **£385**. See [Receipt](https://example.org/receipt).", suggestions: ["I need to check the date"] },
      ],
    },
  }),
}));

it.each(["desktop", "mobile"] as const)("formats the assistant's reply in the %s story thread and preserves the client's wording", (device) => {
  vi.mocked(useDevice).mockReturnValue(device);
  const html = renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() },
    createElement(QuestionsScreen, { caseId: "sample" })));
  expect(html).toContain("<strong>River Ltd</strong> kept <strong>£385</strong>");
  expect(html).toContain('href="https://example.org/receipt"');
  expect(html).toContain("I need to check the date");
  expect(html).toContain("I wrote **as shown**.");
});
