import { useEffect, useRef } from "react";
import MonacoEditor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { MonacoBinding } from "y-monaco";

loader.config({ monaco });

export default function Editor({ ydoc, provider, language, username }) {
  const bindingRef = useRef(null);

  const handleMount = (editor) => {
    const yText = ydoc.getText("monaco");
    bindingRef.current = new MonacoBinding(yText, editor.getModel(), new Set([editor]), provider.awareness);
    provider.awareness.setLocalStateField("user", { name: username });
  };

  useEffect(() => {
    return () => {
      bindingRef.current?.destroy();
      bindingRef.current = null;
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
