FROM node:22-bookworm-slim
WORKDIR /app
COPY server.mjs server.test.mjs finalized-readback.mjs finalized-readback.test.mjs ./
RUN node --test server.test.mjs finalized-readback.test.mjs
RUN mkdir /quarantine && chown node:node /quarantine
EXPOSE 8080
CMD ["node","server.mjs"]
