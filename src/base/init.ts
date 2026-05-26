// AI Assistant
// Developed by Yaroslav Volkivskyi (TheLaidSon)

// Initialization File
import dotenv from "dotenv";
import Requests from "./requests";
import initREST from "./init/rest";
import { createClient } from "redis";

dotenv.config();

export default async function init() {
  console.log(`\n\n  AIAssistantAPI v0.9\n\n   Developed by Yaroslav Volkivskyi (TheLaidSon)\n\n`)

  console.log("Creating redis client...");
  const redis = createClient();
  redis.on("error", (err) => console.log("Redis Client Error", err));
  console.log("Done");

  console.log("Connecting to redis server...");
  await redis.connect();
  console.log("Done");

  const wRedis = ({
    get: async (property: string) => await redis.hGet(`data`, property),
    set: (property: string) => async (new_value: string) => await redis.hSet(`data`, property, new_value)
  })

  const reqApp = await initREST();
  Requests(reqApp, wRedis);

  return wRedis;
}