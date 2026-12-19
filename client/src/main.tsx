import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AuthProvider } from "./auth/AuthContext";
import { A11yProvider } from "./a11y/A11yContext";
import "./styles/tokens.css";
import "./styles/global.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <A11yProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </A11yProvider>
  </React.StrictMode>
);