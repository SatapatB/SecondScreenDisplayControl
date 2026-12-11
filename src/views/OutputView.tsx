import React, { useEffect, useState } from 'react';
import type { StudioState } from '../types/studio';
import { StageCanvas } from '../components/StageCanvas';

export const OutputView: React.FC = () => {
  const [state, setState] = useState<StudioState | null>(null);

  useEffect(() => {
    document.documentElement.style.backgroundColor = '#000000';
    document.body.style.backgroundColor = '#000000';

    const unsub = window.ledApi.onStudioState((nextState) => {
      setState(nextState);
    });
    window.ledApi.notifyOutputReady();
    return unsub;
  }, []);

  if (!state) {
    return <div className="h-screen w-screen bg-black cursor-none select-none" />;
  }

  const liveSource =
    state.sources.find((s) => s.id === state.liveSourceId) ?? null;

  return (
    <div className="h-screen w-screen overflow-hidden bg-black cursor-none select-none">
      <StageCanvas
        source={liveSource}
        role="output"
        scaling={state.scaling}
        transitionType={state.transitionType}
        transitionDurationMs={state.transitionDurationMs}
        blackout={state.blackout}
        freeze={state.freeze}
        timer={state.timer}
        overlays={state.overlays}
        masterMuted={state.masterMuted}
        masterVolume={state.masterVolume}
        showOverlays
      />
    </div>
  );
};
