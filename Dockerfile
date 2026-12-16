# syntax=docker/dockerfile:1
# Eclipse Arabic for Aiven Runtime. Set secrets only in the Runtime service settings.
FROM docker.io/library/node:24-bookworm-slim AS build
WORKDIR /app
COPY . ./
RUN npm ci --ignore-scripts --no-audit --no-fund
RUN npm run build

FROM docker.io/library/node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV DASHBOARD_BIND=0.0.0.0
ENV DASHBOARD_PORT=3000
ARG TARGETARCH

# Three things the OS has to provide:
#   fonts — the cards bring their own Latin and Cyrillic in assets/fonts, and fall back to these for anything else:
#     DejaVu for symbols, Noto Color Emoji for emoji, and WenQuanYi Zen Hei for Chinese, Japanese and Korean names.
#   ffmpeg — only for sources that are not already Opus; most tracks are passed through untouched.
#   yt-dlp — downloaded rather than installed from apt, whose build is far too old to track YouTube. The
#     optional npm packages cannot help here: the installs below run with --ignore-scripts.
RUN case "${TARGETARCH:-amd64}" in \
		amd64) ytdlp=yt-dlp_linux ;; \
		arm64) ytdlp=yt-dlp_linux_aarch64 ;; \
		*) echo "yt-dlp publishes no build for ${TARGETARCH}" >&2; exit 1 ;; \
	esac \
	&& apt-get update \
	&& apt-get install --no-install-recommends -y fonts-dejavu-core fonts-noto-color-emoji fonts-wqy-zenhei ffmpeg ca-certificates curl \
	&& curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/latest/download/${ytdlp}" -o /usr/local/bin/yt-dlp \
	&& chmod 0755 /usr/local/bin/yt-dlp \
	&& /usr/local/bin/yt-dlp --version \
	&& rm -rf /var/lib/apt/lists/*

COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/shared/package.json ./shared/
COPY --from=build /app/dashboard/package.json ./dashboard/
RUN npm ci --omit=dev --ignore-scripts --workspace @testify/shared --include-workspace-root --no-audit --no-fund
COPY --from=build /app/dist ./dist
COPY --from=build /app/shared/dist ./shared/dist
COPY --from=build /app/dashboard/dist ./dashboard/dist
COPY --from=build /app/LICENSE ./LICENSE
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 CMD ["node", "dist/healthcheck.js"]
CMD ["node", "dist/index.js", "--log-egress-ip"]
