```dockerfile
FROM node:20-bookworm-slim

# Install LibreOffice Writer and fonts for Word-to-PDF conversion
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
       libreoffice-writer \
       fonts-liberation \
       fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

# Verify LibreOffice installation
RUN /usr/bin/soffice --version

WORKDIR /app

# Install backend dependencies
COPY package*.json ./
RUN npm install --omit=dev

# Copy backend source code
COPY . .

# Production configuration
ENV NODE_ENV=production
ENV LIBREOFFICE_PATH=/usr/bin/soffice

EXPOSE 5000

CMD ["node", "src/server.js"]
```