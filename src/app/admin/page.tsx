import Link from "next/link";
import { LockKeyhole, LogOut } from "lucide-react";
import { isAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getAdminDashboard } from "@/modules/publishing";
import { pageMetadata } from "@/modules/seo";
import { CreatePublicationButton } from "@/components/create-publication-button";
import { CreationResultLogger } from "@/components/creation-result-logger";
import { createPublication, login, logout, publishPage } from "./actions";

/** Presupuesto del segmento para completar una generacion manual en Vercel. */
export const maxDuration = 120;

/** Mensajes publicos de resultado, sin errores internos ni secretos. */
const creationMessages: Record<string, string> = {
  deferred: "Cuota de IA alcanzada. El trabajo queda pendiente.",
  pending: "El trabajo queda pendiente. Consulta su estado en la cola.",
  failed:
    "No se pudo completar la publicacion. Consulta la cola antes de reintentar.",
};

/** Fases que pueden fallar; la URL solo admite estos nombres. */
const stepLabels: Record<string, string> = {
  queue: "la preparacion de la solicitud",
  discovery: "la preparacion de la solicitud",
  generation: "la generacion con IA",
  publication: "la publicacion",
};

/** Mensaje publico segun resultado y fase, sin errores internos ni secretos. */
function creationMessage(creation?: string, step?: string): string | null {
  if (!creation || !Object.hasOwn(creationMessages, creation)) return null;
  const label =
    step && Object.hasOwn(stepLabels, step) ? stepLabels[step] : undefined;
  if (!label) return creationMessages[creation];
  if (creation === "failed")
    return `No se pudo completar la publicacion durante ${label}. Consulta los registros del servidor y la cola antes de reintentar.`;
  if (creation === "pending" && step === "generation")
    return "La generacion con IA fallo y se reintentara. El motivo esta en la cola y en los registros del servidor.";
  return creationMessages[creation];
}

export const metadata = pageMetadata(
  "Administracion",
  "Acceso privado al panel de Origen para revisar articulos, gestionar la cola de generacion y consultar el estado editorial y las metricas del sitio.",
  "/admin",
  false,
);

/** Panel privado; nunca ejecuta consultas privilegiadas antes de autenticar. */
export default async function AdminPage({
  searchParams,
}: {
  /** Estado del acceso y resultado de creacion. */ searchParams: Promise<{
    error?: string;
    creation?: string;
    step?: string;
  }>;
}) {
  if (!(await isAdmin()))
    return (
      <section className="login-panel page-heading">
        <h1>Administracion</h1>
        <p className="eyebrow">
          <LockKeyhole size={14} /> Acceso privado
        </p>
        {!env.ADMIN_SECRET ? (
          <p>Administracion no configurada.</p>
        ) : (
          <form action={login}>
            <label htmlFor="secret">Clave de administracion</label>
            <input
              id="secret"
              name="secret"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
            />
            <button className="action-button" type="submit">
              <LockKeyhole size={16} /> Acceder
            </button>
            {(await searchParams).error && (
              <p role="alert">No se pudo iniciar sesion.</p>
            )}
          </form>
        )}
      </section>
    );
  const dashboard = await getAdminDashboard();
  const { creation, step } = await searchParams;
  const message = creationMessage(creation, step);
  return (
    <section className="admin-panel">
      <header className="section-heading">
        <h1>Administracion</h1>
        <form action={logout}>
          <button
            className="icon-button"
            title="Cerrar sesion"
            aria-label="Cerrar sesion"
          >
            <LogOut size={20} />
          </button>
        </form>
      </header>
      <form action={createPublication} className="manual-publication">
        <h2>Nueva publicacion</h2>
        <CreatePublicationButton />
        {message && <p role="status">{message}</p>}
        <CreationResultLogger creation={creation} step={step} />
      </form>
      <dl className="stats-strip">
        <div>
          <dt>Intentos IA · 24 h</dt>
          <dd>{dashboard.usage.length}</dd>
        </div>
        <div>
          <dt>Tokens · 24 h</dt>
          <dd>
            {dashboard.usage.reduce(
              (sum, usage) => sum + usage.input_tokens + usage.output_tokens,
              0,
            )}
          </dd>
        </div>
        <div>
          <dt>Impresiones · 7 dias</dt>
          <dd>
            {dashboard.metrics.reduce(
              (sum, metric) => sum + metric.impressions,
              0,
            )}
          </dd>
        </div>
        <div>
          <dt>Clics · 7 dias</dt>
          <dd>
            {dashboard.metrics.reduce((sum, metric) => sum + metric.clicks, 0)}
          </dd>
        </div>
      </dl>
      <h2>Paginas recientes</h2>
      <div className="table-scroll">
        <table>
          <caption>Ultimas 100 paginas</caption>
          <thead>
            <tr>
              <th>Titulo</th>
              <th>Estado</th>
              <th>Calidad</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {dashboard.pages.map((page) => (
              <tr key={page.id}>
                <td>
                  <Link href={`/admin/${page.id}`}>{page.title}</Link>
                </td>
                <td>{page.status}</td>
                <td>{page.quality_score}/100</td>
                <td>
                  {(page.status === "scheduled" || page.status === "review") && (
                    <form action={publishPage}>
                      <input type="hidden" name="id" value={page.id} />
                      <button className="secondary-button" type="submit">Publicar ahora</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Cola reciente</h2>
      <div className="table-scroll">
        <table>
          <caption>Ultimos 30 trabajos</caption>
          <thead>
            <tr>
              <th>Trabajo</th>
              <th>Estado</th>
              <th>Intentos</th>
              <th>Error</th>
            </tr>
          </thead>
          <tbody>
            {dashboard.jobs.map((job) => (
              <tr key={job.id}>
                <td>{job.id.slice(0, 8)}</td>
                <td>{job.status}</td>
                <td>{job.attempts}</td>
                <td>{job.error_message ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
