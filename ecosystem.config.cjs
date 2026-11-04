module.exports = {
  apps: [
    {
      name: "wms-backend",
      script: "server.js",
      cwd: ".",
      autorestart: true,
      watch: false,
      env: {
        NODE_ENV: "production"
      }
    },
    {
      name: "wms-frontend",
      script: "./node_modules/vite/bin/vite.js",
      cwd: ".",
      autorestart: true,
      watch: false
    },
    {
      name: "cloudflare-tunnel",
      script: "cloudflared.exe",
      args: "tunnel --url http://localhost:3000",
      cwd: ".",
      interpreter: "none",
      autorestart: true,
      watch: false
    },
    {
      // HANA graph-RAG backend (port 8000) - runs wms_server.exe (no Python needed)
      name: "wms-assistant",
      script: "D:/001.KH-WMS/kh-rnd-wms-hana/system/wms_server.exe",
      cwd: "D:/001.KH-WMS/kh-rnd-wms-hana/system",
      interpreter: "none",
      autorestart: true,
      watch: false,
      env: {
        PORT: "8000",
        OLLAMA_MODEL: "qwen2.5:7b"
      }
    }
  ]
};
