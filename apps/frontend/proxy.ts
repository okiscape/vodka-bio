import { NextRequest, NextResponse } from "next/server";

function isCurlUserAgent(userAgent: string | null): boolean {
  return userAgent?.toLowerCase().includes("curl") ?? false;
}

export function proxy(request: NextRequest) {
  if (!isCurlUserAgent(request.headers.get("user-agent"))) {
    return NextResponse.next();
  }

  return new NextResponse("> kks: how dare you to looking at my beautiful website through curl?\n", {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

export const config = {
  matcher: ["/"],
};
