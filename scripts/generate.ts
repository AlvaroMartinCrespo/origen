import { parseArgs } from "node:util";
import { retrieveSource } from "../src/modules/discovery/index";
import { enqueueGeneration, runGenerationJob } from "../src/modules/jobs/index";

/** Comando manual: recupera fuentes reales, encola y ejecuta un trabajo sin publicar. */
async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      title: { type: "string" },
      topic: { type: "string" },
      source: { type: "string", multiple: true },
    },
  });
  if (!values.title || !values.topic || !values.source?.length)
    throw new Error(
      "Uso: npm run generate -- --title 'Tema concreto' --topic espacio --source https://www.nasa.gov/... --source https://www.esa.int/...",
    );
  const sources = await Promise.all(
    [...new Set(values.source)].slice(0, 8).map(retrieveSource),
  );
  console.info(await enqueueGeneration(values.title, values.topic, sources));
  console.info(await runGenerationJob());
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Fallo de generacion");
  process.exitCode = 1;
});
