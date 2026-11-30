import { useEffect, useState } from "react";

export function BackendStatus() {
  const [status, setStatus] = useState("Checking API");
  useEffect(() => {
    let active = true;
    let timer = 0;
    let controller: AbortController;
    async function check() {
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 6000);
      try {
        const response = await fetch("/api/v1/health", { cache: "no-store", signal: controller.signal });
        const healthy = response.ok && (await response.json()).status === "ok";
        if (active) setStatus(healthy ? "API connected" : "API unavailable");
      } catch {
        if (active) setStatus("API unavailable");
      } finally {
        clearTimeout(timeout);
        if (active) timer = window.setTimeout(check, 30000);
      }
    }
    void check();
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, []);
  return <span className="api-status" data-status={status} role="status">{status}</span>;
}
