import { GET as runDaily } from "../daily/route";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

/** Segunda oportunidad diaria: comparte reserva y no duplica publicaciones. */
export async function GET(request: Request) {
  return runDaily(request);
}
