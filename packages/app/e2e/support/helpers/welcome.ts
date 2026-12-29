import { expect, type Page } from "../fixtures";

function steps(page: Page, method: "npm" | "docker" | "desktop") {
  return page.getByTestId(`welcome-install-steps-${method}`);
}

export async function expectInstallSteps(
  page: Page,
  method: "npm" | "docker" | "desktop",
  texts: string[],
): Promise<void> {
  for (const text of texts) {
    await expect(steps(page, method).getByText(text, { exact: true })).toBeVisible();
  }
}

/** Clicks a link that leaves the app and returns where it went, without reaching the network. */
export async function followExternalLink(page: Page, name: string | RegExp): Promise<string> {
  await page
    .context()
    .route("https://github.com/ngnearSINE/AgentLink/**", (route) =>
      route.fulfill({ status: 200, contentType: "text/html", body: "<title>AgentLink</title>" }),
    );
  const popup = page.waitForEvent("popup");
  await page.getByRole("link", { name }).click();
  const opened = await popup;
  const url = opened.url();
  await opened.close();
  return url;
}

export async function expectConnectButtons(page: Page, names: string[]): Promise<void> {
  for (const name of names) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
}

export async function openConnection(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name, exact: true }).click();
}

/** Dismisses the open connection form, back to Welcome. */
export async function closeConnection(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
