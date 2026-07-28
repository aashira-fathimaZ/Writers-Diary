FROM node:22-alpine

# Enable pnpm via corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy package management files
COPY package.json pnpm-lock.yaml* ./

# Install dependencies if lockfile exists
RUN pnpm install

# Copy source code
COPY . .

EXPOSE 3000

CMD ["pnpm", "dev"]