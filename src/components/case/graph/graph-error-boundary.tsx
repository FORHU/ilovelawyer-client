"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

/** Shows `fallback` when the map throws while drawing (no WebGL, a lost GPU), instead of breaking the tab. */
export class GraphErrorBoundary extends Component<
  { fallback: ReactNode; onError?: (error: Error) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Graph failed to draw", error, info.componentStack);
    this.props.onError?.(error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
