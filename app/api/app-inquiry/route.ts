import { NextResponse } from "next/server";
import { z } from "zod";

const inquirySchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(120),
  idea: z.string().trim().min(1).max(1200),
  budget: z.string().trim().min(1).max(80),
  website: z.string().max(0).optional(),
});

export async function POST(request: Request) {
  const parsed = inquirySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Please check all required fields." }, { status: 400 });
  }

  const backend = process.env.NEXT_PUBLIC_BACKEND_URL;
  if (!backend) {
    return NextResponse.json({ message: "The contact service is unavailable." }, { status: 503 });
  }

  try {
    const forwardedFor = request.headers.get("x-forwarded-for");
    const response = await fetch(`${backend}/app-inquiry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}),
      },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) {
      return NextResponse.json(
        { message: response.status === 429 ? "Too many requests. Please try again later." : "We couldn't send your inquiry. Please try again." },
        { status: response.status === 429 ? 429 : 502 },
      );
    }
    return NextResponse.json({ message: "Your inquiry has been sent." });
  } catch {
    return NextResponse.json({ message: "We couldn't send your inquiry. Please try again." }, { status: 503 });
  }
}
