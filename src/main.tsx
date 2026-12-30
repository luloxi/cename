import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./redesign.css";
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
addEventListener("beforeinstallprompt", (e: any) => { e.preventDefault(); (window as any).__installPrompt = e; });
