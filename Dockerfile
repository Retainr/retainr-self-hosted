FROM node:24-bookworm-slim
WORKDIR /opt/retainr
COPY app.mjs store.mjs views.mjs recovery.mjs ./
RUN mkdir state && chown node:node state
USER node
ENV HOST=0.0.0.0
CMD ["node","app.mjs"]
