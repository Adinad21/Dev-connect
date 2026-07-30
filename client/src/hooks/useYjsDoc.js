import { useEffect, useState } from "react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";

const YJS_URL = import.meta.env.VITE_YJS_URL || "ws://localhost:5000/yjs";

export function useYjsDoc(sessionId, token) {
  const [state, setState] = useState({ ydoc: null, provider: null, connected: false });

  useEffect(() => {
    if (!sessionId || !token) return undefined;

    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(YJS_URL, sessionId, ydoc, {
      params: { token },
    });

    setState({ ydoc, provider, connected: false });

    const handleStatus = ({ status }) => {
      setState((prev) => ({ ...prev, connected: status === "connected" }));
    };
    provider.on("status", handleStatus);

    return () => {
      provider.off("status", handleStatus);
      provider.destroy();
      ydoc.destroy();
      setState({ ydoc: null, provider: null, connected: false });
    };
  }, [sessionId, token]);

  return state;
}
