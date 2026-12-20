// The app's bridge to this machine's station doors, for tests: every request is answered with `frame`, or fails with it when it is an Error,
// and recorded in `asked`.
import type { Bridge } from "@/app/sessions/[station]/[session]/local-source";

/** What went to which station's door. */
export type Asked = { station: string; action: string; args: Record<string, unknown> };

/** A bridge whose doors answer every request with `frame`; `asked` records what went to which station. */
export function fakeDoor(frame: unknown) {
  const asked: Asked[] = [];
  const bridge: Bridge = {
    stations: () => ({}),
    request: async (station, action, args) => {
      asked.push({ station, action, args });
      if (frame instanceof Error) {
        throw frame;
      }
      return frame as Awaited<ReturnType<Bridge["request"]>>;
    },
    listen: () => () => undefined,
  };
  return { bridge, asked };
}
