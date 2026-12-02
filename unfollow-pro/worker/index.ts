/**
 * Worker de execução contínua: processa a fila de jobs (PostgreSQL) em segundo plano.
 * Uso: npm run worker  (em produção, via systemd — ver deploy/)
 */
import { hostname } from "node:os";
import { db } from "../src/lib/db";
import { handlers, RECURRING } from "../src/lib/jobs";
import { claimNext, ensureRecurring, recoverStaleJobs, runJob } from "../src/lib/queue/queue";
import { recoverStaleActions } from "../src/lib/actions/service";
import { errorMessage } from "../src/lib/security/redact";
import { beat } from "../src/lib/worker/heartbeat";

const WORKER_ID = process.env.WORKER_ID || `${hostname()}-${process.pid}`;
const IDLE_MS = 2000;
const HOUSEKEEPING_MS = 60_000;

let stopping = false;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function log(msg: string) {
  console.log(`${new Date().toISOString()} [${WORKER_ID}] ${msg}`);
}

async function main() {
  log("worker iniciado");
  let lastHousekeeping = 0;
  let lastBeat = 0;
  while (!stopping) {
    try {
      if (Date.now() - lastBeat > 15_000) {
        await beat(WORKER_ID);
        lastBeat = Date.now();
      }
      if (Date.now() - lastHousekeeping > HOUSEKEEPING_MS) {
        const recovered = await recoverStaleJobs();
        if (recovered) log(`${recovered} job(s) presos devolvidos à fila`);
        const recoveredActions = await recoverStaleActions();
        if (recoveredActions) log(`${recoveredActions} ação(ões) interrompidas devolvidas à fila`);
        await ensureRecurring(RECURRING);
        lastHousekeeping = Date.now();
      }
      const job = await claimNext(WORKER_ID);
      if (!job) {
        await sleep(IDLE_MS);
        continue;
      }
      const outcome = await runJob(job, handlers);
      await beat(WORKER_ID, job.type);
      log(`${job.type} (${job.id}) → ${outcome}`);
    } catch (e) {
      log(`erro no ciclo: ${errorMessage(e)}`);
      await sleep(IDLE_MS * 5);
    }
  }
  await db.$disconnect();
  log("worker encerrado");
}

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    log(`${sig} recebido, finalizando após o job atual`);
    stopping = true;
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
