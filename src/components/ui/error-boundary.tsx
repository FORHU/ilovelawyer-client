"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Keeps an error in one part of a page to that part (#435): `fallback` shows in its place, and the
 * rest of the page stays. Without one, any render error replaces the whole page with the default
 * error screen. The error and where it was thrown go to the console, so a report can include them.
 * `fallback` gets `reset`, which draws the children again; a new `key` on the boundary does the same.
 */
export class ErrorBoundary extends Component<
  { name: string; fallback: (reset: () => void) => ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`${this.props.name} failed to show`, error, info.componentStack);
  }

  reset = () => this.setState({ failed: false });

  render() {
    return this.state.failed ? this.props.fallback(this.reset) : this.props.children;
  }
}
