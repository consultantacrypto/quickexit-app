import robots, { ROBOTS_OPENAI_AGENTS, robotsDisallowPaths } from "../app/robots";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}

const result = robots();
const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
const disallow = robotsDisallowPaths();

assert(disallow.includes("/api"), "bare /api is disallowed");
assert(disallow.includes("/dashboard"), "bare /dashboard is disallowed");
assert(disallow.includes("/hq-admin"), "bare /hq-admin is disallowed");
assert(disallow.includes("/auth"), "bare /auth is disallowed");
assert(disallow.includes("/negociere"), "bare /negociere is disallowed");
assert(disallow.includes("/editeaza-anunt"), "bare /editeaza-anunt is disallowed");
assert(disallow.includes("/trimite-oferta"), "bare /trimite-oferta is disallowed");
assert(disallow.includes("/ro/dashboard"), "localized RO dashboard is disallowed");
assert(disallow.includes("/en/hq-admin"), "localized EN hq-admin is disallowed");

function ruleFor(agent: string) {
  return rules.find((rule) => rule.userAgent === agent);
}

const star = ruleFor("*");
assert(star, "wildcard robots rule exists");
assert(star.allow === "/", "wildcard allows public pages");
assert(Array.isArray(star.disallow), "wildcard has disallow list");
for (const path of disallow) {
  assert(star.disallow?.includes(path), `wildcard disallows ${path}`);
}

for (const agent of ROBOTS_OPENAI_AGENTS) {
  const rule = ruleFor(agent);
  assert(rule, `${agent} has a dedicated robots block`);
  assert(rule.allow === "/", `${agent} still allows public pages`);
  assert(Array.isArray(rule.disallow), `${agent} dedicated block has Disallow`);
  for (const path of disallow) {
    assert(rule.disallow?.includes(path), `${agent} disallows ${path}`);
  }
}

console.log("OK robots");
