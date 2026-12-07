import { NextRequest, NextResponse } from "next/server";
import { buildCurlHomeBody } from "./lib/curlPlainText";

function isCurlUserAgent(userAgent: string | null): boolean {
  return userAgent?.toLowerCase().includes("curl") ?? false;
}

export async function proxy(request: NextRequest) {
  if (!isCurlUserAgent(request.headers.get("user-agent"))) {
    return NextResponse.next();
  }

  const body = await buildCurlHomeBody(process.env.API_BASEURL ?? "");

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export const config = {
  matcher: ["/"],
};
