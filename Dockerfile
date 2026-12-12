# Deploy image for Cloud Run (added by YWC21 deploy staff).
# Runs the app as a plain Node Next.js server (`next build`, then cloudrun-server.mjs on 8080;
# see that file for why it is used instead of `next start`),
# NOT via OpenNext/Cloudflare Workers - the Cloudflare files are left untouched and unused here.
# NEXT_PUBLIC_* values are passed as build args (Next inlines them into the client
# bundle; they are public by design). Server secrets are NOT baked in: they are
# injected at runtime by the deploy workflow from fnox.toml.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_TELEMETRY_DISABLED=1
RUN npx next build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 8080
CMD ["node", "cloudrun-server.mjs"]
