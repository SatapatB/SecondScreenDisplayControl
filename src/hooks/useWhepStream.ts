import { useEffect, useState } from 'react';

export type WhepConnectionState = 'starting' | 'waiting' | 'connecting' | 'streaming' | 'error';

interface WhepListener {
  onState: (state: WhepConnectionState, stream: MediaStream | null, error: string | null) => void;
}

interface WhepSession {
  streamPath: string;
  whepUrl: string;
  pc: RTCPeerConnection | null;
  stream: MediaStream | null;
  state: WhepConnectionState;
  error: string | null;
  listeners: Set<WhepListener>;
  retryTimer: number | null;
  stopped: boolean;
  connecting: boolean;
}

const sessions = new Map<string, WhepSession>();

function notify(session: WhepSession): void {
  for (const listener of session.listeners) {
    listener.onState(session.state, session.stream, session.error);
  }
}

function closePeer(session: WhepSession): void {
  if (session.pc) {
    try {
      session.pc.oniceconnectionstatechange = null;
      session.pc.onconnectionstatechange = null;
      session.pc.ontrack = null;
      session.pc.close();
    } catch {
      // ignore
    }
    session.pc = null;
  }
  if (session.stream) {
    session.stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    session.stream = null;
  }
}

function scheduleRetry(session: WhepSession, delayMs = 1800): void {
  if (session.stopped) return;
  if (session.retryTimer !== null) {
    window.clearTimeout(session.retryTimer);
  }
  session.retryTimer = window.setTimeout(() => {
    session.retryTimer = null;
    void connectSession(session);
  }, delayMs);
}

async function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 600): Promise<void> {
  if (pc.iceGatheringState === 'complete') return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      pc.removeEventListener('icegatheringstatechange', onState);
      window.clearTimeout(timer);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    pc.addEventListener('icegatheringstatechange', onState);
  });
}

async function connectSession(session: WhepSession): Promise<void> {
  if (session.stopped || session.connecting) return;
  session.connecting = true;

  try {
    // Ensure MediaMTX is running before attempting WHEP
    const mtx = await window.ledApi.ensureMediamtx(session.streamPath);
    if (session.stopped) return;
    if (!mtx.running) {
      closePeer(session);
      session.state = 'error';
      session.error = mtx.error || 'ไม่สามารถเปิด MediaMTX Server ได้';
      notify(session);
      scheduleRetry(session, 3000);
      return;
    }

    // Check if publisher is ready before creating a PeerConnection
    const pathStatus = await window.ledApi.getMediamtxPathStatus(session.streamPath);
    if (session.stopped) return;
    if (!pathStatus.ready) {
      closePeer(session);
      session.state = 'waiting';
      session.error = null;
      notify(session);
      scheduleRetry(session, 1500);
      return;
    }

    closePeer(session);
    session.state = 'connecting';
    session.error = null;
    notify(session);

    const pc = new RTCPeerConnection({ iceServers: [] });
    session.pc = pc;
    const remoteStream = new MediaStream();

    pc.addTransceiver('video', { direction: 'recvonly' });
    pc.addTransceiver('audio', { direction: 'recvonly' });

    pc.ontrack = (event) => {
      if (session.pc !== pc || session.stopped) return;
      if (event.streams && event.streams[0]) {
        for (const track of event.streams[0].getTracks()) {
          if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
            remoteStream.addTrack(track);
          }
        }
      } else if (event.track) {
        if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          remoteStream.addTrack(event.track);
        }
      }
      session.stream = remoteStream;
      session.state = 'streaming';
      session.error = null;
      notify(session);
    };

    const handleDisconnect = () => {
      if (session.pc !== pc || session.stopped) return;
      const iceState = pc.iceConnectionState;
      const connState = pc.connectionState;
      if (
        iceState === 'failed' ||
        iceState === 'disconnected' ||
        iceState === 'closed' ||
        connState === 'failed' ||
        connState === 'disconnected' ||
        connState === 'closed'
      ) {
        closePeer(session);
        session.state = 'waiting';
        session.error = null;
        notify(session);
        scheduleRetry(session, 1500);
      }
    };

    pc.oniceconnectionstatechange = handleDisconnect;
    pc.onconnectionstatechange = handleDisconnect;

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceGathering(pc, 600);

    if (session.pc !== pc || session.stopped) return;

    const localSdp = pc.localDescription?.sdp;
    if (!localSdp) {
      throw new Error('ไม่สามารถสร้าง WebRTC Offer SDP ได้');
    }

    const res = await fetch(pathStatus.whepUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/sdp' },
      body: localSdp,
    });

    if (session.pc !== pc || session.stopped) return;

    if (res.status === 404) {
      closePeer(session);
      session.state = 'waiting';
      session.error = null;
      notify(session);
      scheduleRetry(session, 1500);
      return;
    }

    if (!res.ok) {
      const msg = await res.text().catch(() => '');
      throw new Error(`WHEP HTTP ${res.status}${msg ? `: ${msg.slice(0, 120)}` : ''}`);
    }

    const answerSdp = await res.text();
    if (session.pc !== pc || session.stopped) return;

    await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
  } catch (err) {
    if (session.stopped) return;
    closePeer(session);
    session.state = 'waiting';
    session.error = err instanceof Error ? err.message : null;
    notify(session);
    scheduleRetry(session, 2000);
  } finally {
    session.connecting = false;
  }
}

export function useWhepStream(
  streamPath: string | undefined,
  refreshNonce = 0
): {
  stream: MediaStream | null;
  state: WhepConnectionState;
  error: string | null;
} {
  const cleanPath = (streamPath || '').trim().replace(/^\/+|\/+$/g, '');
  const [result, setResult] = useState<{
    stream: MediaStream | null;
    state: WhepConnectionState;
    error: string | null;
  }>({
    stream: null,
    state: 'starting',
    error: null,
  });

  useEffect(() => {
    if (!cleanPath) {
      setResult({ stream: null, state: 'error', error: 'ยังไม่ได้กำหนดชื่อ Stream Path' });
      return;
    }

    const key = `${cleanPath}#${refreshNonce}`;
    let session = sessions.get(key);
    if (!session) {
      session = {
        streamPath: cleanPath,
        whepUrl: `http://127.0.0.1:8889/${encodeURIComponent(cleanPath)}/whep`,
        pc: null,
        stream: null,
        state: 'starting',
        error: null,
        listeners: new Set(),
        retryTimer: null,
        stopped: false,
        connecting: false,
      };
      sessions.set(key, session);
    }

    const listener: WhepListener = {
      onState: (state, stream, error) => {
        setResult({ state, stream, error });
      },
    };
    session.listeners.add(listener);
    setResult({ state: session.state, stream: session.stream, error: session.error });

    if (session.listeners.size === 1) {
      void connectSession(session);
    }

    return () => {
      const current = sessions.get(key);
      if (!current) return;
      current.listeners.delete(listener);
      if (current.listeners.size === 0) {
        current.stopped = true;
        if (current.retryTimer !== null) {
          window.clearTimeout(current.retryTimer);
          current.retryTimer = null;
        }
        closePeer(current);
        sessions.delete(key);
      }
    };
  }, [cleanPath, refreshNonce]);

  return result;
}
