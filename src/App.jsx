import { useEffect, useState } from "react";
import Organizer from "./components/Organizer.jsx";
import Reveal from "./components/Reveal.jsx";

// No hash in the URL → organizer page. "#<token>" → a player's reveal page.
export default function App() {
  const [token, setToken] = useState(() => window.location.hash.slice(1));

  useEffect(() => {
    const onHash = () => setToken(window.location.hash.slice(1));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return <main className="container">{token ? <Reveal key={token} token={token} /> : <Organizer />}</main>;
}
