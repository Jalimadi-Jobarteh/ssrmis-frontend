import { Component } from "react";

// If a screen crashes because of a bug, show a friendly message instead of a blank page.
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error("UI error:", error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="max-w-sm mx-auto mt-16 px-4">
        <div className="bg-white border border-red-300 rounded-xl p-4" role="alert">
          <h2 className="text-xl font-bold">Something went wrong</h2>
          <p className="text-sm mt-2">The page hit an unexpected problem. Reloading usually fixes it.</p>
          <button className="bg-navy text-white px-4 py-2 rounded-md mt-3" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
