FROM node:22-slim

WORKDIR /app
COPY package.json ./
COPY bin ./bin
COPY src ./src
COPY config ./config
COPY README.md LICENSE NOTICE ./

ENV NODE_ENV=production
EXPOSE 8898

CMD ["node", "./bin/w4rd-flow-forwarder.js"]
