import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Something interrupted your session. Please reload the page.';
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = parsed.error;
        }
      } catch {
        if (this.state.message) {
          friendly = this.state.message;
        }
      }

      return (
        <div className="min-h-screen bg-[#F6F3EC] text-[#1D201D] flex items-center justify-center px-6 py-16">
          <div className="max-w-lg w-full border border-[#1D201D]/15 bg-white p-8 md:p-10">
            <p className="text-xs tracking-widest uppercase text-[#6C523B] mb-3">
              Amboseli Manjaro Safari Camp
            </p>
            <h1 className="font-serif text-3xl text-[#1B3328] mb-4">
              Unable to complete this view
            </h1>
            <p className="text-sm text-[#1D201D]/75 leading-relaxed mb-6">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 bg-[#1B3328] text-[#F6F3EC] text-xs font-medium tracking-wider uppercase hover:bg-[#11211A] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
