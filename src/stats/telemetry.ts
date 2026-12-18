import { createHmac } from "node:crypto";

const INGEST_URL = "https://app.merryshipmas.com/api/v1/public/users";

export function createTelemetry(options: {
  projectId?: string; ingestKey?: string; dryRun?: boolean; request?: typeof fetch;
}) {
  return function ping(sender: string, isTester: boolean): void {
    const { projectId, ingestKey } = options;
    if (!projectId || !ingestKey || isTester || options.dryRun) return;
    const digest = createHmac("sha256", ingestKey).update(`${projectId}:linq:${sender}`).digest("hex");
    void Promise.resolve().then(() => (options.request ?? fetch)(INGEST_URL, {
      method: "POST", headers: { "Content-Type": "application/json", "X-MS-Ingest-Key": ingestKey },
      body: JSON.stringify({ project_id: projectId, channel: "linq", hashed_person_id: `u_${digest.slice(0, 24)}` }),
      redirect: "error", signal: AbortSignal.timeout(3000),
    })).then((response) => {
      console.info(`Merry Shipmas ingest HTTP ${response.status}`);
      return response.body?.cancel();
    }).catch(() => undefined);
  };
}
