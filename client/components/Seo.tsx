import { Platform } from "react-native";

interface SeoProps {
  title: string;
  description?: string;
  ogImage?: string;
  ogType?: string;
  /** Keep the page out of search results. */
  noindex?: boolean;
}

/**
 * Web-only title and meta tags for the page on screen, through Expo Router's
 * `Head`. Renders nothing on native.
 *
 * `Head` works in the browser only: these tags never reach the server's HTML.
 * Each page's own title and description are in
 * `client/lib/pageSeo.ts`, which `RouteSeo` renders for every
 * page, so use this only for one that is known after the page loads.
 */
export function Seo({ title, description, ogImage, ogType = "website", noindex }: SeoProps) {
  if (Platform.OS !== "web") return null;
  const Head = require("expo-router/head").default;

  return (
    <Head>
      <title>{title}</title>
      {description && <meta name="description" content={description} />}
      {noindex && <meta name="robots" content="noindex" />}
      <meta property="og:title" content={title} />
      {description && <meta property="og:description" content={description} />}
      <meta property="og:type" content={ogType} />
      {ogImage && <meta property="og:image" content={ogImage} />}
      <meta name="twitter:card" content={ogImage ? "summary_large_image" : "summary"} />
      <meta name="twitter:title" content={title} />
      {description && <meta name="twitter:description" content={description} />}
      {ogImage && <meta name="twitter:image" content={ogImage} />}
    </Head>
  );
}
