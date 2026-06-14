import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/**
 * Contains a render error from a single widget so a malformed chart config
 * (e.g. from an imported or shared dashboard) can't crash the whole dashboard.
 */
export default class ChartErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center p-2 text-center text-sm text-gray-500">
          This chart couldn’t be rendered. Its configuration may be invalid.
        </div>
      );
    }
    return this.props.children;
  }
}
