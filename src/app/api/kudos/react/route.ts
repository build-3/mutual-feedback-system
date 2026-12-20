import { NextResponse } from "next/server"

/**
 * Retired Google Chat callback for the old "Kudos ++" card button.
 *
 * The button was removed from the kudos card in ffccf96, and the Apps Script
 * proxy that would have forwarded clicks here was never deployed. The old POST
 * handler took the clicker's email from the unauthenticated request body and
 * wrote a kudos_boosts row as that person: its Chat JWT check was only logged,
 * and could not pass for real Chat tokens anyway. So anyone on the internet
 * could record boosts as any employee.
 *
 * POST now does nothing and reads no body. Boosts can still be recorded by a
 * signed-in user through /api/kudos/boost. If the button comes back, the
 * callback must reject any request without a verified Chat token or a
 * server-held proxy secret before it touches the database.
 *
 * The path stays exempt from the session middleware (src/middleware.ts) so the
 * Chat app's configured endpoint URL keeps answering instead of returning 401.
 */

export async function POST() {
  return NextResponse.json(
    { text: "Kudos ++ has been retired." },
    { status: 410 }
  )
}

// GET is used by Chat's health check and by us during diagnostic — keep it
// returning 200 so the configured HTTP endpoint URL doesn't look broken.
export async function GET() {
  return NextResponse.json({
    status: "ok",
    note: "The Kudos ++ button is retired; POST callbacks are refused.",
  })
}
