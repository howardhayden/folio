import { WorkerEntrypoint } from "cloudflare:workers";
import { LATTICE_TRANSFORMATION_CAPACITY_OBJECT_NAME } from "./capacityClient.js";
import { LATTICE_RELEASE_SMOKE_CONTROL_URL } from "./capacityPolicy.js";
import { resolveLatticeApiVisitor } from "./visitorCookie.js";

export { LatticeTransformationBudget } from "./capacityGate.js";
export { default } from "./worker.js";

// This named service binding is available to account-authorized Workers only.
// The public route still dispatches exclusively to the default export.
export class LatticeReleaseMaintenance extends WorkerEntrypoint {
  async fetch(request) {
    const status = code => new Response(null, { status: code, headers: { "Cache-Control": "no-store" } });
    if (request.url !== LATTICE_RELEASE_SMOKE_CONTROL_URL || request.method !== "POST" || request.body !== null) return status(404);
    const revision = request.headers.get("X-Lattice-Release");
    const run = request.headers.get("X-Lattice-Run");
    if (!/^[a-f0-9]{40}$/u.test(revision ?? "") || !/^[1-9]\d{0,15}$/u.test(run ?? "")) return status(400);
    try {
      const visitor = await resolveLatticeApiVisitor(request.headers, this.env.VISITOR_COOKIE_SECRET);
      if (!visitor) return status(403);
      const budget = this.env.LATTICE_TRANSFORMATION_BUDGET.getByName(LATTICE_TRANSFORMATION_CAPACITY_OBJECT_NAME);
      return status(await budget.enrollReleaseSmoke(visitor.visitorId, revision, Number(run)) ? 204 : 409);
    } catch {
      return status(403);
    }
  }
}
