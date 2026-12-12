FROM node:22-bookworm-slim
WORKDIR /app
COPY server.mjs server.test.mjs ./
RUN node --test server.test.mjs
RUN mkdir /quarantine && chown node:node /quarantine
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
