import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { siteConfig } from "@/config/site";

/** Firma editorial compacta: el nombre enlaza a la pagina personal del autor y despues van sus redes. */
export function AuthorSignature() {
  const author = siteConfig.author;
  return (
    <footer className="author-signature" aria-label="Firma del articulo">
      {author.image ? (
        <Image
          className="author-portrait"
          src={author.image}
          alt={author.name}
          width={64}
          height={64}
          sizes="64px"
        />
      ) : (
        <span className="author-portrait author-initials" aria-hidden="true">
          AMC
        </span>
      )}
      <div className="author-details">
        <p className="author-label">Por</p>
        <p className="author-name">
          <a
            href={author.profileUrl}
            target="_blank"
            rel="author noopener noreferrer"
            aria-label={`${author.name} (se abre en una pestaña nueva)`}
          >
            {author.name}
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </p>
        {author.social.length > 0 && (
          <nav className="author-social" aria-label={`Redes de ${author.name}`}>
            {author.social.map((profile) => (
              <a
                key={profile.url}
                href={profile.url}
                target="_blank"
                rel="me noopener noreferrer"
              >
                {profile.name}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            ))}
          </nav>
        )}
      </div>
    </footer>
  );
}
