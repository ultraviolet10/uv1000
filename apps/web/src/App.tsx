import { useEffect, useState } from "react";
import { healthLabel } from "./lib/health";

interface HealthResponse {
  status: string;
  uptime: number;
}

export function App() {
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then((res) => res.json() as Promise<HealthResponse>)
      .then((body) => {
        if (!cancelled) setStatus(body.status);
      })
      .catch(() => {
        if (!cancelled) setStatus("unreachable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
      <h1>uv1000</h1>
      <p>{healthLabel(status)}</p>
    </main>
  );
}
