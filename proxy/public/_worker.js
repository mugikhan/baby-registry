import { isAdminPath } from "./admin-path.js";

export default {
  /**
   * @param {Request} request
   * @param {{ WORKER: { fetch(request: Request): Promise<Response> } }} env
   * @returns {Promise<Response>}
   */
  async fetch(request, env) {
    if (isAdminPath(new URL(request.url).pathname)) {
      return new Response("Not found", { status: 404 });
    }
    return env.WORKER.fetch(request);
  },
};
