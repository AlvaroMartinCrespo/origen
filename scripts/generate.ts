import { parseArgs } from "node:util";
import { retrieveSource } from "../src/modules/discovery/sources";
import { enqueueGeneration, runGenerationJob } from "../src/modules/jobs/index";
import { monitoredOperation } from "../src/lib/monitoring/bots-monitor";
import { logError } from "../src/lib/logger";

/** Recupera fuentes opcionales, genera un trabajo y programa los articulos aptos para el cron diario. */
async function main() {
  const { values } = parseArgs({
    options: {
      title: { type: "string" },
      topic: { type: "string" },
      source: { type: "string", multiple: true },
    },
  });
  if (!values.title || !values.topic)
    throw new Error(
      "Uso: npm run generate -- --title 'Tema concreto' --topic espacio --source https://www.nasa.gov/... --source https://www.esa.int/...",
    );
  const sources = await Promise.all(
    [...new Set(values.source ?? [])].slice(0, 8).map(retrieveSource),
  );
  console.info(await enqueueGeneration(values.title, values.topic, sources));
  const result = await runGenerationJob();
  console.info(result);
  return result;
}

monitoredOperation("manual_generate_article", main).catch((error: unknown) => {
  logError("script-generate", error);
  process.exitCode = 1;
});
