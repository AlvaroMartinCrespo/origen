import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Check, Archive } from "lucide-react";
import { getReviewPage } from "@/modules/publishing";
import { approvePage, archivePage } from "../actions";

export const metadata = {
  title: "Revision editorial",
  description:
    "Revision privada de contenido, fuentes y controles de calidad de Origen.",
  alternates: { canonical: null },
  robots: { index: false, follow: false },
};

/** Vista privada del texto, fuentes y controles antes de la aprobacion humana. */
export default async function ReviewPage({
  params,
  searchParams,
}: {
  /** Identificador privado. */ params: Promise<{ id: string }>;
  /** Resultado de una aprobacion. */ searchParams: Promise<{ error?: string }>;
}) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const page = await getReviewPage(id.data);
  if (!page) notFound();
  return (
    <article className="article-body">
      <header className="page-heading">
        <Link href="/admin">Administracion</Link>
        <h1>{page.content.title}</h1>
        <p>
          Estado: {page.status} · URL: /{page.slug}
        </p>
      </header>
      <section>
        <h2>Controles</h2>
        <ul>
          {page.quality_checks.map((check) => (
            <li key={check.check}>
              <strong>
                {check.passed ? "Correcto" : "Revisar"}: {check.check}
              </strong>{" "}
              · {check.details}
            </li>
          ))}
        </ul>
      </section>
      <p className="answer-summary">{page.content.answerSummary}</p>
      {page.content.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((text, index) => (
            <p key={index}>{text}</p>
          ))}
          <ul>
            {section.sourceUrls.map((url) => (
              <li key={url}>
                <a href={url} rel="noopener noreferrer" target="_blank">
                  {url}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {page.content.faq.map((entry) => (
        <section key={entry.question}>
          <h3>{entry.question}</h3>
          <p>{entry.answer}</p>
        </section>
      ))}
      <section className="source-list">
        <h2>Fuentes</h2>
        <ul>
          {page.page_sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} rel="noopener noreferrer" target="_blank">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </section>
      {(await searchParams).error && (
        <p role="alert">
          No se pudo aprobar. Corrige los controles fallidos antes de programar
          la publicacion.
        </p>
      )}
      {page.status === "review" && (
        <form className="review-form" action={approvePage}>
          <input type="hidden" name="id" value={page.id} />
          <label htmlFor="reviewer">Responsable de la revision</label>
          <input
            name="reviewer"
            id="reviewer"
            required
            minLength={3}
            maxLength={100}
          />
          <button className="action-button">
            <Check size={18} /> Aprobar y programar
          </button>
        </form>
      )}
      {page.status !== "archived" && (
        <form className="review-form" action={archivePage}>
          <input type="hidden" name="id" value={page.id} />
          <button className="secondary-button">
            <Archive size={18} /> Archivar
          </button>
        </form>
      )}
    </article>
  );
}
