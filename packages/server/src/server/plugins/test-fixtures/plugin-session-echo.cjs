process.on("message", (message) => {
  if (message?.type !== "agentlink_frame") return;
  process.send?.(message);
});
