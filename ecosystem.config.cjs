module.exports = {
  apps: [{
    name: "lp-agent",
    script: "src/index.js",
    interpreter: "node",
    watch: false,
    autorestart: true,
    max_restarts: 10,
    restart_delay: 5000,
    env: {
      NODE_ENV: "production"
    },
    log_file: "logs/combined.log",
    error_file: "logs/error.log",
    time: true
  }]
};
