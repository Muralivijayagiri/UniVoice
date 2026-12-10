import { auth } from "@/app/(auth)/auth";
import { UNIVERSITY_ROLES } from "@/lib/roles";
import { fetchLocalStudentRecords } from "@/lib/student-records/local-queries.server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (
    process.env.NODE_ENV !== "development" ||
    !["localhost", "127.0.0.1"].includes(url.hostname)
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
