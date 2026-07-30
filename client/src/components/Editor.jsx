import { useEffect, useRef } from "react";
import MonacoEditor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { MonacoBinding } from "y-monaco";

loader.config({ monaco });

const TYPING_TIMEOUT_MS = 1200;

export default function Editor({ ydoc, provider, language, username }) {
  const cleanupRef = useRef(null);

  const handleMount = (editor) => {
    const yText = ydoc.getText("monaco");
    const binding = new MonacoBinding(yText, editor.getModel(), new Set([editor]), provider.awareness);
    provider.awareness.setLocalStateField("user", { name: username });

    let typingTimeout;
    const handleUpdate = (update, origin) => {
      if (origin !== binding) return;

      provider.awareness.setLocalStateField("typing", true);
      clearTimeout(typingTimeout);
      typingTimeout = setTimeout(() => {
        provider.awareness.setLocalStateField("typing", false);
      }, TYPING_TIMEOUT_MS);
    };
    ydoc.on("update", handleUpdate);

    cleanupRef.current = () => {
      clearTimeout(typingTimeout);
      ydoc.off("update", handleUpdate);
      binding.destroy();
    };
  };

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [ydoc, provider]);

  return (
    <MonacoEditor
      height="100%"
      language={language}
      theme="vs-dark"
      defaultValue=""
      onMount={handleMount}
      options={{ minimap: { enabled: false }, fontSize: 14 }}
    />
  );
}
