const PAGES = ["dashboard.stripe.com", "dash.cloudflare.com"], TOOLS = ["tabs_context_mcp", "tabs_create_mcp", "tabs_close_mcp", "navigate", "computer", "find", "read_page", "form_input", "browser_batch"];
const no = (why) => { process.stderr.write(why); process.exit(2); };
const isPage = (url) => {
  if (url === "back" || url === "forward") return true;
  const { protocol, hostname, port, username } = new URL(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`);
  return protocol === "https:" && PAGES.includes(hostname) && !port && !username;
};
function look(name, input) {
  if (!TOOLS.includes(name)) no(`Moonlight's agent doesn't use ${name} in Chrome.`);
  if (name === "navigate" && !isPage(input.url)) no("Moonlight's agent opens only Stripe's and Cloudflare's dashboards in Chrome.");
  if (name === "browser_batch") for (const step of input.actions) look(step.name.replace(/^mcp__claude-in-chrome__/, ""), step.input);
}

try {
  let said = "";
  for await (const part of process.stdin) said += part;
  const { tool_name: name, tool_input: input } = JSON.parse(said);
  look(name.replace(/^mcp__claude-in-chrome__/, ""), input);
} catch { no("Moonlight couldn't check that step."); }
