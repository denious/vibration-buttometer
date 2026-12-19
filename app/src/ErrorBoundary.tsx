import { Component, type ErrorInfo, type ReactNode } from 'react';
import { App as CapacitorApp } from '@capacitor/app';

import { Recorder } from '@buttometer/recorder';

import { report } from './outside.ts';
import { BrokenScreen } from './Phone.tsx';

interface State {
  failed: boolean;
  recording: boolean;
  noMail: boolean;
}

/**
 * React's own catch for a screen that throws while drawing: the page the design draws for it (B48) instead of a
 * blank one, and the real error with its component stack in the console. A recording keeps going, since the recorder
 * runs outside the page, and the page says so; Reload brings its check screen back. The system's Back leaves the app.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false, recording: false, noMail: false };

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
    // The app's own listener went with its screens, and where nothing listens, Back does nothing.
    void CapacitorApp.addListener('backButton', () => void CapacitorApp.minimizeApp());
    Recorder.status().then(
      (s) => this.setState({ recording: s.recording }),
      (e: unknown) => console.error(e),
    );
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { recording, noMail } = this.state;
    return (
      <BrokenScreen
        recording={recording}
        noMail={noMail}
        onReload={() => window.location.reload()}
        onReport={() => void report('screen').then((opened) => this.setState({ noMail: !opened }))}
      />
    );
  }
}
