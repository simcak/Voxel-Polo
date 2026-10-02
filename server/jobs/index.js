// @ts-check
// Scheduled work (node-cron). Each job is one call of a service, so tests run the same code without the schedule.
import cron from 'node-cron';
import { SERVER_CONFIG } from '../config.js';

const C = SERVER_CONFIG;

/** name → [cron expression, what it does] @type {Record<string, [string, (ctx: any) => unknown]>} */
const JOBS = {
  taxes: [C.taxes.cron, (ctx) => ctx.services.taxes.checkOverdue()],
  loans: [C.loans.cron, (ctx) => ctx.services.loans.checkDue()],
  inbox: [C.inbox.cron, (ctx) => ctx.services.inbox.dripAll()],
  auctions: [C.auctions.cron, (ctx) => ctx.services.auctions.tick()],
  businesses: [C.businesses.cron, (ctx) => ctx.services.businesses.tick()],
  restock: [C.market.restockCron, (ctx) => ctx.services.market.restock()],
  crypto: [C.crypto.cron, (ctx) => ctx.services.crypto.tick()],
  challenges: [C.challenges.rotationCron, (ctx) => ctx.services.challenges.rotate()],
};

/** Adds a job (modules with their own schedule register here). */
export function addJob(name, expression, run) {
  JOBS[name] = [expression, run];
}

/** Starts every job; returns a function that stops them. */
export function startJobs(ctx) {
  const tasks = Object.entries(JOBS).map(([name, [expression, run]]) =>
    cron.schedule(expression, () => {
      try {
        run(ctx);
      } catch (error) {
        ctx.log.error({ err: error, job: name }, 'job failed');
      }
    }));
  return () => tasks.forEach((t) => t.stop());
}
