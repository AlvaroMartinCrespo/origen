import Link from "next/link";
import { LockKeyhole, LogOut } from "lucide-react";
import { isAdmin } from "@/lib/admin-auth";
import { env } from "@/lib/env";
import { getAdminDashboard } from "@/modules/publishing";
import { pageMetadata } from "@/modules/seo";
import { pipelineConfig } from "@/config/pipeline";
import { CreatePublicationButton } from "@/components/create-publication-button";
import { createPublication, login, logout } from "./actions";

/** Presupuesto del segmento para completar una generacion manual en Vercel. */
export const maxDuration = 120;

/** Mensajes publicos de resultado, sin errores internos ni secretos. */
const creationMessages: Record<string, string> = {
  invalid: "Revisa el titulo y el tema.",
  duplicate: "Ya existe un trabajo con ese titulo.",
  deferred: "Cuota de IA alcanzada. El trabajo queda pendiente.",
  pending: "El trabajo queda pendiente. Consulta su estado en la cola.",
  failed:
    "No se pudo completar la publicacion. Consulta la cola antes de reintentar.",
};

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
  const creation = (await searchParams).creation;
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
        <label htmlFor="publication-title">Titulo</label>
        <input
          id="publication-title"
          name="title"
          required
          minLength={12}
          maxLength={200}
        />
        <label htmlFor="publication-topic">Tema</label>
        <select id="publication-topic" name="topic" required>
          {pipelineConfig.topics.map((topic) => (
            <option key={topic.slug} value={topic.slug}>
              {topic.name}
            </option>
          ))}
        </select>
        <CreatePublicationButton />
        {creation && creationMessages[creation] && (
          <p role="status">{creationMessages[creation]}</p>
        )}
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
