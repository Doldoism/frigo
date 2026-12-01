import { i18n } from "../i18n"
import { FullSlug, getFileExtension, joinSegments, pathToRoot, simplifySlug } from "../util/path"
import { CSSResourceToStyleElement, JSResourceToScriptElement } from "../util/resources"
import { googleFontHref, googleFontSubsetHref } from "../util/theme"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { unescapeHTML } from "../util/escape"
import { realDate } from "../util/dates"

export default (() => {
  const Head: QuartzComponent = ({
    cfg,
    fileData,
    externalResources,
    ctx,
  }: QuartzComponentProps) => {
    const titleSuffix = cfg.pageTitleSuffix ?? ""
    const title =
      (fileData.frontmatter?.title ?? i18n(cfg.locale).propertyDefaults.title) + titleSuffix
    const description =
      fileData.frontmatter?.socialDescription ??
      fileData.frontmatter?.description ??
      unescapeHTML(fileData.description?.trim() ?? i18n(cfg.locale).propertyDefaults.description)

    const { css, js, additionalHead } = externalResources

    const url = new URL(`https://${cfg.baseUrl ?? "example.com"}`)
    const path = url.pathname as FullSlug
    const baseDir = fileData.slug === "404" ? path : pathToRoot(fileData.slug!)
    const iconPath = joinSegments(baseDir, "static/icon.png")

    // The page's public URL, as the sitemap lists it: `folder/` for `folder/index`,
    // no `index` for the home page, encoded.
    const isNotFound = fileData.slug === "404"
    const pageUrl = isNotFound
      ? url.toString()
      : joinSegments(url.toString(), encodeURI(simplifySlug(fileData.slug!)))
    // Notes (not the home page, folder or tag pages) are articles.
    const isArticle =
      !isNotFound &&
      fileData.relativePath !== undefined &&
      fileData.slug !== "index" &&
      !fileData.slug!.endsWith("/index") &&
      !fileData.slug!.startsWith("tags/")
    // Real dates only: a date no source gave is the build time (see util/dates), and an
    // invalid `published:` gives none.
    const published = isArticle ? realDate(fileData, "published")?.toISOString() : undefined
    const modified = isArticle ? realDate(fileData, "modified")?.toISOString() : undefined

    const usesCustomOgImage = ctx.cfg.plugins.emitters.some((e) => e.name === "CustomOgImages")
    const ogImageDefaultPath = `https://${cfg.baseUrl}/static/og-image.png`

    const coreStylesheet = css[0]?.content
    const coreScript = js.find(
      (r) => r.loadTime === "beforeDOMReady" && r.contentType === "external",
    )

    return (
      <head>
        <title>{title}</title>
        <meta charSet="utf-8" />
        {coreStylesheet && <link rel="preload" href={coreStylesheet} as="style" />}
        {coreScript && coreScript.contentType === "external" && (
          <link rel="preload" href={coreScript.src} as="script" />
        )}
        {cfg.theme.cdnCaching && cfg.theme.fontOrigin === "googleFonts" && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            {/* Font files are fetched with CORS, so only a CORS connection is reused. */}
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link rel="stylesheet" href={googleFontHref(cfg.theme)} />
            {cfg.theme.typography.title && (
              <link rel="stylesheet" href={googleFontSubsetHref(cfg.theme, cfg.pageTitle)} />
            )}
          </>
        )}
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />

        <meta property="og:site_name" content={cfg.pageTitle} />
        <meta property="og:title" content={title} />
        <meta property="og:type" content={isArticle ? "article" : "website"} />
        {published && <meta property="article:published_time" content={published} />}
        {modified && <meta property="article:modified_time" content={modified} />}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta property="og:description" content={description} />
        <meta property="og:image:alt" content={description} />

        {!usesCustomOgImage && (
          <>
            <meta property="og:image" content={ogImageDefaultPath} />
            <meta property="og:image:url" content={ogImageDefaultPath} />
            <meta name="twitter:image" content={ogImageDefaultPath} />
            <meta
              property="og:image:type"
              content={`image/${getFileExtension(ogImageDefaultPath) ?? "png"}`}
            />
          </>
        )}

        {cfg.baseUrl && (
          <>
            <meta property="twitter:domain" content={cfg.baseUrl}></meta>
            <meta property="og:url" content={pageUrl}></meta>
            <meta property="twitter:url" content={pageUrl}></meta>
            {!isNotFound && <link rel="canonical" href={pageUrl} />}
          </>
        )}

        <link rel="icon" type="image/png" href={`${iconPath}?v=3`} />
        <link rel="shortcut icon" type="image/png" href={`${iconPath}?v=3`} />
        <meta name="description" content={description} />
        <meta name="generator" content="Quartz" />

        {css.map((resource) => CSSResourceToStyleElement(resource, true))}
        {js
          .filter((resource) => resource.loadTime === "beforeDOMReady")
          .map((res) => JSResourceToScriptElement(res, true))}
        {additionalHead.map((resource) => {
          if (typeof resource === "function") {
            return resource(fileData)
          } else {
            return resource
          }
        })}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (() => {
                let lastY = 0;
                const isMobile = () => window.innerWidth <= 800;
                const header = () => document.querySelector(".sidebar.left");
                const drawer = () => document.querySelector(".explorer");
                const drawerOpen = () => {
                  const el = drawer();
                  return !!el && !el.classList.contains("collapsed");
                };
                const onScroll = () => {
                  if (!isMobile() || drawerOpen()) return;
                  const el = header();
                  if (!el) return;
                  const y = window.scrollY;
                  if (y <= 8) el.classList.remove("fr-header-hidden");
                  else if (y > lastY + 4) el.classList.add("fr-header-hidden");
                  else if (y < lastY - 4) el.classList.remove("fr-header-hidden");
                  lastY = y;
                };
                window.addEventListener("scroll", onScroll, { passive: true });

                let startX = 0;
                let startY = 0;
                let lastTouchY = 0;
                let horizontal = false;
                document.addEventListener("touchstart", (event) => {
                  if (!isMobile() || event.touches.length !== 1) return;
                  const touch = event.touches[0];
                  startX = touch.clientX;
                  startY = touch.clientY;
                  lastTouchY = touch.clientY;
                  horizontal = false;
                }, { passive: true });
                document.addEventListener("touchmove", (event) => {
                  if (!isMobile() || event.touches.length !== 1) return;
                  if (document.body.classList.contains("fr-guide-open")) return;

                  const touch = event.touches[0];
                  const dx = touch.clientX - startX;
                  const dy = touch.clientY - startY;

                  if (drawerOpen()) {
                    if (!horizontal && dx < -55 && Math.abs(dx) > Math.abs(dy) * 1.6) {
                      const el = drawer();
                      if (el) el.classList.add("collapsed");
                      horizontal = true;
                    }
                    return;
                  }

                  if (!horizontal && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6) {
                    if (dx > 0) {
                      const el = drawer();
                      if (el) el.classList.remove("collapsed");
                      horizontal = true;
                      return;
                    }
                  }
                  if (horizontal) return;

                  const delta = touch.clientY - lastTouchY;
                  if (Math.abs(delta) > 5) {
                    const el = header();
                    if (el) {
                      if (delta > 0) el.classList.remove("fr-header-hidden");
                      else el.classList.add("fr-header-hidden");
                    }
                    lastTouchY = touch.clientY;
                  }
                }, { passive: true });

                document.addEventListener("nav", () => {
                  lastY = window.scrollY;
                  header()?.classList.remove("fr-header-hidden");
                });
              })();
            `,
          }}
        />
        <script src={joinSegments(baseDir, "static/fr-custom.js") + "?v=10"} defer />
      </head>
    )
  }

  return Head
}) satisfies QuartzComponentConstructor
