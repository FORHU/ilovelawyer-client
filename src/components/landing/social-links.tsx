import { SOCIAL_LINKS } from "@/lib/marketing/social";

/** ilovelawyer's social profiles as a row of icon links, opened in a new tab. They take the
 * footer's text colour; `className` places the row. */
export function SocialLinks({ className = "" }: { className?: string }) {
  return (
    <ul role="list" className={`m-0 flex list-none items-center gap-1 p-0 ${className}`}>
      {SOCIAL_LINKS.map(({ name, href, icon }) => (
        <li key={name}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={name}
            title={name}
            className="inline-flex size-10 items-center justify-center rounded-full opacity-75 transition-opacity duration-160 hover:opacity-100"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] fill-current">
              <path d={icon} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
