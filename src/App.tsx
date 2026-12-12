import React from 'react';
import { ControlView } from './views/ControlView';
import { OutputView } from './views/OutputView';
import { RemoteView } from './views/RemoteView';

export const App: React.FC = () => {
  const view = new URLSearchParams(window.location.search).get('view');
  if (view === 'output') {
    return <OutputView />;
  }
  if (view === 'remote' || typeof window.ledApi === 'undefined') {
    return <RemoteView />;
  }
  return <ControlView />;
};

export default App;
