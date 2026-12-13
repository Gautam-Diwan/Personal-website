import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = {
  /** Rendered instead of the children after an error. */
  fallback: (reset: () => void, error: Error) => ReactNode;
  /** Called on reset, e.g. to retry a lazy import. */
  onReset?: () => void;
  children: ReactNode;
};

/**
 * Keeps one broken widget from taking the whole page down. Without a boundary,
 * React unmounts the entire tree on any render error and the visitor sees a
 * blank screen.
 */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Caught by ErrorBoundary:", error, info.componentStack);
  }

  reset = () => {
    this.props.onReset?.();
    this.setState({ error: null });
  };

  render() {
    if (this.state.error)
      return this.props.fallback(this.reset, this.state.error);
    return this.props.children;
  }
}

/** A dynamic import failed: usually a new deploy replaced the old code chunks. */
export const isChunkLoadError = (e: Error) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch|Loading chunk|ChunkLoadError|error loading dynamically/i.test(
    e.message,
  );
