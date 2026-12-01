import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  build: {
    outDir: "dist/client",
  },
  optimizeDeps: {
    include: ["react", "react-dom/client"],
  },
  server: {
    host: "0.0.0.0",
    allowedHosts: ["terminal.local"],
    proxy: process.env.AILEARNER_API_TARGET ? {
      "/api": { target: process.env.AILEARNER_API_TARGET, changeOrigin: false },
    } : undefined,
    warmup: {
      clientFiles: ["./src/main.jsx"],
    },
  },
  plugins: [react(), {
    name:"static-demo",apply:"build",
    transformIndexHtml(html) {return html.replace("<html ","<html data-offline-demo ");},
  }, {
    name:"ailearner-api",
    async configureServer(server) {
      if (process.env.AILEARNER_API_TARGET) return;
      const {connectDatabase}=await import("./server/connection.ts");
      const {createApi}=await import("./server/api.ts");
      let service;
      server.middlewares.use(async (req,res,next)=>{
        if(!req.url.startsWith("/api/")) return next();
        try {
          service ||= connectDatabase().then(async pool=>{
            server.httpServer?.once("close",()=>pool.end());
            return createApi(pool);
          }).catch(e=>{service=null;throw e;});
          return (await service)(req,res);
        } catch {
          res.writeHead(503,{"Content-Type":"application/json"});
          res.end(JSON.stringify({error:"无法连接项目数据库，请检查数据库连接。"}));
        }
      });
    },
  }],
});
