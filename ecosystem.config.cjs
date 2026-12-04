/**
 * PM2 ecosystem — process runs from /opt/cashkr/backend/current
 * Start once: pm2 start /opt/cashkr/backend/current/ecosystem.config.cjs
 * Deploys restart via `pm2 restart cashkr-backend --update-env`
 */
module.exports = {
  apps: [
    {
      name: 'cashkr-backend',
      cwd: '/opt/cashkr/backend/current',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
      },
      max_memory_restart: '1G',
      time: true,
    },
  ],
};
