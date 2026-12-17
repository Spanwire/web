// Reading a text/event-stream in tests: the whole event blocks a buffer holds, and the part still arriving.

/** Splits `buffer` at blank lines into the whole event blocks, and the rest that is still incomplete. */
export function eventBlocks(buffer: string): { blocks: string[]; rest: string } {
  const parts = buffer.split("\n\n");
  return { blocks: parts.slice(0, -1), rest: parts.at(-1)! };
}

/** The data of a block if it is the named event, else undefined. */
export function eventData(block: string, event: string): string | undefined {
  return block.startsWith(`event: ${event}\ndata: `) ? block.slice(`event: ${event}\ndata: `.length) : undefined;
}

/** The events named `event` on a stream, in order: `next` gives the first not yet taken that `until` accepts, reading on as long as it takes. */
export function eventsOf<T>(reader: ReadableStreamDefaultReader<Uint8Array>, event: string) {
  const decoder = new TextDecoder();
  let buffer = "";
  let queued: T[] = [];
  const take = (until: (value: T) => boolean): T | undefined => {
    const at = queued.findIndex(until);
    const found = queued[at];
    queued = at < 0 ? [] : queued.slice(at + 1);
    return found;
  };
  return async (until: (value: T) => boolean): Promise<T> => {
    let found = take(until);
    while (found === undefined) {
      const { value, done } = await reader.read();
      if (done) {
        throw new Error("the stream ended");
      }
      const { blocks, rest } = eventBlocks(buffer + decoder.decode(value, { stream: true }));
      buffer = rest;
      queued.push(...blocks.map(b => eventData(b, event)).flatMap(d => (d === undefined ? [] : [JSON.parse(d) as T])));
      found = take(until);
    }
    return found;
  };
}
