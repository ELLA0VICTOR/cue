import { readFileSync } from "node:fs";
import { DateTime } from "luxon";
import { encodePlan, planInputSchema } from "../src/luxor/planWire.ts";
import { scheduleMenu } from "../src/planner/schedule.ts";

const { menu, eatAt, now, zone, quietHours } = planInputSchema.parse(
  JSON.parse(readFileSync(process.argv[2]!, "utf8")),
);
const schedule = scheduleMenu(menu, DateTime.fromMillis(eatAt, { zone }), DateTime.fromMillis(now), { quietHours });
process.stdout.write(JSON.stringify(encodePlan(schedule)));
