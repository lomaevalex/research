/** Заголовки кэширования ответов сервера (RS-LOAD-008). Чистые функции. */

export const HTML_CACHE_CONTROL = "no-cache, no-store, must-revalidate";
export const ASSET_CACHE_CONTROL = "public, max-age=31536000, immutable";

/** Каталоги файлов сборки с хешем в имени. */
export const ASSET_PREFIXES = ["/assets/", "/_build/assets/"] as const;

/**
 * Cache-Control для ответа по пути и типу содержимого;
 * null — заголовок ответа не меняется (например, `/api/room` задаёт свой).
 */
export function cacheControlFor(pathname: string, contentType: string | null): string | null {
  if (ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return ASSET_CACHE_CONTROL;
  if ((contentType ?? "").toLowerCase().includes("text/html")) return HTML_CACHE_CONTROL;
  return null;
}

/** Возвращает ответ с нужным Cache-Control; тело и статус не меняются. */
export function withCacheControl(request: Request, response: Response): Response {
  const value = cacheControlFor(new URL(request.url).pathname, response.headers.get("content-type"));
  if (!value) return response;
  const headers = new Headers(response.headers);
  headers.set("cache-control", value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
