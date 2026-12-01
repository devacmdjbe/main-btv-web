const UPSTREAM = "https://www.brahminstv.com/api/youtube";

export async function onRequest({ request }) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
        allow: "GET"
      }
    });
  }

  const incoming = new URL(request.url);
  const upstream = new URL(UPSTREAM);

  // Forward only the parameters supported by the production YouTube endpoint.
  for (const key of ["type", "pageToken", "playlistId"]) {
    const value = incoming.searchParams.get(key);
    if (value !== null) upstream.searchParams.set(key, value);
  }

  try {
    const response = await fetch(upstream.toString(), {
      headers: { accept: "application/json" }
    });

    const headers = new Headers();
    headers.set("content-type", "application/json; charset=utf-8");
    headers.set(
      "cache-control",
      response.headers.get("cache-control") || "public, max-age=300, s-maxage=900"
    );
    headers.set("x-content-type-options", "nosniff");

    return new Response(response.body, {
      status: response.status,
      headers
    });
  } catch {
    return new Response(
      JSON.stringify({ error: "Unable to reach the Brahmins TV video service right now." }),
      {
        status: 502,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff"
        }
      }
    );
  }
}
