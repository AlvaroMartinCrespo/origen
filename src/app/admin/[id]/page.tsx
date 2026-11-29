import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Check, Archive } from "lucide-react";
import { getReviewPage } from "@/modules/publishing";
import { publishPage, archivePage } from "../actions";

export const metadata = {
  title: "Gestion editorial",
  description:
    "Revision privada de contenido, fuentes y controles de calidad de Origen.",
  alternates: { canonical: null },
  robots: { index: false, follow: false },
};

/** Vista privada del texto, fuentes y controles y acciones de publicacion. */
export default async function ReviewPage({
  params,
  searchParams,
}: {
  /** Identificador privado. */ params: Promise<{ id: string }>;
  /** Resultado de una publicacion. */ searchParams: Promise<{ error?: string; creation?: string }>;
}) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const page = await getReviewPage(id.data);
  if (!page) notFound();
  const { error, creation } = await searchParams;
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
        <h2>Información editorial</h2>
        <p>Generado con IA · {page.last_reviewed_at ? `Revisión editorial: ${page.last_reviewed_at}` : "Sin revisión humana registrada"}</p>
        {!page.page_sources.length && (
          <p>Análisis de contexto generado con IA, sin verificación de noticias recientes ni fuentes verificadas.</p>
        )}
      </section>
      <section>
        <h2>Controles</h2>
        <ul>
          {page.quality_checks.map((check) => (
            <li key={check.check}>
              <strong>
                {check.passed ? "Correcto" : "Aviso"}: {check.check}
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
      {error && (
        <p role="alert">No se pudo publicar. Comprueba que el contenido y sus referencias son válidos.</p>
      )}
      {creation === "published" && page.status === "published" && (
        <p role="status">Publicación completada. <Link href={`/${page.slug}`}>Ver artículo</Link></p>
      )}
      {(page.status === "review" || page.status === "scheduled") && (
        <form className="review-form" action={publishPage}>
          <input type="hidden" name="id" value={page.id} />
          <button className="action-button" type="submit">
            <Check size={18} /> Publicar ahora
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
