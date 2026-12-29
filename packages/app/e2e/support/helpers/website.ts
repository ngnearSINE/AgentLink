import type { BrowserContext } from "@playwright/test";

/**
 * Answers for the AgentLink website. It is another deployment that may be down or not
 * match this source, so a test checks only where its link leads.
 */
export async function answerForWebsite(context: BrowserContext): Promise<void> {
  await context.route("https://agentlink.ngnear.dev/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "" }),
  );
}
