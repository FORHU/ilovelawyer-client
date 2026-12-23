"use client";

import { useState } from "react";
import { useT } from "@/components/site/language-provider";
import { isGraphDisabled, useLocalGraphQuery, type DocumentGraph } from "@/lib/documents/graph";
import { defaultViewOptions, toCanvasGraph } from "@/lib/documents/graph-view";
import { DepthControl, GraphCanvas, useWebGLReady } from "./case-graph";
import { ConnectionList } from "./connection-list";
import { GraphErrorBoundary } from "./graph-error-boundary";
import { useGraphTheme } from "./palette";
import { useGraphSettings } from "./graph-toolbar";

/** In a document's details: a small local graph around it (1–3 steps out) and its connections. */
export function ConnectedDocuments({ caseId, documentId, documentName }: { caseId: string; documentId: string; documentName: string }) {
  const t = useT();
  const [depth, setDepth] = useState(1);
  const { data, error, isPending } = useLocalGraphQuery(caseId, documentId, depth);
  // #435: the drawing can fail (no WebGL, a lost GPU context, a graph it can't lay out), most likely
  // while the case is refreshing and each new read of the graph draws it again. Then only the
  // picture goes, as on the case map: the list below says the same, and the rest of the sheet stays.
  const webglReady = useWebGLReady();
  const [drawFailed, setDrawFailed] = useState(false);
  if (isGraphDisabled(error)) return null;
  const linked = data ? data.nodes.length > 1 : false;

  return (
    <section className="border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t("Connected documents")}</h3>
        {linked && <DepthControl depth={depth} onChange={setDepth} />}
      </div>
      {isPending ? (
        <div className="mt-2 h-56 animate-pulse rounded-xl bg-subtle" />
      ) : error || !data ? (
        <p role="alert" className="mt-2 text-sm text-error">
          {t("Could not load the graph. Try again later.")}
        </p>
      ) : (
        linked &&
        webglReady &&
        !drawFailed && (
          <div className="mt-2 h-56 overflow-hidden rounded-xl border border-line bg-subtle">
            <GraphErrorBoundary fallback={null} onError={() => setDrawFailed(true)}>
              <LocalGraph
                graph={data}
                documentId={documentId}
                label={t("Documents linked to {name}", { name: documentName })}
                onContextLost={() => setDrawFailed(true)}
              />
            </GraphErrorBoundary>
          </div>
        )
      )}
      <div className="mt-2">
        <ConnectionList caseId={caseId} documentId={documentId} documentName={documentName} />
      </div>
    </section>
  );
}

/** The canvas, with the graph turned into what it draws, inside the boundary: a graph it can't read costs
 * the picture only. */
function LocalGraph({
  graph,
  documentId,
  label,
  onContextLost,
}: {
  graph: DocumentGraph;
  documentId: string;
  label: string;
  onContextLost: () => void;
}) {
  const theme = useGraphTheme();
  const [settings] = useGraphSettings();
  return (
    <GraphCanvas
      graph={toCanvasGraph(graph, defaultViewOptions(graph))}
      theme={theme}
      settings={settings}
      // The centre stays picked: links are drawn only for a picked dot.
      selectedId={documentId}
      centerId={documentId}
      onSelect={() => undefined}
      onContextLost={onContextLost}
      label={label}
      className="size-full"
    />
  );
}
