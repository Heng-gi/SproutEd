import React from "react";
import { createRoot } from "react-dom/client";
import { WorkspaceRoot } from "./WorkspaceRoot.jsx";
import { LanguageProvider } from "./language.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <LanguageProvider><WorkspaceRoot /></LanguageProvider>
  </React.StrictMode>,
);
