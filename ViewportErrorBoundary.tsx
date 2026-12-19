import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ViewportErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Unable to initialize the 3D viewport renderer.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('3D Viewport ErrorBoundary caught:', error);
  }

  handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#eaf2f1] p-6">
          <div className="max-w-md w-full rounded-xl bg-[#faf8f3] border border-[#1f3138]/12 p-6 text-center shadow-sm">
            <div className="mx-auto mb-3 w-11 h-11 rounded-xl bg-[#fbe8e4] text-[#d96b59] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-[#1f3138]" style={{ fontFamily: 'var(--font-display)' }}>
              Viewport Renderer Unavailable
            </h2>
            <p className="mt-2 text-sm text-[#52676f] leading-relaxed">
              WebGPU and WebGL2 encountered an error while starting the canvas. Your session-only scene graph is still safely in memory.
            </p>
            <p className="mt-2 text-xs font-mono text-[#71868d] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleRetry}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#327db3] text-white text-sm font-medium hover:bg-[#276898] studio-btn"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Viewport
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
