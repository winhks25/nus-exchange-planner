import assert from "node:assert/strict";
import config from "../../next.config.ts";

const [rewrite] = config.rewrites();
assert.equal(rewrite.source, "/api/v1/:path*");
assert.equal(rewrite.destination, "https://nus-exchange-planner-api.vercel.app/api/v1/:path*");
const [redirect] = config.redirects();
assert.equal(redirect.has[0].value, "nus-exchange-planner-web.vercel.app");
assert.equal(redirect.destination, "https://nus-exchange-planner.vercel.app/:path*");
assert.equal(redirect.permanent, true);
console.log("Deployment routing checks passed");
