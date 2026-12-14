import "dotenv/config";
import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import type { Register } from "@tanstack/react-router";
import type { RequestHandler } from "@tanstack/react-start/server";
import { boot } from "./server/boot";

const handle = createStartHandler(defaultStreamHandler);

export type ServerEntry = { fetch: RequestHandler<Register> };

export default createServerEntry({
  fetch(request, opts) {
    boot();
    return handle(request, opts);
  },
});
