# Background service (apps/worker) as a Google Cloud Run job (TDD §6). Build from the repo root:
#   docker build -f apps/worker/Dockerfile -t tanmaysaachi-worker .
# Node runs the TypeScript directly (type stripping, Node >= 22.18); there is no build step.
# SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY come from Secret Manager at run time, never the image.

FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
RUN npm ci --omit=dev --workspace @tanmaysaachi/worker --no-audit --no-fund
COPY apps/worker apps/worker
ENV NODE_ENV=production
USER node
ENTRYPOINT ["node", "apps/worker/src/run.ts"]
