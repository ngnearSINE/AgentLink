import { expect, metroTest as test } from "../support/fixtures";
import { startupScenario } from "../support/helpers/startup-dsl";
import {
  closeConnection,
  expectConnectButtons,
  expectInstallSteps,
  followExternalLink,
  openConnection,
} from "../support/helpers/welcome";

const BROWSER_CONNECTIONS = ["Paste invite link", "Direct connection"];
const DESKTOP_CONNECTIONS = ["Paste invite link", "Direct connection", "Remote SSH"];

test("a new user in the browser installs AgentLink and connects", async ({ page }) => {
  const startup = await startupScenario(page).asNewUser().openRoot();
  await startup.expectsWelcomeScreen();

  await test.step("the desktop app is a download", async () => {
    await expectInstallSteps(page, "desktop", [
      "Install the app on your computer",
      "Open Settings",
      "Select your host",
      "Choose Connect a device",
    ]);
    await expectConnectButtons(page, BROWSER_CONNECTIONS);
    expect(await followExternalLink(page, "Download")).toBe(
      "https://github.com/ngnearSINE/AgentLink/releases",
    );
  });

  await test.step("each button opens its connection form", async () => {
    await openConnection(page, "Paste invite link");
    await expect(page.getByTestId("pair-link-input")).toBeVisible();
    await closeConnection(page);
    await openConnection(page, "Direct connection");
    await expect(page.getByTestId("direct-host-input")).toBeVisible();
    await closeConnection(page);
  });
});

test("the desktop app without its own daemon also offers Remote SSH", async ({ page }) => {
  const startup = await startupScenario(page).asNewUser().asDesktopClient().openRoot();
  await startup.expectsWelcomeScreen();

  await expectConnectButtons(page, DESKTOP_CONNECTIONS);
  await openConnection(page, "Remote SSH");
  await expect(page.getByTestId("remote-ssh-target-input")).toBeVisible();
});
