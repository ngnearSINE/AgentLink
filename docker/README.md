# AgentLink Docker Image

This directory contains the official AgentLink daemon image.

The image runs the daemon headless and serves the bundled web UI from the same HTTP origin. Start it, then open the daemon URL in a browser.

```bash
docker run -d --name agentlink \
  -p 6797:6797 \
  -e AGENTLINK_PASSWORD=change-me \
  -v "$PWD/agentlink-home:/home/agentlink" \
  -v "$PWD:/workspace" \
  ghcr.io/ngnearsine/agentlink:latest
```

Then open `http://localhost:6797`.

The base image does not bundle agent CLIs. Extend it with the agents you use:

```Dockerfile
FROM ghcr.io/ngnearsine/agentlink:latest

USER root
RUN npm install -g @openai/codex @anthropic-ai/claude-code
```

See the [Docker documentation](https://agentlink.ngnear.dev/docs/server/docker) for Compose, reverse proxy, security, agent authentication, and troubleshooting notes.

## Building locally and publishing

```bash
docker build -f docker/base/Dockerfile -t agentlink:local .

# Assert the source tree version while building:
docker build --build-arg AGENTLINK_VERSION=0.1.102 -t agentlink:0.1.102 -f docker/base/Dockerfile .
```

The Docker workflow runs non-publishing checks on `main`. Stable `vX.Y.Z` tags publish both the version tag and `latest`. Beta tags publish only the exact prerelease tag and leave `latest` unchanged.

To replace a Docker image in place without triggering desktop, APK, or EAS rebuilds from a `v*` tag push, dispatch the workflow manually from a ref whose `package.json` version matches `agentlink_version` (`docker/base/Dockerfile` enforces an exact match):

```bash
gh workflow run docker.yml --ref vX.Y.Z-beta.N -f agentlink_version=X.Y.Z-beta.N -f publish=true
```

Manual publishes require an explicit `agentlink_version` and build from the checked-out source tree. For prerelease versions, the workflow publishes only that exact prerelease tag.

The published image is multi-arch (`linux/amd64` and `linux/arm64`). The Dockerfile builds workspace JavaScript once on the build host, then installs and traces the daemon closure per target architecture so native packages (`node-pty`, the sherpa speech runtime) match the image architecture. The runtime stage runs no `npm` command and never contacts the registry.
