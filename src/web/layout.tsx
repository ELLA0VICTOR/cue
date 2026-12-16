import type { Child } from "hono/jsx";
import { content } from "./content.ts";

export function Layout({ children, origin, slug, title = content.title, practice = false }: {
  children: Child;
  origin: string;
  slug?: string;
  title?: string;
  practice?: boolean;
}) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>{title}</title>
        <meta name="description" content={content.description} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={content.headline.join(" ")} />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={`${origin}/og.png`} />
        <meta property="og:image:alt" content={`${content.headline.join(" ")} ${content.socialStep}`} />
        <meta property="og:url" content={`${origin}/`} />
        <link rel="canonical" href={`${origin}/`} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@500;700;800&family=Inter:wght@400;500;600;700&display=swap" />
        <link rel="stylesheet" href="/css/main.css" />
        {slug && <script defer src="https://app.merryshipmas.com/u.js" data-project={slug} />}
        <script type="module" src="/js/main.js" />
        {practice && <script type="module" src="/js/web-practice.js" />}
      </head>
      <body>{children}</body>
    </html>
  );
}
