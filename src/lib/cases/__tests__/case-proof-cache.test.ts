import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { evidenceKey, evidenceStatusKey } from "../evidence";
import { invalidateUploadedDocuments } from "../queries";

it("refreshes the proof step and overview when the case's files change elsewhere", () => {
  const cache = new QueryClient();
  const proof = evidenceKey("client", "case");
  const overview = evidenceStatusKey("client", "case");
  const other = evidenceKey("client", "other");
  for (const key of [proof, overview, other]) cache.setQueryData(key, { open: 5 });

  invalidateUploadedDocuments(cache, "client", "case");

  expect(cache.getQueryState(proof)?.isInvalidated).toBe(true);
  expect(cache.getQueryState(overview)?.isInvalidated).toBe(true);
  expect(cache.getQueryState(other)?.isInvalidated).toBe(false);
});
