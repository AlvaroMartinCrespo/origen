import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { siteConfig } from "@/config/site";

/** Firma editorial compacta; no inventa retratos ni perfiles personales. */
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
        <Link className="author-name" href={author.path} rel="author">
          {author.name}
        </Link>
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
