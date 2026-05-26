import express from "express";
import path from "path";

export default async function initREST() {
  const app = express(),
    port = 3000;

  app.use(express.static(path.join(__dirname, '../public')));
  app.use(express.json());

  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
    next();
  });

  app.listen(port, () => {
    console.log(`\nAPI START ON PORT ${port}\n\n`);
  })
  return app; 
}