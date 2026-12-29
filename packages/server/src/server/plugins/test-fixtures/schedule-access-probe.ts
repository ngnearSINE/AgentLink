import type { PluginServerContext } from "@agentlink/plugin/server";

/**
 * Calls every `agentlink.schedules` method and reports each outcome. Runs unchanged in a test and
 * inside a server plugin, so every plugin context is held to the same calls. It deletes the
 * schedule it creates; when creating is refused it aims the rest at `scheduleId`.
 */
export async function probeScheduleAccess(
  agentlink: Pick<PluginServerContext["agentlink"], "schedules">,
  input: { scheduleId: string; agentId: string },
) {
  let { scheduleId } = input;
  async function outcome(call: () => Promise<unknown>): Promise<string> {
    try {
      await call();
      return "ok";
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }
  return {
    list: await outcome(() => agentlink.schedules.list()),
    create: await outcome(async () => {
      const created = await agentlink.schedules.create({
        prompt: "Probe",
        cadence: { type: "cron", expression: "0 0 1 1 *" },
        target: { type: "agent", agentId: input.agentId },
      });
      scheduleId = created.id;
    }),
    inspect: await outcome(() => agentlink.schedules.inspect(scheduleId)),
    logs: await outcome(() => agentlink.schedules.logs(scheduleId)),
    update: await outcome(() => agentlink.schedules.update(scheduleId, { name: "probed" })),
    pause: await outcome(() => agentlink.schedules.pause(scheduleId)),
    resume: await outcome(() => agentlink.schedules.resume(scheduleId)),
    runOnce: await outcome(() => agentlink.schedules.runOnce(scheduleId)),
    delete: await outcome(() => agentlink.schedules.delete(scheduleId)),
  };
}
