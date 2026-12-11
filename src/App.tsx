import React from 'react';
import { ControlView } from './views/ControlView';
import { OutputView } from './views/OutputView';

export const App: React.FC = () => {
  const view = new URLSearchParams(window.location.search).get('view');
  if (view === 'output') {
    return <OutputView />;
  }
  return <ControlView />;
};

export default App;
