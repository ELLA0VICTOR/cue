import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { parseConfig } from "./config.ts";

const config = parseConfig(process.env);
const app = new Hono();

app.get("/healthz", (context) => context.json({ status: "ok" }));

serve({ fetch: app.fetch, port: config.PORT });
