import { createSkyeServer } from "../core/server/server.js";
const { listen } = createSkyeServer();
await listen();
console.log("Skye listening");
