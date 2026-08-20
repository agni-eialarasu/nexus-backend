# Multi-stage Dockerfile for NestJS Backend
FROM node:20-alpine AS builder

# Prisma engines require OpenSSL to be present in the image
RUN apk add --no-cache openssl

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json package-lock.json* tsconfig.json nest-cli.json ./

# Replace CodeArtifact URLs in package-lock.json with public npm registry
RUN if [ -f package-lock.json ]; then \
      sed -i 's|https://lifestance-185334034459.d.codeartifact.us-east-1.amazonaws.com/npm/lifestance/|https://registry.npmjs.org/|g' package-lock.json; \
    fi

# Completely reset npm config and remove any auth tokens
RUN rm -rf ~/.npmrc ~/.npm && \
    npm config set registry https://registry.npmjs.org/

# Install all dependencies (including dev dependencies for building)
# Use npm install instead of npm ci to handle out-of-sync lock files
# Use --legacy-peer-deps to handle peer dependency conflicts
# Explicitly use public registry and disable auth
RUN npm install --legacy-peer-deps --registry=https://registry.npmjs.org/ --no-audit

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Development stage (for hot reload)
FROM node:20-alpine AS development

# Prisma engines require OpenSSL to be present in the image
RUN apk add --no-cache openssl

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* tsconfig.json nest-cli.json ./

# Replace CodeArtifact URLs in package-lock.json with public npm registry
RUN if [ -f package-lock.json ]; then \
      sed -i 's|https://lifestance-185334034459.d.codeartifact.us-east-1.amazonaws.com/npm/lifestance/|https://registry.npmjs.org/|g' package-lock.json; \
    fi

# Completely reset npm config and remove any auth tokens
RUN rm -rf ~/.npmrc ~/.npm && \
    npm config set registry https://registry.npmjs.org/

# Install all dependencies (including dev dependencies)
RUN npm install --legacy-peer-deps --registry=https://registry.npmjs.org/ --no-audit

# Copy source code
COPY . .

ENV PORT=3000

# Expose port
EXPOSE 3000

# Start the development server with watch mode
CMD ["npm", "run", "start:dev"]

# Production stage
FROM node:20-alpine AS production

# Prisma engines require OpenSSL to be present in the image
RUN apk add --no-cache openssl

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./

# Replace CodeArtifact URLs in package-lock.json with public npm registry
RUN if [ -f package-lock.json ]; then \
      sed -i 's|https://lifestance-185334034459.d.codeartifact.us-east-1.amazonaws.com/npm/lifestance/|https://registry.npmjs.org/|g' package-lock.json; \
    fi

# Completely reset npm config and remove any auth tokens
RUN rm -rf ~/.npmrc ~/.npm && \
    npm config set registry https://registry.npmjs.org/

# Install Prisma CLI to match @prisma/client version
RUN npm install -g prisma@6.19.2

# Install only production dependencies
# Use npm install instead of npm ci to handle out-of-sync lock files
# Use --legacy-peer-deps to handle peer dependency conflicts
# Explicitly use public registry and disable auth
RUN npm install --only=production --legacy-peer-deps --registry=https://registry.npmjs.org/ --no-audit

# Copy Prisma schema and generate client
COPY prisma ./prisma
RUN prisma generate

# Copy built application from builder
COPY --from=builder /app/dist ./dist

RUN chown -R node:node /app

USER node

ENV PORT=50051

# Expose port
EXPOSE 50051

# Start the application
CMD ["npm", "run", "start:prod"]
