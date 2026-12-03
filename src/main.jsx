import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

import { RevealCard } from "./components/Shared.jsx";

// Dev-only preview of the dice reveal, without Firebase: http://localhost:5173/#/dice-demo
// (import.meta.env.DEV is false in the production build, so this never ships.)
const diceDemo = import.meta.env.DEV && window.location.hash === "#/dice-demo";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {diceDemo ? (
      <main className="container">
        <RevealCard name="Ana" receiver="Zoë 🎄" candidates={["Seb", "Zoë 🎄", "Ben", "Christopher Longname"]} />
      </main>
    ) : (
      <App />
    )}
  </StrictMode>
);
