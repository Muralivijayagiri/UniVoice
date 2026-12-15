import { auth } from "@/app/(auth)/auth";
import { UNIVERSITY_ROLES } from "@/lib/roles";
import { fetchLocalStudentRecords } from "@/lib/student-records/local-queries.server";

// Loopback and "unspecified" addresses that count as the local machine.
const LOCAL_DEV_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "0.0.0.0",
  "::",
  "[::]",
]);

/**
 * Reads the hostname the browser actually requested.
 *
 * `request.url` is not reliable for this: when the dev server binds to
 * `0.0.0.0` (`next dev -H 0.0.0.0`), Next builds `request.url` from the bind
 * address, so a request to `localhost:3000` arrives with a hostname of
 * `0.0.0.0`. The Host header keeps the address the client used.
 */
function requestHostname(request: Request): string {
  const host = request.headers.get("host")?.trim();
  if (host) {
    try {
      return new URL(`http://${host}`).hostname;
    } catch {
      // Malformed Host header; fall back to the parsed request URL.
    }
  }

  return new URL(request.url).hostname;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (
    process.env.NODE_ENV !== "development" ||
    !LOCAL_DEV_HOSTNAMES.has(requestHostname(request))
  ) {
    return Response.json({ error: "Not found." }, { status: 404 });
  }

  const session = await auth();
  if (!session?.user?.id || session.user.type !== "regular") {
    return Response.json(
      { error: "Sign in to view student records." },
      { status: 401 }
    );
  }

  const role = url.searchParams.get("role");
  if (!UNIVERSITY_ROLES.some((item) => item.id === role)) {
    return Response.json({ error: "Unknown department." }, { status: 400 });
  }

  try {
    const data = await fetchLocalStudentRecords(
      role as (typeof UNIVERSITY_ROLES)[number]["id"]
    );
    return Response.json(
      { data, error: null },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch {
    return Response.json(
      { data: null, error: "Local student records are unavailable." },
      { headers: { "Cache-Control": "no-store" }, status: 503 }
    );
  }
}
