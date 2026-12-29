import { Component, lazy, Suspense } from 'react';

const StageField = lazy(() => import('./StageField').then((m) => ({ default: m.StageField })));

// Only the decoration can fail. The board, its inputs and the room session stay mounted.
export class StageLayer extends Component<{ onUnavailable: () => void }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable();
  }

  render() {
    if (this.state.failed) return null;
    return (
      <Suspense fallback={null}>
        <StageField />
      </Suspense>
    );
  }
}
