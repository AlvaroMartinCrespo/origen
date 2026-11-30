"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useRef, useState } from "react";
import { loadAdminJobs, loadAdminPages, publishPage } from "@/app/admin/actions";
import type { AdminBatch, AdminCursor, AdminJobRow, AdminPageRow } from "@/modules/publishing/admin";

/** Cada tabla mantiene su propio cursor. Un fallo no borra las filas ya visibles. */
function useAdminList<T extends { id: string }>(
  initial: AdminBatch<T>,
  load: (cursor: AdminCursor) => Promise<AdminBatch<T>>,
) {
  const [rows, setRows] = useState(initial.rows);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const inFlight = useRef(false);

  async function showMore() {
    if (!cursor || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setError(false);
    try {
      const batch = await load(cursor);
      setRows((previous) => {
        const known = new Set(previous.map((row) => row.id));
        return [...previous, ...batch.rows.filter((row) => !known.has(row.id))];
      });
      setCursor(batch.nextCursor);
    } catch {
      setError(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  return { rows, hasMore: Boolean(cursor), loading, error, showMore };
}

function ListControls({ count, hasMore, loading, error, showMore, label, tableId }: {
  count: number;
  hasMore: boolean;
  loading: boolean;
  error: boolean;
  showMore: () => void;
  label: string;
  tableId: string;
}) {
  return (
    <>
      <div className="admin-list-controls">
        {hasMore && (
          <button type="button" className="secondary-button" onClick={showMore}
            disabled={loading} aria-busy={loading} aria-controls={tableId}
            aria-label={`Mostrar más ${label}`}>
            {loading ? "Cargando..." : "Mostrar más"}
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        )}
        <p className="admin-list-count" aria-live="polite">{count} {label}</p>
      </div>
      {error && <p role="alert">No se pudieron cargar más registros. Vuelve a intentarlo.</p>}
    </>
  );
}

export function AdminPagesList({ initial }: { initial: AdminBatch<AdminPageRow> }) {
  const list = useAdminList(initial, loadAdminPages);
  return (
    <section aria-labelledby="recent-pages-heading">
      <h2 id="recent-pages-heading">Páginas recientes</h2>
      <div className="table-scroll">
        <table id="recent-pages">
          <caption>Publicaciones por última actualización</caption>
          <thead><tr><th>Título</th><th>Estado</th><th>Calidad</th><th>Acciones</th></tr></thead>
          <tbody>
            {list.rows.map((page) => (
              <tr key={page.id}>
                <td><Link href={`/admin/${page.id}`}>{page.title}</Link></td>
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
            {!list.rows.length && <tr><td colSpan={4}>Todavía no hay publicaciones.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListControls {...list} count={list.rows.length} label="páginas" tableId="recent-pages" />
    </section>
  );
}

export function AdminJobsList({ initial }: { initial: AdminBatch<AdminJobRow> }) {
  const list = useAdminList(initial, loadAdminJobs);
  return (
    <section aria-labelledby="recent-jobs-heading">
      <h2 id="recent-jobs-heading">Cola reciente</h2>
      <div className="table-scroll">
        <table id="recent-jobs">
          <caption>Trabajos por fecha de creación</caption>
          <thead><tr><th>Trabajo</th><th>Estado</th><th>Intentos</th><th>Error</th></tr></thead>
          <tbody>
            {list.rows.map((job) => (
              <tr key={job.id}>
                <td>{job.id.slice(0, 8)}</td>
                <td>{job.status}</td>
                <td>{job.attempts}</td>
                <td>{job.error_message ?? "—"}</td>
              </tr>
            ))}
            {!list.rows.length && <tr><td colSpan={4}>Todavía no hay trabajos.</td></tr>}
          </tbody>
        </table>
      </div>
      <ListControls {...list} count={list.rows.length} label="trabajos" tableId="recent-jobs" />
    </section>
  );
}
