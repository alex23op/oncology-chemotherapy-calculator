import { createRoot } from "react-dom/client";
import App from "./App";
import "../index.css";
import "./i18n";

// The vault decrypts the stored data first; the app starts only after it is unlocked.
window.__ocVault.ready.then(() => createRoot(document.getElementById("root")!).render(<App />));
