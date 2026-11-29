import { z } from "zod";

/** Convierte variables opcionales vacias en ausencia de configuracion. */
const optionalValue = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional(),
);

/** Valida todas las variables en una unica frontera del servidor. */
const envSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
  FIREBASE_PROJECT_ID: optionalValue,
  FIREBASE_CLIENT_EMAIL: optionalValue,
  FIREBASE_PRIVATE_KEY: optionalValue,
  GEMINI_API_KEY: optionalValue,
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  AI_PROVIDER: z.enum(["gemini"]).default("gemini"),
  CRON_SECRET: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(32).optional(),
  ),
  REVALIDATE_SECRET: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(32).optional(),
  ),
  ADMIN_SECRET: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(32).optional(),
  ),
  GOOGLE_CLIENT_EMAIL: optionalValue,
  GOOGLE_PRIVATE_KEY: optionalValue,
  SEARCH_CONSOLE_PROPERTY: optionalValue,
  /** Verificacion publica de propiedad, distinta de las credenciales de medicion. */
  GOOGLE_SITE_VERIFICATION: optionalValue,
  /** Codigo publico de Bing Webmaster Tools. */
  BING_SITE_VERIFICATION: optionalValue,
  /** URL del monitor, sin /api. */
  BOTS_MONITOR_URL: optionalValue,
  /** Clave compartida de servidor, nunca publica. */
  BOTS_SHARED_KEY: optionalValue,
  /** Identidad estable de esta aplicacion en el monitor. */
  BOT_NAME: z.string().min(1).default("origen"),
  INDEXING_ENABLED: z.enum(["true", "false"]).default("false"),
  VERCEL_ENV: optionalValue,
});

/** Configuracion validada; los secretos no se exportan a componentes cliente. */
export const env = envSchema.parse(process.env);

/** Exige un secreto solo cuando se utiliza la integracion correspondiente. */
export function requireEnv(
  name:
    | "FIREBASE_PROJECT_ID"
    | "FIREBASE_CLIENT_EMAIL"
    | "FIREBASE_PRIVATE_KEY"
    | "GEMINI_API_KEY",
): string {
  const value = env[name];
  if (!value) throw new Error(`Falta configurar ${name}`);
  return value;
}
