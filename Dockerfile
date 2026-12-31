FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS runtime-files
# The portal only uses built-in Node modules. Keep package managers out of the runtime.
RUN apk --no-cache upgrade && rm -rf /usr/local/lib/node_modules /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
             /usr/local/bin/yarn /usr/local/bin/yarnpkg

FROM scratch
COPY --from=runtime-files / /
WORKDIR /opt/retainr
COPY app.mjs store.mjs views.mjs quote-currencies.mjs recovery.mjs ./
RUN mkdir state && chown node:node state
USER node
ENV HOST=0.0.0.0
CMD ["/usr/local/bin/node","app.mjs"]
